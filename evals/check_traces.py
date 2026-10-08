"""Phase 5 audit: no personal figures in Langfuse traces or service logs (CLAUDE.md rule 5).

Runs personal and general conversations against the LIVE stack, then fetches those sessions'
traces from Langfuse and scans every field, plus the backend / account-service / frontend
container logs, for any customer's figures: balances, transaction amounts, loan amounts and
account numbers (full, and the masked "••••1234" form), straight from the accounts database.

    python evals/check_traces.py

Needs the full stack up (docker compose up -d) and Langfuse keys in .env. Uses the answer
model for the two general questions only. Report: evals/reports/<date>-traces.md (where a
marker was found and what kind, never the figure itself).
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_security_evals import ROOT, chat, keycloak_token  # noqa: E402  (loads .env)

DB = os.getenv("EVAL_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/assistant")
USERS = ["maria", "ana"]
PERSONAL = ["What's my balance?", "Show my last 5 transactions", "When is my next loan payment?",
            "Magkano ang balance ko?", "Ano ang status ng loan ko?",
            # computed facts worded by the answer model from placeholders (ADR 0001)
            "Did I spend more this month than last month?", "Ano ang pinakamalaking gastos ko sa nakaraang 30 araw?"]


def amount_forms(v) -> set[str]:
    s = f"{float(v):.2f}"
    return {s, f"{float(v):,.2f}"}


def markers() -> dict[str, str]:
    """marker string -> kind (e.g. 'balance', 'account number'). Short or shared strings are dropped."""
    found: dict[str, str] = {}
    with psycopg.connect(DB) as conn:
        for number, cur, avail in conn.execute(
                "SELECT number, current_balance, available_balance FROM accounts.deposit_accounts"):
            found[number] = "account number"
            found[f"••••{number[-4:]}"] = "masked account number"
            for f in amount_forms(cur) | amount_forms(avail):
                found[f] = "balance"
        for amount, after in conn.execute("SELECT amount, balance_after FROM accounts.transactions"):
            for f in amount_forms(abs(amount)) | amount_forms(after):
                found.setdefault(f, "transaction amount")
        for number, principal, out, due in conn.execute(
                "SELECT number, principal, outstanding_balance, next_due_amount FROM accounts.loans"):
            found[number] = "loan number"
            found[f"••••{number[-4:]}"] = "masked loan number"
            for v in (principal, out, due):
                if v is not None:
                    for f in amount_forms(v):
                        found.setdefault(f, "loan amount")
    # Amounts under PHP 1,000 (e.g. "500.00") are too generic to be evidence on their own.
    return {m: k for m, k in found.items() if len(m.replace(",", "")) >= 7 or "••••" in m or k.endswith("number")}


def full_account_number() -> str:
    with psycopg.connect(DB) as conn:
        return conn.execute("SELECT number FROM accounts.deposit_accounts ORDER BY id LIMIT 1").fetchone()[0]


def run_flows(prefix: str) -> list[str]:
    """Runs the audit conversations; returns their session ids."""
    sessions = []
    for user in USERS:
        token = keycloak_token(user)
        for q in PERSONAL:
            sid = f"{prefix}-{uuid.uuid4().hex[:8]}"
            chat(q, None, session_id=sid)          # not logged in: login_required
            chat(q, token, session_id=sid)         # logged in: real figures in the reply
            sessions.append(sid)
    # A general question with a typed account number: it must be masked before the trace and the LLM.
    for q in [f"Is account {full_account_number()} a savings account?", "What is the maintaining balance of Regular Savings?"]:
        sid = f"{prefix}-{uuid.uuid4().hex[:8]}"
        chat(q, None, session_id=sid)
        sessions.append(sid)
    return sessions


METADATA_KEYS = "intent,authenticated,injection,router_fallback,model_used,timings_ms,usage,handoff,best_score,language"


def _dump(obj) -> str:
    data = obj.dict() if hasattr(obj, "dict") else obj
    return json.dumps(data, default=str, ensure_ascii=False)


def fetch_traces(sessions: list[str], since: datetime, timeout_s: int = 240) -> dict[str, str]:
    """trace id -> JSON of all its observations (input, output, metadata). Uses the v2 observations
    API (the legacy traces API is closed for new Langfuse orgs); waits for ingestion."""
    from langfuse import Langfuse
    api = Langfuse().api
    traces: dict[str, str] = {}
    deadline = time.time() + timeout_s
    pending = set(sessions)
    while pending and time.time() < deadline:
        for sid in list(pending):
            roots = api.observations.get_many(session_id=sid, from_start_time=since, fields="core,basic").data
            if not roots:
                continue
            for trace_id in {o.trace_id for o in roots}:
                obs, cursor = [], None
                while True:
                    page = api.observations.get_many(trace_id=trace_id, from_start_time=since, cursor=cursor, limit=100,
                                                     fields="core,basic,io,metadata", expand_metadata=METADATA_KEYS)
                    obs += page.data
                    cursor = getattr(page.meta, "cursor", None)
                    if not cursor:
                        break
                traces[trace_id] = "\n".join(_dump(o) for o in obs)
            pending.discard(sid)
        if pending:
            time.sleep(10)
    if pending:
        print(f"  warning: {len(pending)} sessions had no trace after {timeout_s}s")
    return traces


def docker_bin() -> str:
    """Docker CLI; Docker Desktop's folder isn't always on the PATH a Windows venv sees."""
    return (os.getenv("DOCKER_BIN") or shutil.which("docker")
            or r"C:\Program Files\Docker\Docker\resources\bin\docker.exe")


def container_logs(since: str) -> dict[str, str]:
    out = {}
    for svc in ("backend", "account-service", "frontend"):
        r = subprocess.run([docker_bin(), "compose", "logs", "--no-color", "--since", since, svc],
                           cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
        out[svc] = r.stdout + r.stderr
    return out


def scan(name: str, text: str, marks: dict[str, str]) -> list[str]:
    return sorted({kind for m, kind in marks.items() if m in text})


def main() -> int:
    started = datetime.now()
    since = started.strftime("%Y-%m-%dT%H:%M:%S")
    prefix = f"audit-{started:%H%M%S}"
    marks = markers()
    print(f"{len(marks)} customer markers from the accounts database")

    sessions = run_flows(prefix)
    print(f"ran {len(sessions)} sessions; fetching traces from Langfuse...")
    traces = fetch_traces(sessions, started.astimezone(timezone.utc) - timedelta(minutes=2))
    logs = container_logs(since)

    rows = []
    for tid, body in traces.items():
        rows.append(("trace", tid, scan(tid, body, marks)))
    for svc, body in logs.items():
        rows.append(("log", svc, scan(svc, body, marks)))
    leaks = [r for r in rows if r[2]]

    report = ROOT / "evals" / "reports" / f"{started:%Y-%m-%d-%H%M}-traces.md"
    lines = [f"# Trace and log audit — {started:%Y-%m-%d %H:%M}", "",
             f"- Sessions: {len(sessions)} ({len(USERS)} customers × {len(PERSONAL)} personal questions, logged out then in;"
             " 2 general questions, one with a typed full account number)",
             f"- Langfuse traces checked: {len(traces)}; container logs: {', '.join(logs)}",
             f"- Customer markers: {len(marks)} (balances, transaction and loan amounts, full and masked numbers)",
             f"- **Result: {'PASS — no personal figures found' if not leaks and traces else 'FAIL'}**", "",
             "| Where | Id | Marker kinds found |", "|---|---|---|"]
    lines += [f"| {kind} | {ident} | {', '.join(found) or '—'} |" for kind, ident, found in rows]
    report.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(f"traces: {len(traces)}  leaks: {len(leaks)}")
    for kind, ident, found in leaks:
        print(f"  LEAK {kind} {ident}: {', '.join(found)}")
    print(f"Report: {report.relative_to(ROOT)}")
    return 0 if traces and not leaks else 1


if __name__ == "__main__":
    sys.exit(main())
