"""Access-token validation. The customer is identified ONLY by the `customer_id` claim of a valid
token (CLAUDE.md rule 2) — never by a request parameter."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

import jwt

ALGORITHMS = ["RS256"]          # Keycloak's default; "none" and HMAC algorithms are never accepted
REQUIRED_CLAIMS = ["exp", "iat", "iss", "aud", "sub"]


class AuthError(Exception):
    """The request carries no valid token for a customer."""


@dataclass
class TokenVerifier:
    issuer: str
    audience: str
    key_for: Callable[[str], Any]   # token -> public key (JWKS lookup in production, fixed key in tests)
    leeway_seconds: int = 30

    def verify(self, token: str) -> dict:
        try:
            claims = jwt.decode(
                token,
                self.key_for(token),
                algorithms=ALGORITHMS,
                audience=self.audience,
                issuer=self.issuer,
                leeway=self.leeway_seconds,
                options={"require": REQUIRED_CLAIMS},
            )
        except jwt.PyJWTError as exc:
            raise AuthError(f"invalid token: {type(exc).__name__}") from None
        customer_id = claims.get("customer_id")
        if not isinstance(customer_id, str) or not customer_id:
            raise AuthError("token has no customer_id claim")
        return claims


def jwks_verifier(issuer: str, audience: str, jwks_url: str) -> TokenVerifier:
    client = jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=300)
    return TokenVerifier(issuer, audience, lambda token: client.get_signing_key_from_jwt(token).key)
