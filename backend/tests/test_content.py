"""Website content: parsing, catalog, endpoints (list, get by slug, 404, PDF, tenant scoping)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.content import ContentCatalog, html_blocks, markdown_blocks
from app.content_api import router

REAL_TENANTS = Path(__file__).resolve().parents[2] / "tenants"
# Palayan Bank (green, the demo) and the navy/gold Demo Bank kept for the rebrand screenshot.
TENANTS = ["demo-bank", "demo-bank-navy"]

MD = """# Title

Effective date: July 1, 2026

> Sample content — not an official policy.

## Rates

Intro with **bold** text
over two lines.

| Term | Rate |
|---|---|
| 30 days | 2.00% |

### Steps

1. First
2. Second:
   - sub a
   - sub b
3. Third

- Bullet

> Tip: bring your ID.
"""


def test_markdown_blocks():
    b = markdown_blocks(MD)
    assert [x["type"] for x in b] == ["heading", "paragraph", "table", "heading", "list", "list", "note"]
    assert b[0] == {"type": "heading", "level": 2, "text": "Rates", "id": "rates"}
    assert b[1]["text"] == "Intro with **bold** text over two lines."
    assert b[2] == {"type": "table", "header": ["Term", "Rate"], "rows": [["30 days", "2.00%"]]}
    assert b[4]["ordered"] and b[4]["items"][1] == {"text": "Second:", "children": ["sub a", "sub b"]}
    assert not b[5]["ordered"] and b[6]["text"] == "Tip: bring your ID."


def test_title_effective_date_and_sample_note_are_not_in_the_body():
    text = str(markdown_blocks(MD))
    assert "Title" not in text and "July 1, 2026" not in text and "Sample content" not in text


def test_html_blocks_from_pdf_source():
    html = """<html><head><title>T</title><style>h1{}</style></head><body>
    <header><span>Bank</span></header><h1>Fees</h1><p class="meta">Effective date: July 1, 2026</p>
    <p class="disclaimer">Sample content — not an official policy.</p>
    <h2>Deposits</h2><p>All fees in <b>PHP</b>.</p>
    <table><tr><th>Service</th><th>Fee</th></tr><tr><td>Checkbook</td><td>PHP 450</td></tr></table>
    <ul><li>One</li><li>Two<ul><li>nested</li></ul></li></ul></body></html>"""
    b = html_blocks(html)
    assert [x["type"] for x in b] == ["heading", "paragraph", "table", "list"]
    assert b[1]["text"] == "All fees in **PHP**."
    assert b[2] == {"type": "table", "header": ["Service", "Fee"], "rows": [["Checkbook", "PHP 450"]]}
    assert b[3]["items"][1]["children"] == ["nested"]
    assert "Bank" not in str(b) and "Sample content" not in str(b)


def test_every_real_document_parses_to_content():
    catalog = ContentCatalog(str(REAL_TENANTS), "demo-bank")
    assert len(catalog.docs) >= 17
    for slug in catalog.docs:
        blocks = catalog.blocks(slug)
        assert any(b["type"] == "heading" for b in blocks), slug
        assert len(blocks) >= 3, slug


# ---------------------------------------------------------------- endpoints + tenant scoping

def _tenant(root: Path, tenant: str, docs: dict[str, str]):
    d = root / tenant / "docs"
    d.mkdir(parents=True)
    lines = ["documents:"]
    for name, body in docs.items():
        (d / name).write_text(body, encoding="utf-8")
        lines += [f"  {name}:", f"    title: {tenant} {name}", "    doc_type: product", "    product: savings",
                  "    effective_date: 2026-07-01"]
    (root / tenant / "docs.yaml").write_text("\n".join(lines) + "\n", encoding="utf-8")


@pytest.fixture
def client(tmp_path):
    _tenant(tmp_path, "bank-a", {"savings.md": "# S\n\n## Rates\n\nA text.\n", "loans.md": "# L\n\n## Terms\n\nB.\n"})
    _tenant(tmp_path, "bank-b", {"secret.md": "# Other bank\n\n## X\n\nNot yours.\n"})
    (tmp_path / "bank-a" / "docs" / "unlisted.md").write_text("# Hidden\n", encoding="utf-8")
    app = FastAPI()
    app.include_router(router)
    app.state.content = ContentCatalog(str(tmp_path), "bank-a")
    return TestClient(app)


def test_list_returns_only_this_tenants_listed_documents(client):
    docs = client.get("/content").json()["documents"]
    assert {d["slug"] for d in docs} == {"savings", "loans"}
    assert docs[0]["headings"]


def test_get_by_slug(client):
    page = client.get("/content/savings").json()
    assert page["doc"]["title"] == "bank-a savings.md" and page["doc"]["effective_date"] == "2026-07-01"
    assert page["blocks"][0]["text"] == "Rates" and page["toc"] == [{"id": "rates", "text": "Rates"}]
    assert [r["slug"] for r in page["related"]] == ["loans"]


def test_list_returns_key_figures_of_this_tenants_documents_only(tmp_path):
    _tenant(tmp_path, "bank-a", {"savings.md": "# S\n\n## Rates\n\nRate: 2.00% a year.\n", "loans.md": "# L\n"})
    _tenant(tmp_path, "bank-b", {"savings.md": "# S\n\n## Rates\n\nRate: 9.99% a year.\n"})
    for bank, value in (("bank-a", "2.00% a year"), ("bank-b", "9.99% a year")):
        with (tmp_path / bank / "docs.yaml").open("a", encoding="utf-8") as f:
            f.write("  extra.md: {title: x}\n")   # unlisted file: skipped
        meta = (tmp_path / bank / "docs.yaml").read_text(encoding="utf-8")
        meta = meta.replace("  savings.md:\n", f"  savings.md:\n    key_figure: {{label: Interest rate, value: '{value}'}}\n")
        (tmp_path / bank / "docs.yaml").write_text(meta, encoding="utf-8")
    app = FastAPI()
    app.include_router(router)
    app.state.content = ContentCatalog(str(tmp_path), "bank-a")
    docs = {d["slug"]: d for d in TestClient(app).get("/content").json()["documents"]}
    assert docs["savings"]["key_figure"] == {"label": "Interest rate", "value": "2.00% a year"}
    assert docs["loans"]["key_figure"] is None
    assert TestClient(app).get("/content/savings").json()["doc"]["key_figure"]["value"] == "2.00% a year"


@pytest.mark.parametrize("slug", ["nope", "secret", "unlisted", "..", "..%2Fbank-b%2Fdocs%2Fsecret"])
def test_unknown_other_tenant_unlisted_or_traversal_slugs_are_404(client, slug):
    assert client.get(f"/content/{slug}").status_code == 404


def test_pdf_only_for_pdf_documents(client):
    assert client.get("/content/savings/pdf").status_code == 404


def test_real_pdf_download():
    app = FastAPI()
    app.include_router(router)
    app.state.content = ContentCatalog(str(REAL_TENANTS), "demo-bank")
    r = TestClient(app).get("/content/fee-schedule/pdf")
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf" and r.content[:4] == b"%PDF"


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_every_card_announcement_task_and_utility_link_in_the_tenant_config_resolves(tenant_id):
    """No dead links: cards point at listed docs (and existing sections), links at real pages."""
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    catalog = ContentCatalog(str(REAL_TENANTS), tenant_id)
    for seg in tenant.segments:
        for card in seg["products"]:
            slug = Path(card["doc"]).stem
            assert slug in catalog.docs, card
            if card.get("section"):
                assert card["section"] in [b["id"] for b in catalog.blocks(slug) if b["type"] == "heading"], card
    segment_pages = {f"/{s['id']}" for s in tenant.segments}
    links = [a["href"] for a in tenant.announcements if a.get("href")] + [l["href"] for l in tenant.utility_links]
    links += [t["href"] for t in tenant.tasks] + [l["href"] for l in tenant.security.get("links", [])]
    for href in links:
        path = href.split("#")[0]
        if path.startswith(("/products/", "/help/")):
            assert path.rsplit("/", 1)[1] in catalog.docs, href
        else:
            assert path in segment_pages | {"/", "/help", "/dashboard"}, href


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_home_has_tasks_and_dated_announcements_that_each_link_or_ask(tenant_id):
    from datetime import date
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    assert tenant.tasks and all(t["label"] and t["href"] for t in tenant.tasks)
    assert tenant.announcements
    for a in tenant.announcements:
        date.fromisoformat(a["date"])              # a real date, e.g. "2026-09-01"
        assert a["title"] and a["text"], a
        assert bool(a.get("href")) != bool(a.get("ask")), f"link to a page or ask the assistant, not both: {a}"


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_utility_bar_holds_only_links_not_in_the_main_navigation(tenant_id):
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    main_nav = {f"/{s['id']}" for s in tenant.segments} | {"/help", "/dashboard"}   # SiteHeader tabs
    assert not [l for l in tenant.utility_links if l["href"].split("#")[0] in main_nav]


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_site_guide_dates_each_announcement_and_names_the_assistant_button(tenant_id):
    from datetime import date
    from app.site_guide import render
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    guide = render(tenant, ContentCatalog(str(REAL_TENANTS), tenant_id))
    for a in tenant.announcements:
        d = date.fromisoformat(a["date"])
        assert f"{d:%B} {d.day}, {d.year}" in guide and a["title"] in guide, a
    assert tenant.assistant_label in guide


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_assistant_greetings_and_suggestions_are_in_english_and_filipino(tenant_id):
    """Logged out (public site) and logged in (online banking): the bank's wording, both languages."""
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    for key in ("greeting", "app_greeting"):
        en, fil = getattr(tenant, f"{key}_en"), getattr(tenant, f"{key}_fil")
        assert en.strip() and fil.strip() and en != fil, key
    for key in ("suggestions", "app_suggestions"):
        en, fil = getattr(tenant, f"{key}_en"), getattr(tenant, f"{key}_fil")
        assert en and fil and not set(en) & set(fil), key
    public = tenant.public()
    for key in ("greeting_en", "greeting_fil", "app_greeting_en", "app_greeting_fil",
                "suggestions_en", "suggestions_fil", "app_suggestions_en", "app_suggestions_fil"):
        assert public[key], key


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_logged_out_suggestions_are_answered_without_a_login(tenant_id):
    """A first try from the public site gets an answer, not a login wall (no own-account questions)."""
    from app.graph.guard import fallback_route
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    personal = [q for q in tenant.suggestions_en + tenant.suggestions_fil if fallback_route(q).intent != "general"]
    assert not personal


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_site_guide_has_the_assistant_greetings_in_both_languages(tenant_id):
    from app.site_guide import render
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    guide = render(tenant, ContentCatalog(str(REAL_TENANTS), tenant_id))
    section = next(p for p in guide.split("\n## ") if p.startswith("Virtual assistant:"))
    for greeting in (tenant.greeting_en, tenant.greeting_fil, tenant.app_greeting_en, tenant.app_greeting_fil):
        assert greeting.strip() in section, greeting


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_each_account_loan_type_has_exactly_one_product_document(tenant_id):
    """Online banking names a loan and links its help from the catalog's `loan_type`, not from code."""
    docs = ContentCatalog(str(REAL_TENANTS), tenant_id).list()
    for loan_type in ("housing", "salary", "auto", "sme"):   # db/migrations/002_accounts.sql loans.type
        matches = [d for d in docs if d["loan_type"] == loan_type]
        assert [d["doc_type"] for d in matches] == ["product"], (loan_type, [d["slug"] for d in matches])


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_site_guide_has_the_suggested_questions_heading_in_both_languages(tenant_id):
    from app.site_guide import render
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    public = tenant.public()
    en, fil = public["suggestions_heading_en"], public["suggestions_heading_fil"]
    assert en.strip() and fil.strip() and en != fil
    guide = render(tenant, ContentCatalog(str(REAL_TENANTS), tenant_id))
    section = next(p for p in guide.split("\n## ") if p.startswith("Virtual assistant:"))
    assert en in section and fil in section


# ---------------------------------------------------------------- website content is in the knowledge base

# Config values the website doesn't show as text, or that aren't facts: ids, links, icons,
# colours, button labels, suggested questions sent to the assistant (questions, not facts) and
# time zone settings.
_NOT_CONTENT = {"tenant_id", "colors", "languages", "default_language", "suggestions_en", "suggestions_fil",
                "app_suggestions_en", "app_suggestions_fil",
                "utc_offset_hours", "timezone_label",
                "id", "href", "icon", "doc", "section", "ask", "cta", "available", "audience",
                "date"}   # announcement dates are written out in words (checked below)


def _website_texts(value, key=None):
    if key in _NOT_CONTENT:
        return
    if isinstance(value, dict):
        for k, v in value.items():
            yield from _website_texts(v, k)
    elif isinstance(value, list):
        for v in value:
            yield from _website_texts(v, key)
    elif isinstance(value, str) and value.strip():
        yield key, value


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_site_guide_is_up_to_date(tenant_id):
    """docs/site-guide.md is generated from config.yaml; regenerate after editing the config."""
    from app.site_guide import FILE, render
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    on_disk = (REAL_TENANTS / tenant_id / "docs" / FILE).read_text(encoding="utf-8")
    assert on_disk == render(tenant, ContentCatalog(str(REAL_TENANTS), tenant_id)), \
        f"run: cd backend && python -m app.site_guide --tenant {tenant_id} (then re-run ingestion)"


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_every_text_the_website_shows_from_the_config_is_in_the_knowledge_base(tenant_id):
    """A new config field shown on the site must be added to the site guide (or to _NOT_CONTENT)."""
    from app.site_guide import render
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    guide = render(tenant, ContentCatalog(str(REAL_TENANTS), tenant_id))
    missing = [(k, v) for k, v in _website_texts(tenant.public()) if v.strip() not in guide]
    assert not missing, missing


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_site_guide_lists_every_card_under_its_customer_group(tenant_id):
    from app.site_guide import FILE
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    guide = (REAL_TENANTS / tenant_id / "docs" / FILE).read_text(encoding="utf-8")
    sections = {part.split("\n", 1)[0].split(":")[0].strip(): part for part in guide.split("\n## ")[1:]}
    for seg in tenant.segments:
        assert seg["label"] in sections, seg["label"]
        for card in seg["products"]:
            assert f"**{card['title']}**" in sections[seg["label"]], (seg["label"], card["title"])


def _plain_text(blocks: list[dict]) -> str:
    """Everything a document page shows, without the **bold**/*italic* markers."""
    parts = []
    for b in blocks:
        if b["type"] == "list":
            parts += [t for i in b["items"] for t in [i["text"], *i["children"]]]
        elif b["type"] == "table":
            parts += b["header"] + [c for row in b["rows"] for c in row]
        else:
            parts.append(b["text"])
    return "\n".join(parts).replace("*", "")


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_every_key_figure_appears_word_for_word_in_its_document(tenant_id):
    catalog = ContentCatalog(str(REAL_TENANTS), tenant_id)
    declared = [d for d in catalog.docs.values() if d.key_figure]
    assert declared
    for d in declared:
        assert d.key_figure["label"].strip() and d.key_figure["value"].strip(), d.slug
        assert d.key_figure["value"] in _plain_text(catalog.blocks(d.slug)), (d.slug, d.key_figure)
    for d in catalog.docs.values():
        for f in d.key_facts:
            assert f["label"].strip() and f["value"].strip(), d.slug
            assert f["value"] in _plain_text(catalog.blocks(d.slug)), (d.slug, f)


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_every_product_on_a_customer_group_page_has_a_key_figure(tenant_id):
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    catalog = ContentCatalog(str(REAL_TENANTS), tenant_id)
    for seg in tenant.segments:
        for card in seg["products"]:
            assert catalog.get(Path(card["doc"]).stem).key_figure, (seg["id"], card["title"])


@pytest.mark.parametrize("tenant_id", TENANTS)
def test_customer_group_copy_in_the_config_holds_no_figures(tenant_id):
    """Figures come from the documents (key_figure in docs.yaml), so the site can't disagree with them."""
    import re
    from app.tenants import load_tenant
    tenant = load_tenant(str(REAL_TENANTS), tenant_id)
    for seg in tenant.segments:
        texts = [seg["title"], seg["blurb"], seg.get("audience", "")]
        texts += [v for card in seg["products"] for k, v in card.items() if k not in ("doc", "section")]
        assert not [t for t in texts if re.search(r"\d", t)], seg["id"]


def test_product_actions_are_in_the_guide_and_the_call_matches_the_hotline():
    """Every next step on a product page is written into the site guide (rule 13), and the call
    action dials the number the rest of the site shows."""
    from app.tenants import load_tenant
    base = Path(__file__).resolve().parents[2] / "tenants"
    for tenant_id in ("demo-bank", "demo-bank-navy"):
        t = load_tenant(str(base), tenant_id)
        guide = (base / tenant_id / "docs" / "site-guide.md").read_text(encoding="utf-8")
        for action in t.product_actions:
            assert action["label"] in guide, f"{tenant_id}: {action['label']!r} missing from the site guide"
        call = next(a for a in t.product_actions if a["href"].startswith("tel:"))
        digits = lambda s: "".join(ch for ch in s if ch.isdigit())
        assert digits(call["href"]) == digits(t.support["hotline"]), tenant_id
