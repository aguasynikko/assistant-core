"""Loads tenants/<tenant_id>/config.yaml. All bank-specific text comes from here."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel


class TenantMessages(BaseModel):
    low_confidence_en: str
    low_confidence_fil: str
    error_en: str
    error_fil: str
    login_required_en: str
    login_required_fil: str
    out_of_scope_en: str
    out_of_scope_fil: str
    blocked_en: str
    blocked_fil: str
    only_own_data_en: str
    only_own_data_fil: str
    personal_error_en: str
    personal_error_fil: str
    cannot_calculate_en: str = "I can't calculate that for you, but here is what I can show you:"
    cannot_calculate_fil: str = "Hindi ko po iyan makakalkula, pero narito ang maipapakita ko:"


class Tenant(BaseModel):
    tenant_id: str
    name: str
    short_name: str
    logo: str
    colors: dict[str, str]
    greeting_en: str
    greeting_fil: str
    # Logged in (online banking, or after logging in from the public site).
    app_greeting_en: str
    app_greeting_fil: str
    languages: list[str]
    default_language: str = "en"
    products: list[str]
    enabled_tools: list[str]
    support: dict[str, str]
    disclaimer: str
    hero: dict[str, Any] = {}
    assistant_label: str = "Ask the virtual assistant"
    utility_links: list[dict[str, str]] = []
    # Next steps on every product page, under its key facts (label + href; tel: for the hotline).
    product_actions: list[dict[str, str]] = []
    tasks: list[dict[str, str]] = []
    announcements: list[dict[str, str]] = []
    security: dict[str, Any] = {}
    login_channels: list[dict[str, Any]] = []
    login_note: str = ""
    segments: list[dict[str, Any]] = []
    suggestions_en: list[str] = []
    suggestions_fil: list[str] = []
    app_suggestions_en: list[str] = []
    app_suggestions_fil: list[str] = []
    suggestions_heading_en: str = "Suggested questions"
    suggestions_heading_fil: str = "Mga puwedeng itanong"
    utc_offset_hours: float = 0
    timezone_label: str = "UTC"
    messages: TenantMessages

    def message(self, key: str, language: str) -> str:
        suffix = "fil" if language in ("fil", "taglish") else "en"
        return getattr(self.messages, f"{key}_{suffix}")

    def public(self) -> dict:
        """Branding safe to expose to the browser."""
        return self.model_dump(include={"tenant_id", "name", "short_name", "colors", "greeting_en",
                                        "greeting_fil", "app_greeting_en", "app_greeting_fil", "languages", "default_language", "disclaimer",
                                        "hero", "assistant_label", "utility_links", "product_actions", "tasks", "announcements", "security",
                                        "segments", "suggestions_en", "suggestions_fil", "support", "login_channels", "login_note",
                                        "app_suggestions_en", "app_suggestions_fil", "suggestions_heading_en", "suggestions_heading_fil",
                                        "utc_offset_hours", "timezone_label"})


def load_tenant(tenants_dir: str, tenant_id: str) -> Tenant:
    path = Path(tenants_dir) / tenant_id / "config.yaml"
    return Tenant(**yaml.safe_load(path.read_text(encoding="utf-8")))


def brand_asset(tenants_dir: str, tenant: Tenant, name: str, fallback: str) -> Path:
    """A file in the tenant's folder, or `fallback` when `name` is missing or outside the folder."""
    base = (Path(tenants_dir) / tenant.tenant_id).resolve()
    path = (base / name).resolve()
    if base not in path.parents or not path.is_file():
        path = (base / fallback).resolve()
    return path
