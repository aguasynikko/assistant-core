"""Terminal chat demo against the running backend (Checkpoint 3).

    python scripts/chat_demo.py "What's my savings balance?"               # not logged in
    python scripts/chat_demo.py --user maria "What's my savings balance?"  # logged in as a test user
    python scripts/chat_demo.py --user maria --session s1 "yes"            # resume a pending request

--user gets a token from Keycloak with the DEV-ONLY password-grant client (assistant-dev-cli).
The token itself is never printed. Prints the SSE events as they arrive.
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid

import httpx

KEYCLOAK_TOKEN_URL = "http://localhost:8080/realms/demo-bank/protocol/openid-connect/token"
TEST_PASSWORD = "Demo-Bank-2026!"   # synthetic test users only (see keycloak/realm-export.json)


def get_token(user: str) -> str:
    r = httpx.post(KEYCLOAK_TOKEN_URL, data={"grant_type": "password", "client_id": "assistant-dev-cli",
                                             "username": user, "password": TEST_PASSWORD, "scope": "openid"},
                   timeout=30)  # Keycloak is slow on its first request after a start
    r.raise_for_status()
    return r.json()["access_token"]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("message")
    ap.add_argument("--user", help="test user to log in as (maria, jose, ana, carlo)")
    ap.add_argument("--session", default=None, help="session id (reuse it to continue a conversation)")
    ap.add_argument("--backend", default="http://localhost:8000")
    args = ap.parse_args()

    headers = {"Authorization": f"Bearer {get_token(args.user)}"} if args.user else {}
    session = args.session or f"demo-{uuid.uuid4().hex[:8]}"
    print(f"session={session} user={args.user or '(not logged in)'}\n")
    with httpx.stream("POST", f"{args.backend}/chat", json={"session_id": session, "message": args.message},
                      headers=headers, timeout=120) as r:
        event = None
        for line in r.iter_lines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data = json.loads(line[5:])
                if event == "token":
                    sys.stdout.write(data["text"])
                    sys.stdout.flush()
                else:
                    print(f"\n[{event}] {json.dumps(data, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
