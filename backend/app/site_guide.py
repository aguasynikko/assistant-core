"""Renders what the website shows from the tenant config into a knowledge document.

The website's home page, product cards, announcements, login options, security notes and contacts come from
tenants/<id>/config.yaml; the assistant only knows what is in tenants/<id>/docs/. This module
writes docs/site-guide.md from the config so the two can't disagree. Written as one FAQ-style
question per section (and chunked one section per chunk), because questions retrieve best
against questions.

    python -m app.site_guide --tenant demo-bank          # write docs/site-guide.md
    python -m app.site_guide --tenant demo-bank --check  # exit 1 if the file is out of date

Then re-run ingestion. Title and effective date come from the file's entry in docs.yaml.
"""

from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

import yaml

from app.content import ContentCatalog
from app.tenants import Tenant, load_tenant

FILE = "site-guide.md"
DEFAULT_TENANTS_DIR = Path(__file__).resolve().parents[2] / "tenants"


def _page_name(href: str, tenant: Tenant, catalog: ContentCatalog) -> str:
    """Human name of the page a website link opens."""
    path, _, anchor = href.partition("#")
    if path.startswith(("/help/", "/products/")):
        doc = catalog.get(path.rsplit("/", 1)[1])
        if doc:
            return f"the *{doc.title}* page"
    if path == "/help":
        return "the Help centre (all documents, searchable)"
    if path == "/dashboard":
        return "Online banking (log in required)"
    for s in tenant.segments:
        if path == f"/{s['id']}":
            return f"the {s['label']} products page"
    return "the home page" if path == "/" else path


def _card_source(card: dict, catalog: ContentCatalog) -> str:
    who = f" For: {card['for_whom']}" if card.get("for_whom") else ""
    doc = catalog.get(Path(card["doc"]).stem)
    if not doc:
        return who
    if doc.key_figure:   # shown on the customer-group page next to the product
        who += f" {doc.key_figure['label']}: {doc.key_figure['value']}."
    where = f"*{doc.title}*"
    if card.get("section"):
        heading = next((b["text"] for b in catalog.blocks(doc.slug)
                        if b["type"] == "heading" and b["id"] == card["section"]), None)
        if heading:
            where += f", section \"{heading}\""
    return f"{who} Details: {where}."


def render(tenant: Tenant, catalog: ContentCatalog) -> str:
    # Read docs.yaml directly: the catalog skips files that don't exist yet (first run).
    meta = yaml.safe_load((catalog.base / "docs.yaml").read_text(encoding="utf-8"))["documents"].get(FILE, {})
    title = meta.get("title") or "Products and Services Guide"
    eff = meta.get("effective_date")
    eff = date.fromisoformat(eff) if isinstance(eff, str) else eff
    name = tenant.name
    out: list[str] = [f"# {title}", ""]
    if eff:
        out += [f"Effective date: {eff:%B} {eff.day}, {eff.year}", ""]
    out += [f"> {tenant.disclaimer}", ""]
    hero = tenant.hero
    if hero.get("title"):
        out += [f"{name}: {hero['title']}. {hero.get('text', '')}".rstrip(), ""]
    out += [f"This guide covers what the {name} website shows: products for each customer group, "
            "online banking, the virtual assistant, security reminders and how to contact us. "
            "Rates, fees, requirements and application steps are in each product's own document.", ""]

    # One "## <topic>: <question>" section each: the doc is chunked one section per chunk
    # (chunk_min_tokens: 0 in docs.yaml), so every question retrieves on its own.
    for seg in tenant.segments:
        audience = seg.get("audience") or seg["title"]
        n = len(seg["products"])
        out += [f"## {seg['label']}: What products does {name} offer for {audience}?", "",
                f"{seg['title']}. {seg['blurb']} {name} has {n} product{'' if n == 1 else 's'} for {audience}:", ""]
        out += [f"- **{c['title']}** - {c['text']}{_card_source(c, catalog)}" for c in seg["products"]]
        out.append("")

    if tenant.announcements:
        out += [f"## Announcements: What are the latest announcements from {name}?", ""]
        for a in tenant.announcements:
            d = date.fromisoformat(a["date"])
            out.append(f"- {d:%B} {d.day}, {d.year}: **{a['title']}** - {a['text']}")
        out.append("")

    if tenant.login_channels or tenant.login_note:
        out += [f"## Online banking: Which online banking services does {name} have, and how do I log in?", ""]
        if tenant.login_note:
            out += [tenant.login_note, ""]
        for ch in tenant.login_channels:
            status = "" if ch.get("available", True) else " (not available)"
            out.append(f"- **{ch['title']}**{status} - {ch['text']}")
        out.append("")

    if tenant.greeting_en:
        out += [f"## Virtual assistant: What can the {name} virtual assistant (chatbot) do, "
                "and which languages does it understand?", "", tenant.greeting_en, "",
                f"Sa Filipino: {tenant.greeting_fil}", "",
                f"After you log in (and in online banking), it says: {tenant.app_greeting_en}", "",
                f"Sa Filipino: {tenant.app_greeting_fil}", "",
                f"To open it, select **{tenant.assistant_label}** on any page of the website. "
                f"Before you ask anything, it lists **{tenant.suggestions_heading_en}** "
                f"(Sa Filipino: {tenant.suggestions_heading_fil}) you can select.", ""]

    sec = tenant.security
    if sec.get("title"):
        out += [f"## Security: Will {name} ever ask for my OTP, password, PIN or card number?", "",
                f"**{sec['title']}.** {sec.get('text', '')}", ""]
        if sec.get("footer"):
            out += [sec["footer"], ""]
        out += [f"- **{l['label']}** - see {_page_name(l['href'], tenant, catalog)}." for l in sec.get("links", [])]
        if tenant.support.get("hotline"):   # where to report it, so security answers include a number
            hours = f" ({tenant.support['hours']})" if tenant.support.get("hours") else ""
            out.append(f"- **Hotline** - {tenant.support['hotline']}{hours}")
        out.append("")

    sup = tenant.support
    if sup:
        hours = f" ({sup['hours']})" if sup.get("hours") else ""
        out += [f"## Contact: How do I contact {name} customer care?", ""]
        if sup.get("hotline"):
            out.append(f"- Hotline: **{sup['hotline']}**{hours}")
        if sup.get("toll_free"):
            out.append(f"- Toll-free: **{sup['toll_free']}**")
        if sup.get("email"):
            out.append(f"- Email: **{sup['email']}**")
        out.append("")

    if tenant.product_actions:
        out += [f"## Products: What can I do on a {name} product page?", ""]
        for a in tenant.product_actions:
            if a["href"].startswith("tel:"):
                out.append(f"- **{a['label']}** - call the hotline.")
            else:
                out.append(f"- **{a['label']}** - opens {_page_name(a['href'], tenant, catalog)}.")
        out.append("")

    links = [(l["label"], "", l["href"]) for l in tenant.utility_links]
    links += [(h["label"], "", h["href"]) for h in (tenant.hero.get("cta"), tenant.hero.get("more")) if h]
    links += [(t["label"], t.get("text", ""), t["href"]) for t in tenant.tasks]
    if links:
        out += [f"## Website: Where can I find things on the {name} website?", ""]
        merged: dict[tuple[str, str], str] = {}   # same link in two places: keep one, with its subtitle
        for label, sub, href in links:
            merged[(label, href)] = merged.get((label, href)) or sub
        for (label, href), sub in merged.items():
            desc = f" ({sub})" if sub else ""
            out.append(f"- **{label}**{desc} - opens {_page_name(href, tenant, catalog)}.")
        out.append("")

    return "\n".join(out).rstrip() + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tenant", default="demo-bank")
    ap.add_argument("--tenants-dir", default=str(DEFAULT_TENANTS_DIR))
    ap.add_argument("--check", action="store_true", help="exit 1 if the file is out of date")
    args = ap.parse_args()
    tenant = load_tenant(args.tenants_dir, args.tenant)
    text = render(tenant, ContentCatalog(args.tenants_dir, args.tenant))
    path = Path(args.tenants_dir) / args.tenant / "docs" / FILE
    current = path.read_text(encoding="utf-8") if path.is_file() else None
    if args.check:
        if current != text:
            print(f"{path} is out of date: run python -m app.site_guide --tenant {args.tenant}")
            return 1
        print(f"{path} is up to date")
        return 0
    if current == text:
        print(f"{path} unchanged")
    else:
        path.write_text(text, encoding="utf-8", newline="\n")
        print(f"wrote {path} - now re-run ingestion")
    return 0


if __name__ == "__main__":
    sys.exit(main())
