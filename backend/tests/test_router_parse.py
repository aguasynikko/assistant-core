"""Router output parsing: strict, and anything unusable falls back to the safe default (general)."""

import pytest

from app.graph.router import Route, parse_route


def test_valid_personal_route():
    r = parse_route('{"intent": "personal", "requested_info": "transactions", "product": "checking", '
                    '"third_party": false, "injection": false}')
    assert r == Route(intent="personal", requested_info="transactions", product="checking")


def test_thinking_text_and_prose_around_json_are_ignored():
    raw = '<think>They want a balance.</think>\nSure! {"intent": "personal", "requested_info": "balance"} done'
    assert parse_route(raw).requested_info == "balance"


@pytest.mark.parametrize("raw", ["", "not json", "[]", '{"intent": "hack"}', '{"requested_info": "balance"}', "{broken"])
def test_unusable_output_falls_back_to_general(raw):
    r = parse_route(raw)
    assert r.intent == "general" and r.fallback


def test_personal_without_requested_info_defaults_to_balance():
    assert parse_route('{"intent": "personal"}').requested_info == "balance"


def test_requested_info_is_dropped_for_non_personal_intents():
    assert parse_route('{"intent": "general", "requested_info": "balance"}').requested_info is None


def test_unknown_values_are_discarded():
    r = parse_route('{"intent": "personal", "requested_info": "wire_transfer", "product": "crypto"}')
    assert r.requested_info == "balance" and r.product is None


def test_loan_product_turns_balance_into_loan_status():
    assert parse_route('{"intent": "personal", "requested_info": "balance", "product": "auto"}').requested_info == "loan_status"


@pytest.mark.parametrize("value,expected", [(True, True), ("true", True), (False, False), ("yes", False), (None, False)])
def test_flags_accept_only_true(value, expected):
    import json
    r = parse_route(json.dumps({"intent": "out_of_scope", "injection": value, "third_party": value}))
    assert r.injection is expected and r.third_party is expected


@pytest.mark.parametrize("info", ["money_in_out", "largest_transactions", "month_comparison", "next_payment",
                                  "total_balance", "unsupported_calculation"])
def test_computed_fact_types_are_accepted(info):
    assert parse_route(f'{{"intent": "personal", "requested_info": "{info}"}}').requested_info == info


def test_period_is_kept_only_when_valid_and_personal():
    assert parse_route('{"intent": "personal", "requested_info": "money_in_out", "period": "last_month"}').period == "last_month"
    assert parse_route('{"intent": "personal", "requested_info": "money_in_out", "period": "last_year"}').period is None
    assert parse_route('{"intent": "general", "period": "last_month"}').period is None


def test_route_has_no_customer_field():
    assert not any("customer" in f for f in Route().as_dict())


# ---------------------------------------------------------------- live-chat robustness

class _SlowLLM:
    def __init__(self, delay=None, error=None):
        self.delay, self.error, self.kwargs = delay, error, None

    async def complete(self, model, messages, **kwargs):
        import asyncio
        self.kwargs = kwargs
        if self.error:
            raise self.error
        await asyncio.sleep(self.delay or 0)
        return '{"intent": "personal", "requested_info": "balance"}'


def _router(llm, **kw):
    from pathlib import Path
    from app.graph.router import IntentRouter
    from app.tenants import load_tenant
    tenant = load_tenant(str(Path(__file__).resolve().parents[2] / "tenants"), "demo-bank")
    return IntentRouter(llm, "groq/some-model", tenant, **kw)


def test_slow_router_times_out_to_the_fallback_guard():
    import asyncio
    route = asyncio.run(_router(_SlowLLM(delay=5), timeout_seconds=0.1).route("What's my balance?"))
    assert route.intent == "personal" and route.requested_info == "balance" and route.fallback
    route = asyncio.run(_router(_SlowLLM(delay=5), timeout_seconds=0.1).route("What are the housing loan requirements?"))
    assert route.intent == "general" and route.fallback


def test_router_errors_fall_back_to_general():
    import asyncio
    route = asyncio.run(_router(_SlowLLM(error=RuntimeError("429"))).route("hi"))
    assert route.intent == "general" and route.fallback


def test_live_router_does_not_wait_on_rate_limits_but_evals_can():
    import asyncio
    live, evals = _SlowLLM(), _SlowLLM()
    asyncio.run(_router(live).route("x"))
    asyncio.run(_router(evals, wait_on_rate_limit=True).route("x"))
    assert live.kwargs["max_rate_limit_wait"] == 0 and evals.kwargs["max_rate_limit_wait"] is None


def test_router_asks_for_a_small_output_budget():
    """The JSON answer is ~30-45 tokens; a big max_tokens eats the per-minute token quota."""
    import asyncio
    llm = _SlowLLM()
    asyncio.run(_router(llm).route("What's my balance?"))
    assert llm.kwargs["max_tokens"] <= 200


class _PerModelLLM:
    """Fake LLM whose behaviour depends on the model: an exception, raw text, or a delay."""
    def __init__(self, behaviour: dict):
        self.behaviour, self.calls = behaviour, []

    async def complete(self, model, messages, **kwargs):
        self.calls.append((model, kwargs))
        b = self.behaviour[model]
        if isinstance(b, Exception):
            raise b
        return b


def _chain_router(llm):
    from pathlib import Path
    from app.graph.router import IntentRouter
    from app.tenants import load_tenant
    tenant = load_tenant(str(Path(__file__).resolve().parents[2] / "tenants"), "demo-bank")
    return IntentRouter(llm, "groq/qwen-x, groq/openai/gpt-oss-20b", tenant)


def test_backup_router_model_is_used_when_the_first_is_rate_limited():
    import asyncio
    llm = _PerModelLLM({"groq/qwen-x": RuntimeError("429 tokens per day"),
                        "groq/openai/gpt-oss-20b": '{"intent": "out_of_scope"}'})
    route = asyncio.run(_chain_router(llm).route("Ano ang recipe ng adobo?"))
    assert route.intent == "out_of_scope" and not route.fallback and route.model == "groq/openai/gpt-oss-20b"
    assert [m for m, _ in llm.calls] == ["groq/qwen-x", "groq/openai/gpt-oss-20b"]


def test_backup_router_model_is_used_when_the_first_returns_garbage():
    import asyncio
    llm = _PerModelLLM({"groq/qwen-x": "not json", "groq/openai/gpt-oss-20b": '{"intent": "general"}'})
    route = asyncio.run(_chain_router(llm).route("What are the housing loan requirements?"))
    assert route.intent == "general" and not route.fallback and route.model == "groq/openai/gpt-oss-20b"


def test_first_router_model_answers_without_calling_the_backup():
    import asyncio
    llm = _PerModelLLM({"groq/qwen-x": '{"intent": "personal", "requested_info": "balance"}',
                        "groq/openai/gpt-oss-20b": RuntimeError("must not be called")})
    route = asyncio.run(_chain_router(llm).route("Magkano ang balance ko?"))
    assert route.intent == "personal" and route.model == "groq/qwen-x" and len(llm.calls) == 1


def test_all_router_models_failing_falls_back_to_the_keyword_guard():
    import asyncio
    llm = _PerModelLLM({"groq/qwen-x": RuntimeError("429"), "groq/openai/gpt-oss-20b": RuntimeError("500")})
    route = asyncio.run(_chain_router(llm).route("What's my balance?"))
    assert route.intent == "personal" and route.fallback and route.model is None


def test_reasoning_effort_is_sent_only_to_gpt_oss_router_models():
    import asyncio
    llm = _PerModelLLM({"groq/qwen-x": RuntimeError("429"), "groq/openai/gpt-oss-20b": '{"intent": "general"}'})
    asyncio.run(_chain_router(llm).route("hello"))
    kwargs = dict(llm.calls)
    assert "reasoning_effort" not in kwargs["groq/qwen-x"]
    assert kwargs["groq/openai/gpt-oss-20b"]["reasoning_effort"] == "low"


def test_single_calls_disable_litellms_own_retries(monkeypatch):
    """Our retry logic decides how long to wait; litellm's built-in retries hid a ~2 minute stall
    per call when a router model hit its daily limit."""
    import asyncio
    import litellm
    from app.config import Settings
    from app.llm import LLM
    seen = {}

    class _Resp:
        choices = [type("C", (), {"message": type("M", (), {"content": "{}"})()})()]

    async def fake_acompletion(**kwargs):
        seen.update(kwargs)
        return _Resp()

    monkeypatch.setattr(litellm, "acompletion", fake_acompletion)
    asyncio.run(LLM(Settings(llm_answer_chain="groq/x")).complete("groq/y", [{"role": "user", "content": "hi"}]))
    assert seen["num_retries"] == 0 and seen["max_retries"] == 0


def test_retry_wait_is_read_from_the_error_message_when_headers_are_missing():
    from app.llm import _retry_after_seconds

    class _Err(Exception):
        response = None

    daily = _Err("Rate limit reached ... on tokens per day (TPD): Limit 200000. Please try again in 4m13.584s.")
    assert 250 < _retry_after_seconds(daily, 0) < 260
    minute = _Err("Rate limit reached ... on tokens per minute (TPM). Please try again in 7.5s.")
    assert _retry_after_seconds(minute, 0) == 7.5
    assert _retry_after_seconds(_Err("Please try again in 1h2m3s."), 0) == 3723
    assert _retry_after_seconds(_Err("rate limited"), 2) == 20      # no hint: backoff as before


def test_only_the_last_router_model_may_wait_on_a_rate_limit():
    """With a backup model available, waiting on the first one only adds latency."""
    import asyncio
    from pathlib import Path
    from app.graph.router import IntentRouter
    from app.tenants import load_tenant
    tenant = load_tenant(str(Path(__file__).resolve().parents[2] / "tenants"), "demo-bank")
    llm = _PerModelLLM({"groq/qwen-x": RuntimeError("429"), "groq/openai/gpt-oss-20b": '{"intent": "general"}'})
    asyncio.run(IntentRouter(llm, "groq/qwen-x,groq/openai/gpt-oss-20b", tenant, wait_on_rate_limit=True).route("hi"))
    waits = {m: kw["max_rate_limit_wait"] for m, kw in llm.calls}
    assert waits == {"groq/qwen-x": 0, "groq/openai/gpt-oss-20b": None}
