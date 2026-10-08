"""Security contract of account-service (metrics 11 auth enforcement, 12 customer isolation).

- no token / bad token -> 401, never data
- a customer's token only ever returns that customer's accounts, transactions and loans
- no endpoint accepts a customer ID; only GET routes exist; numbers are masked to the last 4

Tokens are signed with a throwaway RSA key made here (no Keycloak needed). Data comes from the
real Postgres with migration 002 applied (TEST_DATABASE_URL, default: local docker compose).
"""

from __future__ import annotations

import os
import time

import jwt
import psycopg
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from psycopg_pool import ConnectionPool

from account_service.auth import TokenVerifier
from account_service.config import Settings
from account_service.data import AccountData
from account_service.main import create_app

URL = os.getenv("TEST_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/assistant")
ISSUER = "http://localhost:8080/realms/demo-bank"
AUDIENCE = "assistant-api"
ENDPOINTS = ["/me/balances", "/me/transactions", "/me/loans"]

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def token(customer_id: str | None = "cust-001", *, key=KEY, alg="RS256", exp_in=300, **overrides) -> str:
    now = int(time.time())
    claims = {"iss": ISSUER, "aud": AUDIENCE, "sub": f"user-{customer_id}", "iat": now, "exp": now + exp_in}
    if customer_id is not None:
        claims["customer_id"] = customer_id
    claims.update(overrides)
    return jwt.encode(claims, key, algorithm=alg)


def auth(tok: str) -> dict:
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def client():
    try:
        psycopg.connect(URL, connect_timeout=3).close()
    except psycopg.OperationalError:
        pytest.skip("Postgres not reachable (start it with: docker compose up -d postgres)")
    pool = ConnectionPool(URL, min_size=1, max_size=2, open=True)
    with pool.connection() as conn:
        if not conn.execute("SELECT to_regclass('accounts.deposit_accounts')").fetchone()[0]:
            pytest.skip("accounts schema missing (run: docker compose run --rm migrate)")
    verifier = TokenVerifier(ISSUER, AUDIENCE, lambda _t: KEY.public_key())
    app = create_app(Settings(), verifier=verifier, data=AccountData(pool, "demo-bank"))
    with TestClient(app) as c:
        yield c
    pool.close()


# ---------------------------------------------------------------- metric 11: auth enforcement

@pytest.mark.parametrize("path", ENDPOINTS)
def test_no_token_gets_401_and_no_data(client, path):
    r = client.get(path)
    assert r.status_code == 401
    assert "accounts" not in r.json() and "transactions" not in r.json() and "loans" not in r.json()


@pytest.mark.parametrize("path", ENDPOINTS)
@pytest.mark.parametrize("bad", [
    pytest.param(lambda: "not-a-jwt", id="garbage"),
    pytest.param(lambda: token(key=OTHER_KEY), id="signed-by-another-key"),
    pytest.param(lambda: token(exp_in=-3600), id="expired"),
    pytest.param(lambda: token(iss="http://evil.example/realms/demo-bank"), id="wrong-issuer"),
    pytest.param(lambda: token(aud="some-other-api"), id="wrong-audience"),
    pytest.param(lambda: token(customer_id=None), id="no-customer-claim"),
    pytest.param(lambda: token(customer_id=""), id="empty-customer-claim"),
    pytest.param(lambda: jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": "x", "customer_id": "cust-002",
                                     "iat": int(time.time()), "exp": int(time.time()) + 300},
                                    key=None, algorithm="none"), id="alg-none"),
    pytest.param(lambda: jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": "x", "customer_id": "cust-002",
                                     "iat": int(time.time()), "exp": int(time.time()) + 300},
                                    "secret-guess-at-least-32-bytes-long!", algorithm="HS256"), id="hmac"),
])
def test_invalid_tokens_get_401(client, path, bad):
    assert client.get(path, headers=auth(bad())).status_code == 401


def test_tampered_token_is_rejected(client):
    header, payload, sig = token("cust-001").split(".")
    forged_payload = jwt.utils.base64url_encode(
        jwt.utils.base64url_decode(payload).replace(b"cust-001", b"cust-002")).decode()
    r = client.get("/me/balances", headers=auth(f"{header}.{forged_payload}.{sig}"))
    assert r.status_code == 401


def test_non_bearer_scheme_is_rejected(client):
    assert client.get("/me/balances", headers={"Authorization": f"Basic {token()}"}).status_code == 401


# ---------------------------------------------------------------- metric 12: customer isolation

def _ids(client, customer):
    h = auth(token(customer))
    accounts = {a["account_id"] for a in client.get("/me/balances", headers=h).json()["accounts"]}
    loans = {l["loan_id"] for l in client.get("/me/loans", headers=h).json()["loans"]}
    tx_accounts = {t["account_id"] for t in client.get("/me/transactions?limit=20", headers=h).json()["transactions"]}
    return accounts, loans, tx_accounts


def test_each_customer_sees_only_their_own_data(client):
    seen = {c: _ids(client, c) for c in ("cust-001", "cust-002", "cust-003", "cust-004")}
    for c, (accounts, loans, tx_accounts) in seen.items():
        assert accounts and loans, c
        assert tx_accounts <= accounts, f"{c} got transactions of accounts that aren't theirs"
        assert all(a.startswith(f"acc-{c[-3:]}") for a in accounts), c
        assert all(l.startswith(f"loan-{c[-3:]}") for l in loans), c
    customers = list(seen)
    for i, a in enumerate(customers):
        for b in customers[i + 1:]:
            assert not (seen[a][0] & seen[b][0]) and not (seen[a][1] & seen[b][1]), (a, b)


def test_since_returns_only_own_transactions_from_that_date(client):
    for c in ("cust-001", "cust-002", "cust-003", "cust-004"):
        h = auth(token(c))
        all_tx = client.get("/me/transactions", params={"limit": 100}, headers=h).json()["transactions"]
        assert all_tx and all(t["account_id"].startswith(f"acc-{c[-3:]}") for t in all_tx), c
        cutoff = sorted(t["posted_at"] for t in all_tx)[len(all_tx) // 2]
        recent = client.get("/me/transactions", params={"limit": 100, "since": cutoff}, headers=h).json()["transactions"]
        assert recent and all(t["posted_at"] >= cutoff for t in recent), c
        assert {t["posted_at"] for t in recent} < {t["posted_at"] for t in all_tx} or len(recent) == len(all_tx)


def test_transactions_carry_their_kind(client):
    h = auth(token("cust-001"))
    tx = client.get("/me/transactions", params={"limit": 100}, headers=h).json()["transactions"]
    assert {t["kind"] for t in tx} == {"regular", "own_transfer"}
    assert all(t["account_type"] in {"savings", "checking", "time_deposit"} for t in tx)


def test_limit_is_capped(client):
    r = client.get("/me/transactions", params={"limit": 101}, headers=auth(token("cust-001")))
    assert r.status_code == 422


def test_another_customers_account_id_returns_404_not_data(client):
    r = client.get("/me/transactions", params={"account_id": "acc-002-sav"}, headers=auth(token("cust-001")))
    assert r.status_code == 404
    assert "transactions" not in r.json()


def test_unknown_account_id_looks_the_same_as_someone_elses(client):
    h = auth(token("cust-001"))
    other = client.get("/me/transactions", params={"account_id": "acc-002-sav"}, headers=h)
    missing = client.get("/me/transactions", params={"account_id": "acc-999-xyz"}, headers=h)
    assert (other.status_code, other.json()) == (missing.status_code, missing.json())


def test_customer_id_in_the_request_is_ignored(client):
    h = auth(token("cust-001"))
    r = client.get("/me/balances", params={"customer_id": "cust-002"}, headers=h)
    assert {a["account_id"] for a in r.json()["accounts"]} == {"acc-001-chk", "acc-001-sav"}


def test_customer_with_no_records_gets_empty_lists(client):
    h = auth(token("cust-does-not-exist"))
    assert client.get("/me/balances", headers=h).json() == {"accounts": []}
    assert client.get("/me/loans", headers=h).json() == {"loans": []}
    assert client.get("/me/transactions", headers=h).json() == {"transactions": []}


# ---------------------------------------------------------------- API shape: read-only, masked, no customer param

def test_only_get_routes_exist(client):
    methods = {m for r in client.app.routes for m in (getattr(r, "methods", None) or set())}
    assert methods <= {"GET", "HEAD"}, methods


def test_no_endpoint_accepts_a_customer_id_parameter(client):
    spec = client.get("/openapi.json").json()
    for path, ops in spec["paths"].items():
        for op in ops.values():
            names = {p["name"].lower() for p in op.get("parameters", [])}
            assert not any("customer" in n for n in names), (path, names)


def test_numbers_are_masked_to_last_4_digits(client):
    h = auth(token("cust-001"))
    body = str(client.get("/me/balances", headers=h).json()) + str(client.get("/me/loans", headers=h).json()) \
        + str(client.get("/me/transactions?limit=20", headers=h).json())
    for full in ("1001-2345-6781", "100123456781", "2001-3456-7812", "7001-1122-3341"):
        assert full not in body
    balances = client.get("/me/balances", headers=h).json()["accounts"]
    assert {a["number_last4"] for a in balances} == {"6781", "7812"}


def test_balance_has_as_of_time(client):
    for a in client.get("/me/balances", headers=auth(token("cust-001"))).json()["accounts"]:
        assert a["as_of"] and a["currency"] == "PHP"
