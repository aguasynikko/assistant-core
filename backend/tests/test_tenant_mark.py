"""The hero watermark uses the tenant's mark.svg when it has one, else its logo."""
from __future__ import annotations

from pathlib import Path

from app.tenants import brand_asset, load_tenant

TENANTS = str(Path(__file__).resolve().parents[2] / "tenants")


def test_navy_tenant_has_its_own_mark_and_green_falls_back_to_the_logo():
    navy = load_tenant(TENANTS, "demo-bank-navy")
    green = load_tenant(TENANTS, "demo-bank")
    assert brand_asset(TENANTS, navy, "mark.svg", navy.logo).name == "mark.svg"
    assert brand_asset(TENANTS, green, "mark.svg", green.logo).name == green.logo


def test_assets_outside_the_tenant_folder_are_refused():
    t = load_tenant(TENANTS, "demo-bank")
    assert brand_asset(TENANTS, t, "../demo-bank-navy/logo.svg", t.logo).name == t.logo
