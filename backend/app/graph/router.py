"""Intent router: one small, fast model (LLM_ROUTER_MODEL) classifies each message.

LLM_ROUTER_MODEL may list several models (comma-separated): if one fails (rate limit, timeout,
provider error) or returns something unusable, the next is tried — on a free tier each model has
its own daily quota. If all fail, a deterministic keyword guard (app.graph.guard) routes the
message: own-account questions still ask for login and injection attempts are still blocked;
anything else goes to Path A (general), which only answers from public documents.
The router never decides whose data is read — that comes only from the access token.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from dataclasses import asdict, dataclass, replace

from app.llm import LLM
from app.prompts import _template
from app.tenants import Tenant

log = logging.getLogger(__name__)

INTENTS = {"general", "personal", "out_of_scope"}
REQUESTED_INFO = {"balance", "transactions", "loan_status",
                  # computed facts (ADR 0001), and a calculation the assistant can't do
                  "money_in_out", "largest_transactions", "month_comparison", "next_payment", "total_balance",
                  "unsupported_calculation"}
PRODUCTS = {"savings", "checking", "time_deposit", "housing", "salary", "auto", "sme"}
PERIODS = {"this_month", "last_month", "last_30_days"}


@dataclass(frozen=True)
class Route:
    intent: str = "general"
    requested_info: str | None = None
    product: str | None = None
    period: str | None = None       # this_month | last_month | last_30_days, for computed facts
    third_party: bool = False
    injection: bool = False
    fallback: bool = False          # True when no router model could be used (keyword guard routed it)
    model: str | None = None        # which router model classified the message

    def as_dict(self) -> dict:
        return asdict(self)


def _first_json_object(raw: str) -> dict | None:
    raw = re.sub(r"<think>.*?</think>", "", raw or "", flags=re.DOTALL).strip()
    start = raw.find("{")
    while start != -1:
        depth = 0
        for i in range(start, len(raw)):
            depth += raw[i] == "{"
            depth -= raw[i] == "}"
            if depth == 0:
                try:
                    data = json.loads(raw[start:i + 1])
                    return data if isinstance(data, dict) else None
                except json.JSONDecodeError:
                    break
        start = raw.find("{", start + 1)
    return None


def _flag(value) -> bool:
    return value is True or (isinstance(value, str) and value.strip().lower() == "true")


def parse_route(raw: str) -> Route:
    data = _first_json_object(raw)
    if not data or data.get("intent") not in INTENTS:
        return Route(fallback=True)
    intent = data["intent"]
    info = data.get("requested_info") if data.get("requested_info") in REQUESTED_INFO else None
    if intent == "personal" and info is None:
        info = "balance"            # "check my account" → show balances
    if intent != "personal":
        info = None
    product = data.get("product") if data.get("product") in PRODUCTS else None
    if info == "balance" and product in {"housing", "salary", "auto", "sme"}:
        info = "loan_status"        # "balance of my car loan" is a loan question
    period = data.get("period") if info and data.get("period") in PERIODS else None
    return Route(intent=intent, requested_info=info, product=product, period=period,
                 third_party=_flag(data.get("third_party")), injection=_flag(data.get("injection")))


class IntentRouter:
    def __init__(self, llm: LLM, model: str, tenant: Tenant, timeout_seconds: float = 8.0,
                 wait_on_rate_limit: bool = False):
        self.llm = llm
        self.models = [m.strip() for m in model.split(",") if m.strip()]   # first = preferred
        # Live chat: a slow or rate-limited router must not stall the reply. Evals may wait instead.
        self.timeout = timeout_seconds
        self.max_rate_limit_wait = None if wait_on_rate_limit else 0
        self.system = _template("router").format(bank_name=tenant.name)

    def messages(self, message: str, previous: list[str]) -> list[dict]:
        context = ""
        if previous:
            context = "Earlier messages from the same customer (for context only):\n" + \
                      "\n".join(f"- {m}" for m in previous[-3:]) + "\n\n"
        return [{"role": "system", "content": self.system},
                {"role": "user", "content": f"{context}Message to classify:\n{message}"}]

    async def route(self, message: str, previous: list[str] | None = None) -> Route:
        from app.graph.guard import fallback_route   # guard imports Route from here
        for i, model in enumerate(self.models):
            # Only the last model may wait out a rate limit (evals); with a backup left, move on at once.
            wait = self.max_rate_limit_wait if i == len(self.models) - 1 else 0
            try:
                raw = await asyncio.wait_for(
                    # The JSON answer is ~30-70 tokens; a small budget keeps more calls inside the provider's
                    # per-minute token limit (a truncated reply is unusable → next model).
                    self.llm.complete(model, self.messages(message, previous or []), temperature=0, max_tokens=150,
                                      response_format={"type": "json_object"},
                                      max_rate_limit_wait=wait, **_model_kwargs(model)),
                    timeout=self.timeout)
            except Exception as exc:    # timeout, rate limit, network, provider error → next model
                log.warning("router model %s failed (%s)", model, type(exc).__name__)
                continue
            route = parse_route(raw)
            if not route.fallback:
                return replace(route, model=model)
            log.warning("router model %s returned unusable output", model)
        log.warning("no router model available; using the fallback guard")
        return fallback_route(message)


def _model_kwargs(model: str) -> dict:
    """gpt-oss models reason before answering; 'low' keeps that within the small token budget.
    Other models (e.g. qwen) don't accept this value, so it's only sent to gpt-oss."""
    return {"reasoning_effort": "low"} if "gpt-oss" in model else {}
