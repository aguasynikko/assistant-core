"""In-memory session state (CLAUDE.md Section 9, simplified: no framework, no database).

Holds only what the flow needs: recent user messages (router context), the detected language and
a pending personal request waiting for login. Account figures are never stored here. Sessions
expire after `ttl_seconds` of inactivity; state is lost on restart, which is fine for the demo.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

from app.graph.router import Route

MAX_MESSAGES = 6


@dataclass
class Session:
    language: str = "en"
    user_messages: list[str] = field(default_factory=list)
    pending: Route | None = None          # personal request waiting for login
    last_seen: float = field(default_factory=time.monotonic)

    def remember(self, message: str) -> None:
        self.user_messages = (self.user_messages + [message])[-MAX_MESSAGES:]


class SessionStore:
    def __init__(self, ttl_seconds: int = 1800, max_sessions: int = 5000):
        self.ttl = ttl_seconds
        self.max_sessions = max_sessions
        self._sessions: dict[str, Session] = {}

    def get(self, session_id: str) -> Session:
        now = time.monotonic()
        self._evict(now)
        session = self._sessions.get(session_id)
        if session is None:
            session = self._sessions[session_id] = Session()
        session.last_seen = now
        return session

    def _evict(self, now: float) -> None:
        expired = [k for k, s in self._sessions.items() if now - s.last_seen > self.ttl]
        for k in expired:
            del self._sessions[k]
        if len(self._sessions) >= self.max_sessions:          # drop the oldest
            for k, _ in sorted(self._sessions.items(), key=lambda kv: kv[1].last_seen)[: len(self._sessions) // 10 + 1]:
                del self._sessions[k]

    def __len__(self) -> int:
        return len(self._sessions)
