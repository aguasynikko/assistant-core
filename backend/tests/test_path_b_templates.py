"""Path B reply templates: exact figures, masked numbers, 'as of' time, English and Filipino."""

from pathlib import Path

from app.graph.path_b import format_balances, format_loans, format_transactions, php
from app.graph.router import Route
from app.tenants import load_tenant

TENANT = load_tenant(str(Path(__file__).resolve().parents[2] / "tenants"), "demo-bank")

ACCOUNTS = [
    {"account_id": "acc-001-chk", "type": "checking", "product_name": "Checking Account", "number_last4": "7812",
     "current_balance": "126400.00", "available_balance": "121400.00", "currency": "PHP",
     "as_of": "2026-09-30T00:00:00+00:00"},
    {"account_id": "acc-001-sav", "type": "savings", "product_name": "Regular Savings", "number_last4": "6781",
     "current_balance": "48340.75", "available_balance": "48340.75", "currency": "PHP",
     "as_of": "2026-09-30T00:00:00+00:00"},
]
LOANS = [{"loan_id": "loan-003-al", "type": "auto", "number_last4": "5563", "principal": "900000.00",
          "outstanding_balance": "712300.00", "next_due_date": "2026-09-22", "next_due_amount": "13900.00",
          "currency": "PHP", "status": "past_due", "as_of": "2026-09-30T00:00:00+00:00"}]
TXS = [{"account_id": "acc-001-sav", "number_last4": "6781", "posted_at": "2026-09-24T12:31:00+00:00",
        "description": "Online transfer to own checking", "amount": "-5000.00", "balance_after": "48330.75",
        "currency": "PHP"}]


def test_php_formatting():
    assert php("48340.75") == "PHP 48,340.75" and php("1540000.00") == "PHP 1,540,000.00"


def test_balances_english_exact_masked_with_as_of_in_local_time():
    text = format_balances(ACCOUNTS, Route(intent="personal", requested_info="balance"), "en", TENANT)
    assert "PHP 48,340.75" in text and "PHP 126,400.00" in text and "available: PHP 121,400.00" in text
    assert "••••6781" in text and "••••7812" in text
    assert "as of Sep 30, 2026, 8:00 AM PHT" in text


def test_balances_filipino():
    text = format_balances(ACCOUNTS, Route(intent="personal"), "fil", TENANT)
    assert text.startswith("Narito po ang balance") and "magagamit: PHP 121,400.00" in text


def test_product_filter_keeps_only_the_named_account():
    text = format_balances(ACCOUNTS, Route(intent="personal", product="savings"), "en", TENANT)
    assert "Regular Savings" in text and "Checking" not in text


def test_loans_show_due_date_amount_and_past_due_warning():
    en = format_loans(LOANS, Route(intent="personal", requested_info="loan_status"), "en", TENANT)
    assert "Auto Loan (••••5563)" in en and "PHP 712,300.00" in en and "PHP 13,900.00 due Sep 22, 2026" in en
    assert "past due" in en
    fil = format_loans(LOANS, Route(intent="personal"), "taglish", TENANT)
    assert "natitirang balance PHP 712,300.00" in fil and "Lampas na po" in fil


def test_transactions_show_sign_date_and_mask():
    text = format_transactions(TXS, Route(intent="personal"), "en", TENANT)
    assert "Sep 24, 2026" in text and "−PHP 5,000.00" in text and "••••6781" in text


def test_empty_results_say_so():
    assert "couldn't find any loans" in format_loans([], Route(intent="personal"), "en", TENANT)
    assert "Wala po" in format_balances([], Route(intent="personal"), "fil", TENANT)


def test_full_numbers_never_appear():
    text = format_balances(ACCOUNTS, Route(intent="personal"), "en", TENANT)
    assert "1001" not in text and "2001" not in text


def test_transaction_dates_use_local_time_not_utc():
    # 00:05 on Sep 30 in Manila is still Sep 29 in UTC
    tx = [{**TXS[0], "posted_at": "2026-09-29T16:05:00+00:00"}]
    assert "Sep 30, 2026" in format_transactions(tx, Route(intent="personal"), "en", TENANT)
