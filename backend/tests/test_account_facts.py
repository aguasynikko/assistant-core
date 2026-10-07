"""Computed facts for personal questions (ADR 0001): code computes, the LLM only sees placeholders
and direction words. These tests pin the numbers and the rule that no figure is visible to the LLM.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from app.graph.account_facts import FACT_KINDS, compute_facts, period_bounds
from app.graph.router import Route
from app.tenants import load_tenant

TENANT = load_tenant(str(Path(__file__).resolve().parents[2] / "tenants"), "demo-bank")   # UTC+8
PHT = timezone(timedelta(hours=8))
NOW = datetime(2026, 10, 7, 10, 0, tzinfo=PHT)


def tx(day: str, amount: str, description: str, kind: str = "regular", account: str = "acc-sav",
       last4: str = "6781"):
    return {"account_id": account, "number_last4": last4, "posted_at": f"{day}T09:00:00+08:00",
            "description": description, "amount": amount, "kind": kind}


TRANSACTIONS = [
    tx("2026-10-06", "35000.00", "Salary credit"),
    tx("2026-10-05", "-3420.00", "Bills payment - electricity"),
    tx("2026-10-04", "-5000.00", "Online transfer to own checking", "own_transfer"),
    tx("2026-10-04", "5000.00", "Online transfer from own savings", "own_transfer", "acc-chk", "7812"),
    tx("2026-09-20", "-4000.00", "ATM withdrawal"),
    tx("2026-09-15", "35000.00", "Salary credit"),
    tx("2026-09-10", "-15000.00", "Check no. 000123 encashed", account="acc-chk", last4="7812"),
    tx("2026-08-28", "-650.00", "Bills payment - water"),
]
ACCOUNTS = [
    {"account_id": "acc-sav", "type": "savings", "product_name": "Regular Savings", "number_last4": "6781",
     "current_balance": "48340.75", "available_balance": "48340.75", "as_of": "2026-10-07T00:00:00+00:00"},
    {"account_id": "acc-chk", "type": "checking", "product_name": "Checking Account", "number_last4": "7812",
     "current_balance": "126400.00", "available_balance": "121400.00", "as_of": "2026-10-07T00:00:00+00:00"},
]
LOANS = [
    {"loan_id": "l1", "type": "housing", "number_last4": "3341", "outstanding_balance": "3128450.60",
     "next_due_date": "2026-10-22", "next_due_amount": "28750.00", "status": "current", "as_of": "2026-10-07T00:00:00+00:00"},
    {"loan_id": "l2", "type": "auto", "number_last4": "5563", "outstanding_balance": "712300.00",
     "next_due_date": "2026-09-29", "next_due_amount": "13900.00", "status": "past_due", "as_of": "2026-10-07T00:00:00+00:00"},
]
DATA = {"accounts": ACCOUNTS, "transactions": TRANSACTIONS, "loans": LOANS}


def facts(info, period=None, product=None, data=DATA):
    return compute_facts(Route(intent="personal", requested_info=info, period=period, product=product),
                         data, TENANT, NOW)


# ---------------------------------------------------------------- periods (tenant time zone)

def test_this_month_runs_from_the_first_of_the_month_to_now():
    start, end = period_bounds("this_month", NOW)
    assert (start, end) == (datetime(2026, 10, 1, tzinfo=PHT), NOW)


def test_last_month_is_the_whole_previous_calendar_month():
    start, end = period_bounds("last_month", NOW)
    assert (start, end) == (datetime(2026, 9, 1, tzinfo=PHT), datetime(2026, 10, 1, tzinfo=PHT))


def test_last_month_in_january_is_december_of_the_previous_year():
    start, end = period_bounds("last_month", datetime(2027, 1, 15, 8, 0, tzinfo=PHT))
    assert (start, end) == (datetime(2026, 12, 1, tzinfo=PHT), datetime(2027, 1, 1, tzinfo=PHT))


def test_last_30_days():
    start, end = period_bounds("last_30_days", NOW)
    assert (start, end) == (NOW - timedelta(days=30), NOW)


# ---------------------------------------------------------------- money in / money out

def test_money_in_and_out_so_far_this_month_leaves_out_own_transfers():
    f = facts("money_in_out")
    assert f.values["money_in"] == "PHP 35,000.00"
    assert f.values["money_out"] == "PHP 3,420.00"
    assert f.signals["period"] == "so far this month"
    assert f.signals["balance_of_flows"] == "more money in than out"


def test_money_in_and_out_last_month():
    f = facts("money_in_out", "last_month")
    assert (f.values["money_in"], f.values["money_out"]) == ("PHP 35,000.00", "PHP 19,000.00")
    assert f.signals["period"] == "last month"


def test_no_transactions_in_the_period_is_said_without_figures():
    f = facts("money_in_out", data={**DATA, "transactions": []})
    assert f.signals["has_transactions"] == "no"


# ---------------------------------------------------------------- this month vs last month

def test_month_comparison_says_which_way_money_out_moved():
    f = facts("month_comparison")
    assert f.values["this_month_out"] == "PHP 3,420.00" and f.values["last_month_out"] == "PHP 19,000.00"
    assert f.values["out_difference"] == "PHP 15,580.00"
    assert f.signals["money_out_change"] == "less money out so far this month than in all of last month"
    assert f.signals["money_in_change"] == "the same money in so far this month as in all of last month"
    assert "still in progress" in f.signals["note"]


# ---------------------------------------------------------------- largest transactions

def test_largest_money_out_in_the_last_30_days_excludes_own_transfers():
    f = facts("largest_transactions", "last_30_days")
    assert [f.values[f"tx_{i}_amount"] for i in (1, 2, 3)] == ["PHP 15,000.00", "PHP 4,000.00", "PHP 3,420.00"]
    assert f.values["tx_1_description"] == "Check no. 000123 encashed"
    assert f.values["tx_1_date"] == "Sep 10, 2026" and f.values["tx_1_account"] == "••••7812"
    assert f.signals["count"] == "three"


# ---------------------------------------------------------------- loans

def test_next_payment_per_loan_with_past_due_and_timing():
    f = facts("next_payment")
    assert f.values["loan_1_name"] == "Housing Loan (••••3341)"
    assert f.values["loan_1_amount"] == "PHP 28,750.00" and f.values["loan_1_due_date"] == "Oct 22, 2026"
    assert f.values["loan_1_days"] == "15 days"
    assert f.signals["loan_1_status"] == "current, due in more than a week"
    assert f.signals["loan_2_status"] == "past due"


def test_next_payment_for_the_named_loan_only():
    f = facts("next_payment", product="auto")
    assert f.values["loan_1_name"] == "Auto Loan (••••5563)" and "loan_2_name" not in f.values


# ---------------------------------------------------------------- total across accounts

def test_total_balance_across_accounts():
    f = facts("total_balance")
    assert f.values["total_balance"] == "PHP 174,740.75"
    assert f.values["total_available"] == "PHP 169,740.75"
    assert f.values["as_of"].startswith("Oct 7, 2026")
    assert f.signals["accounts"] == "two accounts"


# ---------------------------------------------------------------- what the LLM may see

@pytest.mark.parametrize("info", sorted(FACT_KINDS))
@pytest.mark.parametrize("period", [None, "last_month", "last_30_days"])
def test_nothing_the_llm_sees_contains_a_figure(info, period):
    f = facts(info, period)
    visible = " ".join(f.signals.values()) + " " + " ".join(f.placeholders.values())
    assert not re.search(r"\d", visible), visible
    assert set(f.placeholders) == set(f.values)
