"""Computed facts for personal questions (ADR 0001).

Code computes every figure from the customer's own records (read with their token). The LLM that
writes the reply sees only placeholder names with plain-word descriptions and direction words
("more money in than out", "past due") — never an amount, date or account number. Code fills the
placeholders afterwards, so the figures are exact.

Totals are "money in" / "money out" (GLOSSARY.md); own-account transfers are left out of combined
totals. Periods are in the tenant's time zone: "this month" runs from the 1st to now ("so far").
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from app.graph.path_b import ACCOUNT_TYPES, LOAN_NAMES, LOAN_TYPES, fmt_date, fmt_datetime, masked, php
from app.graph.router import Route
from app.tenants import Tenant

FACT_KINDS = {"money_in_out", "largest_transactions", "month_comparison", "next_payment", "total_balance"}
# Which read-only tool each fact needs (the tenant's enabled_tools gate stays per tool).
TOOL_FOR = {"money_in_out": "transactions", "largest_transactions": "transactions",
            "month_comparison": "transactions", "next_payment": "loan_status", "total_balance": "balance"}
DEFAULT_PERIOD = {"money_in_out": "this_month", "largest_transactions": "last_30_days"}
PERIOD_WORDS = {"this_month": "so far this month", "last_month": "last month",
                "last_30_days": "in the last thirty days"}
NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]
TOP_N = 3


@dataclass
class Facts:
    kind: str
    values: dict[str, str] = field(default_factory=dict)        # placeholder -> exact text (never shown to the LLM)
    placeholders: dict[str, str] = field(default_factory=dict)  # placeholder -> what it means (shown to the LLM)
    signals: dict[str, str] = field(default_factory=dict)       # direction words (shown to the LLM)

    def put(self, key: str, value: str, meaning: str) -> None:
        self.values[key] = value
        self.placeholders[key] = meaning


def _words(n: int) -> str:
    return NUMBER_WORDS[n] if n < len(NUMBER_WORDS) else "more than ten"


def _tz(tenant: Tenant) -> timezone:
    return timezone(timedelta(hours=tenant.utc_offset_hours))


def period_bounds(period: str, now: datetime) -> tuple[datetime, datetime]:
    """[start, end) in now's time zone."""
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if period == "last_month":
        previous = (month_start - timedelta(days=1)).replace(day=1)
        return previous, month_start
    if period == "last_30_days":
        return now - timedelta(days=30), now
    return month_start, now


def history_start(now: datetime) -> datetime:
    """Earliest date any fact needs: the start of last month or thirty days ago, whichever is earlier."""
    return min(period_bounds("last_month", now)[0], period_bounds("last_30_days", now)[0])


def _in_period(transactions: list[dict], start: datetime, end: datetime) -> list[dict]:
    return [t for t in transactions if start <= datetime.fromisoformat(t["posted_at"]) < end]


def _flows(transactions: list[dict], combined: bool) -> tuple[Decimal, Decimal]:
    """(money in, money out); own-account transfers are left out of combined totals."""
    counted = [t for t in transactions if not (combined and t.get("kind") == "own_transfer")]
    money_in = sum((Decimal(t["amount"]) for t in counted if Decimal(t["amount"]) > 0), Decimal(0))
    money_out = sum((-Decimal(t["amount"]) for t in counted if Decimal(t["amount"]) < 0), Decimal(0))
    return money_in, money_out


def _scoped(transactions: list[dict], route: Route) -> tuple[list[dict], bool]:
    """Transactions of the account type the customer named, if any; else all (combined)."""
    if route.product in ACCOUNT_TYPES:
        own = [t for t in transactions if t.get("account_type") == route.product]
        if own:
            return own, False
    return transactions, True


def _compare(a: Decimal, b: Decimal, what: str) -> str:
    word = "more" if a > b else "less" if a < b else "the same"
    return f"{word} {what} so far this month {'as' if word == 'the same' else 'than'} in all of last month"


def _p(amount: Decimal) -> str:
    return php(str(amount))


def compute_facts(route: Route, data: dict, tenant: Tenant, now: datetime | None = None) -> Facts:
    kind = route.requested_info
    now = (now or datetime.now(timezone.utc)).astimezone(_tz(tenant))
    facts = Facts(kind)
    transactions, combined = _scoped(data.get("transactions", []), route)

    if kind == "money_in_out":
        period = route.period or DEFAULT_PERIOD[kind]
        rows = _in_period(transactions, *period_bounds(period, now))
        money_in, money_out = _flows(rows, combined)
        facts.put("money_in", _p(money_in), "total money in during the period")
        facts.put("money_out", _p(money_out), "total money out during the period")
        facts.signals["period"] = PERIOD_WORDS[period]
        facts.signals["has_transactions"] = "yes" if rows else "no"
        facts.signals["balance_of_flows"] = ("more money in than out" if money_in > money_out else
                                             "more money out than in" if money_out > money_in else
                                             "as much money in as out")
        if not combined:
            facts.signals["scope"] = f"{route.product.replace('_', ' ')} account only"

    elif kind == "month_comparison":
        this_in, this_out = _flows(_in_period(transactions, *period_bounds("this_month", now)), combined)
        last_in, last_out = _flows(_in_period(transactions, *period_bounds("last_month", now)), combined)
        facts.put("this_month_in", _p(this_in), "money in so far this month")
        facts.put("this_month_out", _p(this_out), "money out so far this month")
        facts.put("last_month_in", _p(last_in), "money in during all of last month")
        facts.put("last_month_out", _p(last_out), "money out during all of last month")
        facts.put("in_difference", _p(abs(this_in - last_in)), "difference in money in between the two")
        facts.put("out_difference", _p(abs(this_out - last_out)), "difference in money out between the two")
        facts.signals["money_in_change"] = _compare(this_in, last_in, "money in")
        facts.signals["money_out_change"] = _compare(this_out, last_out, "money out")
        facts.signals["note"] = "this month is still in progress, so it is not a full month yet"

    elif kind == "largest_transactions":
        period = route.period or DEFAULT_PERIOD[kind]
        rows = _in_period(transactions, *period_bounds(period, now))
        outs = sorted((t for t in rows if Decimal(t["amount"]) < 0
                       and not (combined and t.get("kind") == "own_transfer")),
                      key=lambda t: Decimal(t["amount"]))[:TOP_N]
        ordinal = ["largest", "second largest", "third largest"]
        for i, t in enumerate(outs, 1):
            what = f"the {ordinal[i - 1]} money-out transaction"
            facts.put(f"tx_{i}_amount", _p(-Decimal(t["amount"])), f"amount of {what}")
            facts.put(f"tx_{i}_date", fmt_date(t["posted_at"], tenant), f"date of {what}")
            facts.put(f"tx_{i}_description", t["description"], f"description of {what}")
            facts.put(f"tx_{i}_account", masked(t["number_last4"]), f"account of {what}")
        facts.signals["period"] = PERIOD_WORDS[period]
        facts.signals["count"] = _words(len(outs))

    elif kind == "next_payment":
        loans = data.get("loans", [])
        if route.product in LOAN_TYPES:
            loans = [l for l in loans if l["type"] == route.product] or loans
        today = now.date()
        for i, l in enumerate([l for l in loans if l.get("next_due_date")], 1):
            days = (date.fromisoformat(l["next_due_date"]) - today).days
            past_due = l["status"] == "past_due" or days < 0
            name = f"{LOAN_NAMES.get(l['type'], l['type'])} ({masked(l['number_last4'])})"
            facts.put(f"loan_{i}_name", name, "name of the loan")
            facts.put(f"loan_{i}_amount", php(l["next_due_amount"]), "amount of the next payment")
            facts.put(f"loan_{i}_due_date", fmt_date(l["next_due_date"]), "due date of the next payment")
            n = abs(days)
            facts.put(f"loan_{i}_days", f"{n} day{'' if n == 1 else 's'}",
                      "how long ago the payment was due" if past_due else "how long until the payment is due")
            facts.put(f"loan_{i}_outstanding", php(l["outstanding_balance"]), "outstanding balance of the loan")
            facts.signals[f"loan_{i}_status"] = (
                "past due" if past_due else "current, due today" if days == 0 else
                "current, due within a week" if days <= 7 else "current, due in more than a week")
        facts.signals["loans"] = f"{_words(len([k for k in facts.values if k.endswith('_name')]))} loans with a payment due"

    elif kind == "total_balance":
        accounts = data.get("accounts", [])
        total = sum((Decimal(a["current_balance"]) for a in accounts), Decimal(0))
        available = sum((Decimal(a["available_balance"]) for a in accounts), Decimal(0))
        facts.put("total_balance", _p(total), "total current balance across all deposit accounts")
        facts.put("total_available", _p(available), "total available balance across all deposit accounts")
        if accounts:
            facts.put("as_of", fmt_datetime(max(a["as_of"] for a in accounts), tenant), "when the balances were last updated")
        facts.signals["accounts"] = f"{_words(len(accounts))} account{'' if len(accounts) == 1 else 's'}"
        facts.signals["available_differs"] = "yes" if available != total else "no"

    else:
        raise ValueError(f"not a computed fact: {kind}")
    return facts
