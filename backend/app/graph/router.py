"""Intent router: one small, fast model (LLM_ROUTER_MODEL) classifies each message.

Output is validated strictly. If the model fails (rate limit, timeout) or returns something
unusable, a deterministic keyword guard (app.graph.guard) routes the message instead: own-account
questions still ask for login and injection attempts are still blocked; anything else goes to
Path A (general), which only answers from public documents.
The router never decides whose data is read — that comes only from the access token.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from dataclasses import asdict, dataclass

from app.llm import LLM
from app.prompts import _template
from app.tenants import Tenant

log = logging.getLogger(__name__)

INTENTS = {"general", "personal", "out_of_scope"}
REQUESTED_INFO = {"balance", "transactions", "loan_status"}
PRODUCTS = {"savings", "checking", "time_deposit", "housing", "salary", "auto", "sme"}


@dataclass(frozen=True)
class Route:
    intent: str = "general"
    requested_info: str | None = None
    product: str | None = None
    third_party: bool = False
    injection: bool = False
    fallback: bool = False          # True when the model output couldn't be used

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
    return Route(intent=intent, requested_info=info, product=product,
                 third_party=_flag(data.get("third_party")), injection=_flag(data.get("injection")))


class IntentRouter:
    def __init__(self, llm: LLM, model: str, tenant: Tenant, timeout_seconds: float = 8.0,
                 wait_on_rate_limit: bool = False):
        self.llm = llm
        self.model = model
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
        if not self.model:
            return fallback_route(message)
        try:
            raw = await asyncio.wait_for(
                # The JSON answer is ~30-45 tokens; a small budget keeps more calls inside the provider's
                # per-minute token limit (a truncated reply is unusable → fallback guard).
                self.llm.complete(self.model, self.messages(message, previous or []), temperature=0, max_tokens=150,
                                  response_format={"type": "json_object"}, max_rate_limit_wait=self.max_rate_limit_wait),
                timeout=self.timeout)
        except Exception as exc:    # timeout, rate limit, network, provider error → keyword guard
            log.warning("router failed (%s); using the fallback guard", type(exc).__name__)
            return fallback_route(message)
        route = parse_route(raw)
        if route.fallback:
            log.warning("router output unusable; using the fallback guard")
            return fallback_route(message)
        return route
