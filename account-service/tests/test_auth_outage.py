"""When Keycloak's signing keys can't be fetched, account-service answers 503 (try again), not 401
(log in again), and still returns no data. No database needed: the token is checked first."""

from __future__ import annotations

import asyncio
import time

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from account_service.auth import AuthError, AuthUnavailable, TokenVerifier, warm_up_keys
from account_service.config import Settings
from account_service.main import create_app

ISSUER = "http://localhost:8080/realms/demo-bank"
AUDIENCE = "assistant-api"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def token() -> str:
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": "u1", "iat": now, "exp": now + 300,
                       "customer_id": "cust-001"}, KEY, algorithm="RS256")


def down(_token):
    raise jwt.PyJWKClientConnectionError("timed out")


class NoData:
    def __getattr__(self, name):
        raise AssertionError("data must not be read when the token wasn't checked")


def test_keycloak_outage_is_503_with_no_data():
    app = create_app(Settings(), verifier=TokenVerifier(ISSUER, AUDIENCE, down), data=NoData())
    with TestClient(app) as client:
        for path in ["/me/balances", "/me/transactions", "/me/loans"]:
            r = client.get(path, headers={"Authorization": f"Bearer {token()}"})
            assert r.status_code == 503
            assert set(r.json()) == {"detail"}


def test_outage_error_is_still_an_auth_error():
    try:
        TokenVerifier(ISSUER, AUDIENCE, down).verify(token())
    except AuthUnavailable as exc:
        assert isinstance(exc, AuthError)
    else:
        raise AssertionError("expected AuthUnavailable")


def test_key_warm_up_retries_until_the_keys_load():
    calls = []

    def fetch():
        calls.append(1)
        if len(calls) < 2:
            raise jwt.PyJWKClientConnectionError("starting")
    assert asyncio.run(warm_up_keys(fetch, attempts=3, delay=0)) is True
