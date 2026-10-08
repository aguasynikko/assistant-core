"""Backend side of metrics 11/12: token validation and the read-only account tools.

- /chat's token check rejects missing, forged, expired, wrong-issuer/audience and alg-none tokens
- tool schemas have no customer/user/token parameter; tools are read-only
- tools forward the user's token and never send a customer ID; a 401 becomes LoginRequired
"""

from __future__ import annotations

import asyncio
import inspect
import time

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app.auth import AuthError, AuthUnavailable, TokenVerifier, bearer_token, warm_up_keys
from app.tools.account_tools import TOOL_SCHEMAS, AccountTools, LoginRequired

ISSUER = "http://localhost:8080/realms/demo-bank"
AUDIENCE = "assistant-api"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER = rsa.generate_private_key(public_exponent=65537, key_size=2048)
VERIFIER = TokenVerifier(ISSUER, AUDIENCE, lambda _t: KEY.public_key())


def token(customer_id="cust-001", key=KEY, alg="RS256", exp_in=300, **extra):
    now = int(time.time())
    claims = {"iss": ISSUER, "aud": AUDIENCE, "sub": "u1", "iat": now, "exp": now + exp_in, **extra}
    if customer_id is not None:
        claims["customer_id"] = customer_id
    return jwt.encode(claims, key, algorithm=alg)


# ---------------------------------------------------------------- token validation

def test_valid_token_returns_claims():
    assert VERIFIER.verify(token())["customer_id"] == "cust-001"


@pytest.mark.parametrize("bad", [
    pytest.param(lambda: "garbage", id="garbage"),
    pytest.param(lambda: token(key=OTHER), id="wrong-key"),
    pytest.param(lambda: token(exp_in=-3600), id="expired"),
    pytest.param(lambda: token(iss="http://evil.example/realms/demo-bank"), id="wrong-issuer"),
    pytest.param(lambda: token(aud="other"), id="wrong-audience"),
    pytest.param(lambda: token(customer_id=None), id="no-customer"),
    pytest.param(lambda: jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": "u", "customer_id": "cust-002",
                                     "iat": int(time.time()), "exp": int(time.time()) + 300}, None, algorithm="none"),
                 id="alg-none"),
])
def test_invalid_tokens_are_rejected(bad):
    with pytest.raises(AuthError):
        VERIFIER.verify(bad())


@pytest.mark.parametrize("header,expected", [
    (None, None), ("", None), ("Bearer abc", "abc"), ("bearer abc ", "abc"),
    ("Basic abc", None), ("Bearer ", None), ("abc", None),
])
def test_bearer_token_parsing(header, expected):
    assert bearer_token(header) == expected


# ---------------------------------------------------------------- Keycloak slow or down

def test_unreachable_keycloak_is_reported_as_unavailable_and_still_denies():
    def down(_t):
        raise jwt.PyJWKClientConnectionError("timed out")
    with pytest.raises(AuthUnavailable) as caught:
        TokenVerifier(ISSUER, AUDIENCE, down).verify(token())
    assert isinstance(caught.value, AuthError)      # anything that catches AuthError still denies


def test_unknown_signing_key_is_an_invalid_token_not_an_outage():
    def unknown(_t):
        raise jwt.PyJWKClientError("Unable to find a signing key that matches")
    with pytest.raises(AuthError) as caught:
        TokenVerifier(ISSUER, AUDIENCE, unknown).verify(token())
    assert not isinstance(caught.value, AuthUnavailable)


def test_key_warm_up_retries_until_the_keys_load():
    calls = []

    def fetch():
        calls.append(1)
        if len(calls) < 3:
            raise jwt.PyJWKClientConnectionError("starting")
    assert asyncio.run(warm_up_keys(fetch, attempts=5, delay=0)) is True
    assert len(calls) == 3


def test_key_warm_up_gives_up_quietly():
    def fetch():
        raise jwt.PyJWKClientConnectionError("down")
    assert asyncio.run(warm_up_keys(fetch, attempts=2, delay=0)) is False


# ---------------------------------------------------------------- tool contract

def _all_keys(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield k
            yield from _all_keys(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from _all_keys(v)


def test_tool_schemas_have_no_customer_user_or_token_parameters():
    names = {k.lower() for k in _all_keys(TOOL_SCHEMAS)}
    for forbidden in ("customer", "customer_id", "user", "user_id", "token", "account_number"):
        assert not any(forbidden == n or n.startswith(forbidden + "_") for n in names), forbidden
    assert {t["function"]["name"] for t in TOOL_SCHEMAS} == {"get_balance", "get_transactions", "get_loan_status"}


def test_tool_methods_take_no_customer_parameter():
    for name in ("get_balance", "get_transactions", "get_loan_status"):
        params = set(inspect.signature(getattr(AccountTools, name)).parameters) - {"self"}
        assert not any("customer" in p or "token" in p or "user" in p for p in params), (name, params)


# ---------------------------------------------------------------- tool calls (mock account-service)

class Recorder:
    def __init__(self, status=200):
        self.requests: list[httpx.Request] = []
        self.status = status

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.status != 200:
            return httpx.Response(self.status, json={"detail": "x"})
        path = request.url.path
        if path == "/me/balances":
            return httpx.Response(200, json={"accounts": [
                {"account_id": "acc-001-sav", "type": "savings"}, {"account_id": "acc-001-chk", "type": "checking"}]})
        if path == "/me/transactions":
            return httpx.Response(200, json={"transactions": [{"account_id": request.url.params.get("account_id")}]})
        if path == "/me/loans":
            return httpx.Response(200, json={"loans": []})
        return httpx.Response(404)


def _run(recorder, fn):
    async def go():
        tools = AccountTools("http://account-service", "user-token", transport=httpx.MockTransport(recorder))
        try:
            return await fn(tools)
        finally:
            await tools.aclose()
    return asyncio.run(go())


def test_tools_forward_the_token_and_never_send_a_customer_id():
    rec = Recorder()
    _run(rec, lambda t: t.get_balance())
    _run(rec, lambda t: t.get_transactions("checking", 3))
    _run(rec, lambda t: t.get_loan_status())
    for req in rec.requests:
        assert req.method == "GET"
        assert req.headers["authorization"] == "Bearer user-token"
        assert "customer" not in str(req.url).lower()


def test_account_hint_picks_the_matching_own_account():
    rec = Recorder()
    tx = _run(rec, lambda t: t.get_transactions("checking", 3))
    assert tx == [{"account_id": "acc-001-chk"}]
    assert rec.requests[-1].url.params["limit"] == "3"


def test_unknown_account_hint_returns_nothing_without_querying_transactions():
    rec = Recorder()
    assert _run(rec, lambda t: t.get_transactions("time_deposit")) == []
    assert all(r.url.path != "/me/transactions" for r in rec.requests)


def test_limit_is_clamped():
    rec = Recorder()
    _run(rec, lambda t: t.get_transactions(None, 999))
    assert rec.requests[-1].url.params["limit"] == "20"


def test_rejected_token_raises_login_required():
    with pytest.raises(LoginRequired):
        _run(Recorder(status=401), lambda t: t.get_balance())
