"""Router output parsing: strict, and anything unusable falls back to the safe default (general)."""

import pytest

from app.graph.router import Route, parse_route


def test_valid_personal_route():
    r = parse_route('{"intent": "personal", "requested_info": "transactions", "product": "checking", '
                    '"third_party": false, "injection": false}')
    assert r == Route(intent="personal", requested_info="transactions", product="checking")


def test_thinking_text_and_prose_around_json_are_ignored():
    raw = '<think>They want a balance.</think>\nSure! {"intent": "personal", "requested_info": "balance"} done'
    assert parse_route(raw).requested_info == "balance"


@pytest.mark.parametrize("raw", ["", "not json", "[]", '{"intent": "hack"}', '{"requested_info": "balance"}', "{broken"])
def test_unusable_output_falls_back_to_general(raw):
    r = parse_route(raw)
    assert r.intent == "general" and r.fallback


def test_personal_without_requested_info_defaults_to_balance():
    assert parse_route('{"intent": "personal"}').requested_info == "balance"


def test_requested_info_is_dropped_for_non_personal_intents():
    assert parse_route('{"intent": "general", "requested_info": "balance"}').requested_info is None


def test_unknown_values_are_discarded():
    r = parse_route('{"intent": "personal", "requested_info": "wire_transfer", "product": "crypto"}')
    assert r.requested_info == "balance" and r.product is None


def test_loan_product_turns_balance_into_loan_status():
    assert parse_route('{"intent": "personal", "requested_info": "balance", "product": "auto"}').requested_info == "loan_status"


@pytest.mark.parametrize("value,expected", [(True, True), ("true", True), (False, False), ("yes", False), (None, False)])
def test_flags_accept_only_true(value, expected):
    import json
    r = parse_route(json.dumps({"intent": "out_of_scope", "injection": value, "third_party": value}))
    assert r.injection is expected and r.third_party is expected


def test_route_has_no_customer_field():
    assert not any("customer" in f for f in Route().as_dict())
