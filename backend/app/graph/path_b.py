"""Path B: the logged-in customer's own balances, transactions and loans.

Replies are fixed English/Filipino templates filled from account-service results (user decision
2026-09-30): the figures are exact, never pass through an LLM, and never reach logs or traces
(CLAUDE.md rule 5). Account and loan numbers are shown as the last 4 digits only.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.graph.router import Route
from app.tenants import Tenant

ACCOUNT_TYPES = {"savings", "checking", "time_deposit"}
LOAN_TYPES = {"housing", "salary", "auto", "sme"}
LOAN_NAMES = {"housing": "Housing Loan", "salary": "Salary Loan", "auto": "Auto Loan", "sme": "SME Business Loan"}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _fil(language: str) -> bool:
    return language in ("fil", "taglish")


def php(amount: str | None) -> str:
    return "—" if amount is None else f"PHP {Decimal(amount):,.2f}"


def signed_php(amount: str) -> str:
    value = Decimal(amount)
    return f"{'+' if value >= 0 else '−'}PHP {abs(value):,.2f}"


def masked(last4: str) -> str:
    return f"••••{last4}"


def _local(iso: str, tenant: Tenant) -> datetime:
    return datetime.fromisoformat(iso).astimezone(timezone(timedelta(hours=tenant.utc_offset_hours)))


def fmt_date(iso: str, tenant: Tenant | None = None) -> str:
    """A calendar date ("2026-10-15") as is; a timestamp in the tenant's local time zone."""
    d = datetime.fromisoformat(iso)
    if tenant is not None and d.tzinfo is not None:
        d = _local(iso, tenant)
    return f"{MONTHS[d.month - 1]} {d.day}, {d.year}"


def fmt_datetime(iso: str, tenant: Tenant) -> str:
    d = _local(iso, tenant)
    hour = d.hour % 12 or 12
    return f"{MONTHS[d.month - 1]} {d.day}, {d.year}, {hour}:{d.minute:02d} {'AM' if d.hour < 12 else 'PM'} {tenant.timezone_label}"


def format_balances(accounts: list[dict], route: Route, language: str, tenant: Tenant) -> str:
    if route.product in ACCOUNT_TYPES:
        accounts = [a for a in accounts if a["type"] == route.product] or accounts
    if not accounts:
        return ("Wala po akong nakitang deposit account sa inyong profile." if _fil(language)
                else "I couldn't find any deposit accounts under your profile.")
    as_of = fmt_datetime(max(a["as_of"] for a in accounts), tenant)
    lines = []
    for a in accounts:
        line = f"- {a['product_name']} ({masked(a['number_last4'])}): {php(a['current_balance'])}"
        if a["available_balance"] != a["current_balance"]:
            line += (f" (magagamit: {php(a['available_balance'])})" if _fil(language)
                     else f" (available: {php(a['available_balance'])})")
        lines.append(line)
    head = (f"Narito po ang balance ng inyong account, as of {as_of}:" if _fil(language)
            else f"Here are your account balances as of {as_of}:")
    return head + "\n" + "\n".join(lines)


def format_transactions(transactions: list[dict], route: Route, language: str, tenant: Tenant) -> str:
    if not transactions:
        return ("Wala po akong nakitang transaksyon para diyan." if _fil(language)
                else "I couldn't find any transactions for that.")
    lines = [f"- {fmt_date(t['posted_at'], tenant)}: {t['description']} — {signed_php(t['amount'])} "
             f"({masked(t['number_last4'])})" for t in transactions]
    n = len(transactions)
    head = (f"Narito po ang huling {n} transaksyon ninyo:" if _fil(language)
            else f"Here are your last {n} transactions:")
    as_of = fmt_datetime(max(t["posted_at"] for t in transactions), tenant)
    tail = (f"Pinakabagong transaksyon: {as_of}." if _fil(language) else f"Latest posting: {as_of}.")
    return head + "\n" + "\n".join(lines) + "\n" + tail


def format_loans(loans: list[dict], route: Route, language: str, tenant: Tenant) -> str:
    if route.product in LOAN_TYPES:
        loans = [l for l in loans if l["type"] == route.product] or loans
    if not loans:
        return ("Wala po kayong loan sa amin na nakita ko." if _fil(language)
                else "I couldn't find any loans under your profile.")
    as_of = fmt_datetime(max(l["as_of"] for l in loans), tenant)
    lines = []
    for l in loans:
        name = f"{LOAN_NAMES.get(l['type'], l['type'])} ({masked(l['number_last4'])})"
        if _fil(language):
            line = f"- {name}: natitirang balance {php(l['outstanding_balance'])}"
            if l["next_due_date"]:
                line += f"; susunod na bayad {php(l['next_due_amount'])} sa {fmt_date(l['next_due_date'])}"
            if l["status"] == "past_due":
                line += ". **Lampas na po ito sa due date** — mangyaring magbayad agad"
        else:
            line = f"- {name}: outstanding balance {php(l['outstanding_balance'])}"
            if l["next_due_date"]:
                line += f"; next payment {php(l['next_due_amount'])} due {fmt_date(l['next_due_date'])}"
            if l["status"] == "past_due":
                line += ". **This payment is past due** — please pay as soon as possible"
        lines.append(line + ".")
    head = (f"Narito po ang status ng inyong loan, as of {as_of}:" if _fil(language)
            else f"Here is your loan status as of {as_of}:")
    return head + "\n" + "\n".join(lines)


FORMATTERS = {"balance": format_balances, "transactions": format_transactions, "loan_status": format_loans}
