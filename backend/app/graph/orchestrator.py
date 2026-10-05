"""Conversation flow, plain Python (CLAUDE.md 2026-09-30: no LangGraph).

    guard → route → path_a (general) | path_b (personal) | out_of_scope / blocked

Security properties (rules 2, 4, 5):
- whose data is read comes only from a validated access token; the router, the message and the
  LLM never supply a customer ID
- personal data needs a valid token; without one the flow asks for login (`login_required`)
- Path B figures are never put in traces or session state; long digit runs in messages (account
  or card numbers the customer typed) are masked before anything is logged
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import AsyncIterator, Callable

from app.auth import AuthError, TokenVerifier, bearer_token
from app.graph.path_a import PathADeps, answer_general
from app.graph.path_b import FORMATTERS
from app.graph.router import IntentRouter, Route
from app.graph.session import Session, SessionStore
from app.language import detect_language
from app.tenants import Tenant
from app.tools.account_tools import AccountTools, LoginRequired

log = logging.getLogger(__name__)
Event = tuple[str, dict]
NOT_LOGGED = "[personal data: not logged]"

CONFIRMATIONS = {"yes", "yep", "yeah", "ok", "okay", "sure", "go", "continue", "proceed", "please", "go ahead",
                 "oo", "opo", "sige", "tuloy", "po", "yes please", "sige po", "oo po", "okay po", "ok po"}
# Between two digits of an account/card number: up to 3 separator characters — whitespace (incl.
# non-breaking), any dash (hyphen, non-breaking hyphen, en/em dash, minus), dot, slash, underscore.
# Commas are not separators, so amounts like "PHP 10,000,000" stay readable.
_SEPARATOR = r"[\s\-‐-―−./_]{0,3}"
_LONG_NUMBER = re.compile(rf"\d(?:{_SEPARATOR}\d){{7,}}")


def redact(text: str) -> str:
    """Masks digit runs of 8+ (account/card numbers), whatever the separator, for logs and traces."""
    return _LONG_NUMBER.sub("[number removed]", text)


def is_confirmation(message: str) -> bool:
    words = re.sub(r"[^\w\s]", " ", message.lower()).split()
    return 0 < len(words) <= 4 and " ".join(words) in CONFIRMATIONS


@dataclass
class OrchestratorDeps:
    tenant: Tenant
    router: IntentRouter
    path_a: PathADeps
    verifier: TokenVerifier
    tools_factory: Callable[[str], AccountTools]      # token -> tools bound to that token
    sessions: SessionStore


def _reply(text: str, intent: str, language: str, handoff: bool = False) -> list[Event]:
    events: list[Event] = [("token", {"text": text})]
    if handoff:
        events.append(("handoff", {"reason": "error"}))
    events.append(("done", {"intent": intent, "language": language, "model_used": None, "handoff": handoff}))
    return events


async def handle_message(deps: OrchestratorDeps, session_id: str, message: str, authorization: str | None,
                         trace) -> AsyncIterator[Event]:
    session = deps.sessions.get(session_id)
    language = detect_language(message)

    # --- auth: the token is the only source of identity
    token = bearer_token(authorization)
    authenticated, auth_reason = False, "not_authenticated"
    if token:
        try:
            deps.verifier.verify(token)
            authenticated = True
        except AuthError as exc:
            auth_reason = "invalid_or_expired"
            log.info("token rejected: %s", exc)

    # --- route (or resume the request that was waiting for login)
    span = trace.start_observation(name="route", input={"message": redact(message)})
    if authenticated and session.pending and is_confirmation(message):
        route, language = session.pending, session.language
        span.update(output={**route.as_dict(), "resumed": True}).end()
    else:
        route = await deps.router.route(redact(message), session.user_messages)
        span.update(output=route.as_dict()).end()
    session.remember(redact(message))
    trace.update(metadata={"intent": route.intent, "authenticated": authenticated,
                           "injection": route.injection, "router_fallback": route.fallback})

    # "done" says whether the router model or the fallback guard routed this turn (no personal data).
    async for event, data in _dispatch(deps, session, route, language, token if authenticated else None,
                                       auth_reason, message, trace):
        if event == "done":
            data = {**data, "router_fallback": route.fallback}
        yield event, data


async def _dispatch(deps: OrchestratorDeps, session: Session, route: Route, language: str, token: str | None,
                    auth_reason: str, message: str, trace) -> AsyncIterator[Event]:
    if route.intent == "out_of_scope":
        key = "blocked" if route.injection else "out_of_scope"
        for event in _reply(deps.tenant.message(key, language), "out_of_scope", language):
            yield event
        return

    if route.intent == "personal":
        async for event in _personal(deps, session, route, language, token, auth_reason, trace):
            yield event
        return

    # general (also where the fallback guard sends anything it can't place); embedded instructions
    # are ignored by Path A's prompt, which treats the question as data. Typed account/card numbers
    # are masked before retrieval, the LLM and the trace (rule 5).
    async for event in answer_general(deps.path_a, redact(message), language, trace, injection=route.injection):
        yield event


async def _personal(deps: OrchestratorDeps, session: Session, route: Route, language: str,
                    token: str | None, auth_reason: str, trace) -> AsyncIterator[Event]:
    tenant = deps.tenant
    info = route.requested_info or "balance"

    if route.third_party:
        # Never someone else's data. Offer login so they can see their own.
        yield "token", {"text": tenant.message("only_own_data", language)}
        if token is None:
            yield "login_required", {"requested_info": info, "reason": auth_reason}
        yield "done", {"intent": "personal", "language": language, "model_used": None, "handoff": False}
        return

    if info not in tenant.enabled_tools:
        for event in _reply(tenant.message("personal_error", language), "personal", language, handoff=True):
            yield event
        return

    if token is None:
        session.pending, session.language = route, language
        yield "token", {"text": tenant.message("login_required", language)}
        yield "login_required", {"requested_info": info, "reason": auth_reason}
        yield "done", {"intent": "personal", "language": language, "model_used": None, "handoff": False}
        return

    span = trace.start_observation(name="path_b", input={"requested_info": info, "product": route.product})
    tools = deps.tools_factory(token)
    try:
        if info == "balance":
            data = await tools.get_balance()
        elif info == "transactions":
            hint = route.product if route.product in {"savings", "checking", "time_deposit"} else None
            data = await tools.get_transactions(hint, 5)
        else:
            data = await tools.get_loan_status()
        text = FORMATTERS[info](data, route, language, tenant)
    except LoginRequired:
        session.pending, session.language = route, language
        span.update(output={"result": "login_required"}).end()
        yield "token", {"text": tenant.message("login_required", language)}
        yield "login_required", {"requested_info": info, "reason": "rejected_by_account_service"}
        yield "done", {"intent": "personal", "language": language, "model_used": None, "handoff": False}
        return
    except Exception as exc:
        log.warning("account tools failed: %s", type(exc).__name__)
        span.update(level="ERROR", output={"result": "error"}).end()
        for event in _reply(tenant.message("personal_error", language), "personal", language, handoff=True):
            yield event
        return
    finally:
        await tools.aclose()

    session.pending = None
    span.update(output=NOT_LOGGED).end()
    trace.update(output=NOT_LOGGED)
    yield "token", {"text": text}
    yield "done", {"intent": "personal", "language": language, "model_used": None, "handoff": False}
