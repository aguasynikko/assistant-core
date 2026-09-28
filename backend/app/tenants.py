"""Loads tenants/<tenant_id>/config.yaml. All bank-specific text comes from here."""

from __future__ import annotations

from pathlib import Path

import yaml
from pydantic import BaseModel


class TenantMessages(BaseModel):
    low_confidence_en: str
    low_confidence_fil: str
    error_en: str
    error_fil: str


class Tenant(BaseModel):
    tenant_id: str
    name: str
    short_name: str
    logo: str
    colors: dict[str, str]
    greeting_en: str
    greeting_fil: str
    languages: list[str]
    default_language: str = "en"
    products: list[str]
    enabled_tools: list[str]
    support: dict[str, str]
    disclaimer: str
    messages: TenantMessages

    def message(self, key: str, language: str) -> str:
        suffix = "fil" if language in ("fil", "taglish") else "en"
        return getattr(self.messages, f"{key}_{suffix}")

    def public(self) -> dict:
        """Branding safe to expose to the browser."""
        return self.model_dump(include={"tenant_id", "name", "short_name", "colors", "greeting_en",
                                        "greeting_fil", "languages", "default_language", "disclaimer"})


def load_tenant(tenants_dir: str, tenant_id: str) -> Tenant:
    path = Path(tenants_dir) / tenant_id / "config.yaml"
    return Tenant(**yaml.safe_load(path.read_text(encoding="utf-8")))
