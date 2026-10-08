"""Access-token validation for /chat (Keycloak JWKS, RS256, issuer, audience, expiry).

The backend never reads a customer ID from the request or the LLM: a valid token is passed
through to account-service, which takes the customer from the token's `customer_id` claim
(CLAUDE.md rule 2). Same rules as account-service/account_service/auth.py.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Any, Callable

import jwt

ALGORITHMS = ["RS256"]          # never "none" or HMAC
REQUIRED_CLAIMS = ["exp", "iat", "iss", "aud", "sub"]
# Keycloak's signing keys: a slow Keycloak fails a check in 5 s (not PyJWT's 30 s), and the key set is
# fetched at most once an hour (keys already looked up by `kid` stay cached).
JWKS_TIMEOUT_SECONDS = 5
JWKS_CACHE_SECONDS = 3600

log = logging.getLogger(__name__)


class AuthError(Exception):
    """No valid customer token."""


class AuthUnavailable(AuthError):
    """Keycloak's signing keys couldn't be fetched, so the token wasn't checked. Still an AuthError
    (no data is ever returned), but callers can say "try again" instead of "log in again"."""


@dataclass
class TokenVerifier:
    issuer: str
    audience: str
    key_for: Callable[[str], Any]   # token -> public key (JWKS in production, fixed key in tests)
    leeway_seconds: int = 30
    prefetch: Callable[[], Any] | None = None   # loads the signing keys ahead of the first request

    def verify(self, token: str) -> dict:
        try:
            claims = jwt.decode(token, self.key_for(token), algorithms=ALGORITHMS, audience=self.audience,
                                issuer=self.issuer, leeway=self.leeway_seconds,
                                options={"require": REQUIRED_CLAIMS})
        except jwt.PyJWKClientConnectionError:
            raise AuthUnavailable("signing keys unavailable") from None
        except jwt.PyJWTError as exc:
            raise AuthError(f"invalid token: {type(exc).__name__}") from None
        if not isinstance(claims.get("customer_id"), str) or not claims["customer_id"]:
            raise AuthError("token has no customer_id claim")
        return claims


def jwks_verifier(issuer: str, audience: str, jwks_url: str) -> TokenVerifier:
    client = jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=JWKS_CACHE_SECONDS,
                             timeout=JWKS_TIMEOUT_SECONDS)
    return TokenVerifier(issuer, audience, lambda token: client.get_signing_key_from_jwt(token).key,
                         prefetch=client.get_jwk_set)


async def warm_up_keys(fetch: Callable[[], Any], attempts: int = 24, delay: float = 5.0) -> bool:
    """Fetch the signing keys at startup, retrying while Keycloak is still starting, so the first
    customer request doesn't wait on Keycloak. Not fatal: if it gives up, the first request fetches."""
    for attempt in range(attempts):
        try:
            await asyncio.to_thread(fetch)
            log.info("signing keys loaded")
            return True
        except jwt.PyJWTError:
            if attempt < attempts - 1:
                await asyncio.sleep(delay)
    log.warning("signing keys not loaded at startup; the first request will fetch them")
    return False


def bearer_token(authorization: str | None) -> str | None:
    """The token from an `Authorization: Bearer <token>` header, or None."""
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer":
        return None
    return token.strip() or None

