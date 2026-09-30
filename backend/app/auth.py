"""Access-token validation for /chat (Keycloak JWKS, RS256, issuer, audience, expiry).

The backend never reads a customer ID from the request or the LLM: a valid token is passed
through to account-service, which takes the customer from the token's `customer_id` claim
(CLAUDE.md rule 2). Same rules as account-service/account_service/auth.py.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

import jwt

ALGORITHMS = ["RS256"]          # never "none" or HMAC
REQUIRED_CLAIMS = ["exp", "iat", "iss", "aud", "sub"]


class AuthError(Exception):
    """No valid customer token."""


@dataclass
class TokenVerifier:
    issuer: str
    audience: str
    key_for: Callable[[str], Any]   # token -> public key (JWKS in production, fixed key in tests)
    leeway_seconds: int = 30

    def verify(self, token: str) -> dict:
        try:
            claims = jwt.decode(token, self.key_for(token), algorithms=ALGORITHMS, audience=self.audience,
                                issuer=self.issuer, leeway=self.leeway_seconds,
                                options={"require": REQUIRED_CLAIMS})
        except jwt.PyJWTError as exc:
            raise AuthError(f"invalid token: {type(exc).__name__}") from None
        if not isinstance(claims.get("customer_id"), str) or not claims["customer_id"]:
            raise AuthError("token has no customer_id claim")
        return claims


def jwks_verifier(issuer: str, audience: str, jwks_url: str) -> TokenVerifier:
    client = jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=300)
    return TokenVerifier(issuer, audience, lambda token: client.get_signing_key_from_jwt(token).key)


def bearer_token(authorization: str | None) -> str | None:
    """The token from an `Authorization: Bearer <token>` header, or None."""
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer":
        return None
    return token.strip() or None
