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
