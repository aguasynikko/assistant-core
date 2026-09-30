"""Settings from environment variables (see .env.example)."""

from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    tenant_id: str = "demo-bank"
    database_url: str = "postgresql://postgres:postgres@postgres:5432/assistant"

    # Tokens are issued by Keycloak. The issuer is the public URL the browser uses; the JWKS URL
    # is how this service reaches Keycloak (inside Docker: http://keycloak:8080/...).
    keycloak_issuer: str = "http://localhost:8080/realms/demo-bank"
    keycloak_jwks_url: str = "http://keycloak:8080/realms/demo-bank/protocol/openid-connect/certs"
    keycloak_audience: str = "assistant-api"
