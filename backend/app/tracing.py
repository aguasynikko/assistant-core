"""Langfuse tracing. A no-op when Langfuse keys aren't configured."""

from __future__ import annotations

from contextlib import nullcontext
from typing import Any

from app.config import Settings


class _NoopObservation:
    def start_observation(self, **_: Any) -> "_NoopObservation":
        return self

    def update(self, **_: Any) -> "_NoopObservation":
        return self

    def end(self, **_: Any) -> "_NoopObservation":
        return self


class Tracer:
    def __init__(self, settings: Settings):
        self.client = None
        if settings.langfuse_public_key and settings.langfuse_secret_key:
            from langfuse import Langfuse

            self.client = Langfuse(
                public_key=settings.langfuse_public_key,
                secret_key=settings.langfuse_secret_key,
                base_url=settings.langfuse_url,
            )

    def start_trace(self, name: str, session_id: str | None, input: Any, metadata: dict | None = None):
        """Starts a root observation; children are created with `.start_observation(...)`."""
        if not self.client:
            return _NoopObservation()
        from langfuse import propagate_attributes

        ctx = propagate_attributes(session_id=session_id, trace_name=name) if session_id else nullcontext()
        with ctx:
            return self.client.start_observation(name=name, as_type="span", input=input, metadata=metadata)

    def flush(self) -> None:
        if self.client:
            self.client.flush()
