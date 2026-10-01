"""The ONLY module that talks to LLMs. Everything goes through LiteLLM.

Answer role: a LiteLLM Router built from LLM_ANSWER_CHAIN (tier1 -> tier2 -> ... -> last resort).
On a failure such as HTTP 429 the model is cooled down and the next tier is used; the higher tier
is used again once its cooldown ends.

Eval runs set LLM_PIN_MODEL: exactly that model is called, with no fallback, so results are
attributable to one model.
"""

from __future__ import annotations

import asyncio
import re
import time
from dataclasses import dataclass, field
from typing import AsyncIterator

import litellm
from litellm import Router

from app.config import Settings

litellm.drop_params = True  # ignore params a provider doesn't support (e.g. reasoning_effort)


@dataclass
class StreamStats:
    model_used: str | None = None
    first_token_ms: int | None = None
    total_ms: int | None = None
    usage: dict = field(default_factory=dict)


def build_router(settings: Settings) -> Router | None:
    chain = settings.answer_chain
    if not chain:
        return None
    model_list = [{"model_name": f"tier{i}", "litellm_params": {"model": m}} for i, m in enumerate(chain, 1)]
    if settings.llm_last_resort:
        model_list.append({"model_name": "last-resort", "litellm_params": {"model": settings.llm_last_resort}})
    fallback_names = [m["model_name"] for m in model_list[1:]]
    return Router(
        model_list=model_list,
        fallbacks=[{"tier1": fallback_names}] if fallback_names else [],
        allowed_fails=1,
        cooldown_time=settings.llm_cooldown_seconds,
        num_retries=0,
    )


class LLM:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.router = build_router(settings)

    def _params(self) -> dict:
        return {"temperature": self.settings.llm_temperature,
                "reasoning_effort": self.settings.llm_reasoning_effort,
                "stream_options": {"include_usage": True},
                **({"max_tokens": self.settings.llm_max_tokens} if self.settings.llm_max_tokens else {})}

    async def stream_answer(self, messages: list[dict], stats: StreamStats) -> AsyncIterator[str]:
        """Yields answer text deltas. Fills `stats` (model used, timings, token usage) as it goes."""
        start = time.perf_counter()
        if self.settings.llm_pin_model:
            # Pinned (evals): same model, wait out rate limits instead of falling back.
            # Latency is timed from the start of the successful attempt, excluding the waits.
            attempt_start = [start]

            async def call():
                attempt_start[0] = time.perf_counter()
                return await litellm.acompletion(
                    model=self.settings.llm_pin_model, messages=messages, stream=True, **self._params())

            response = await _retry_rate_limited(call)
            start = attempt_start[0]
        elif self.router:
            response = await self.router.acompletion(model="tier1", messages=messages, stream=True, **self._params())
        else:
            raise RuntimeError("No answer model configured: set LLM_ANSWER_CHAIN (or LLM_PIN_MODEL).")

        async for chunk in response:
            if getattr(chunk, "model", None):
                stats.model_used = chunk.model
            usage = getattr(chunk, "usage", None)
            if usage:
                stats.usage = {"input": usage.prompt_tokens or 0, "output": usage.completion_tokens or 0}
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta.content
            if delta:
                if stats.first_token_ms is None:
                    stats.first_token_ms = int((time.perf_counter() - start) * 1000)
                yield delta
        stats.total_ms = int((time.perf_counter() - start) * 1000)

    async def complete(self, model: str, messages: list[dict], *, max_rate_limit_wait: float | None = None,
                       **kwargs) -> str:
        """Single non-streaming call to a specific model (router classification, eval judge).
        `max_rate_limit_wait=0` fails immediately on a rate limit (live traffic); the default waits
        out short limits (eval runs)."""
        async def call():
            # Only _retry_rate_limited decides how long to wait: litellm/provider-client retries
            # honour long retry-after values and stalled each call ~2 minutes on a daily limit.
            return await litellm.acompletion(model=model, messages=messages, num_retries=0, max_retries=0, **kwargs)

        resp = await _retry_rate_limited(call, max_wait=MAX_RATE_LIMIT_WAIT if max_rate_limit_wait is None
                                         else max_rate_limit_wait)
        return resp.choices[0].message.content or ""


MAX_RATE_LIMIT_WAIT = 120.0  # longer waits (e.g. a daily token limit) fail fast instead of hanging


_TRY_AGAIN = re.compile(r"try again in\s+(?:(\d+)h)?\s*(?:(\d+)m(?!s))?\s*(?:([\d.]+)s)?", re.IGNORECASE)


def _retry_after_seconds(exc: Exception, attempt: int) -> float:
    headers = getattr(getattr(exc, "response", None), "headers", None) or {}
    try:
        return float(headers.get("retry-after"))
    except (TypeError, ValueError):
        pass
    # The exception often lacks the headers, but Groq's message says "Please try again in 4m13.584s".
    m = _TRY_AGAIN.search(str(exc))
    if m and any(m.groups()):
        h, mins, secs = m.groups()
        return int(h or 0) * 3600 + int(mins or 0) * 60 + float(secs or 0)
    return min(5.0 * 2 ** attempt, 60.0)


async def _retry_rate_limited(call, attempts: int = 6, max_wait: float = MAX_RATE_LIMIT_WAIT):
    for attempt in range(attempts):
        try:
            return await call()
        except litellm.RateLimitError as exc:
            wait = _retry_after_seconds(exc, attempt)
            if attempt == attempts - 1 or wait > max_wait:
                raise
            await asyncio.sleep(wait)
