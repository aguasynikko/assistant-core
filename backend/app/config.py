"""Settings from environment variables (see .env.example)."""

from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    tenant_id: str = "demo-bank"
    tenants_dir: str = "tenants"

    database_url: str
    ml_service_url: str = "http://ml-service:8001"

    # Retrieval
    retrieval_vector_k: int = 20
    retrieval_text_k: int = 20
    rerank_candidates: int = 20
    retrieval_top_n: int = 5
    use_reranker: bool = True
    rerank_min_score: float = 0.3       # confidence threshold on rerank scores
    vector_min_score: float = 0.5       # confidence threshold on vector similarity when the reranker is off

    # LLM (model lists live here, never in code)
    llm_router_model: str = ""
    llm_answer_chain: str = ""          # comma-separated, highest priority first
    llm_last_resort: str = ""
    llm_judge_model: str = ""
    llm_pin_model: str = ""             # evals: use exactly this model, no fallback
    llm_reasoning_effort: str = "low"   # for reasoning models (gpt-oss); lower = faster first token
    llm_cooldown_seconds: int = 60
    llm_temperature: float = 0.2
    llm_max_tokens: int = 0             # cap on answer tokens incl. reasoning (0 = provider default)
    llm_personal_replies: bool = True   # answer model words personal replies (ADR 0001); false = templates only
    personal_reply_timeout_seconds: float = 15.0

    # Auth (Keycloak) and account data. Issuer = public URL in the browser; JWKS URL = how the
    # backend reaches Keycloak (inside Docker: http://keycloak:8080/...).
    keycloak_issuer: str = "http://localhost:8080/realms/demo-bank"
    keycloak_jwks_url: str = "http://keycloak:8080/realms/demo-bank/protocol/openid-connect/certs"
    keycloak_audience: str = "assistant-api"
    account_service_url: str = "http://account-service:8002"
    session_ttl_seconds: int = 1800

    # Observability
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_base_url: str = ""
    langfuse_host: str = ""             # older name for langfuse_base_url

    cors_origins: str = "http://localhost:3000"

    @property
    def answer_chain(self) -> list[str]:
        return [m.strip() for m in self.llm_answer_chain.split(",") if m.strip()]

    @property
    def langfuse_url(self) -> str:
        return self.langfuse_base_url or self.langfuse_host or "https://cloud.langfuse.com"


@lru_cache
def get_settings() -> Settings:
    return Settings()
