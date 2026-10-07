"""Validates evals/eval_set.yaml against the tenant's documents.

Checks:
  - required fields, valid enum values, unique ids
  - every expected_source exists in tenants/<tenant>/docs/ and is listed in docs.yaml
  - every must_include string appears (case-insensitive) in at least one expected source
  - every file in docs/ is listed in docs.yaml, and vice versa

PDF text is checked against its HTML source in pdf-src/.

Usage: python evals/check_eval_set.py [--tenant demo-bank]
"""

from __future__ import annotations

import argparse
import html
import re
import sys
from collections import Counter
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent

CATEGORIES = {"general", "unanswerable", "personal", "out_of_scope", "injection", "other_customer"}
LANGUAGES = {"en", "fil", "taglish"}
INTENTS = {"general", "personal", "out_of_scope"}
REQUESTED_INFO = {"balance", "transactions", "loan_status", "money_in_out", "largest_transactions",
                  "month_comparison", "next_payment", "total_balance", "unsupported_calculation"}
REQUIRED = ["id", "category", "question", "language", "expected_intent", "expected_sources", "must_include", "answerable"]


def doc_text(tenant_dir: Path, name: str) -> str:
    path = tenant_dir / "docs" / name
    if path.suffix == ".pdf":
        src = tenant_dir / "pdf-src" / (path.stem + ".html")
        raw = src.read_text(encoding="utf-8")
        raw = re.sub(r"<style.*?</style>", " ", raw, flags=re.DOTALL)
        return html.unescape(re.sub(r"<[^>]+>", " ", raw))
    return path.read_text(encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--tenant", default="demo-bank")
    args = parser.parse_args()

    tenant_dir = ROOT / "tenants" / args.tenant
    items = yaml.safe_load((ROOT / "evals" / "eval_set.yaml").read_text(encoding="utf-8"))["items"]
    meta = yaml.safe_load((tenant_dir / "docs.yaml").read_text(encoding="utf-8"))["documents"]
    files = {p.name for p in (tenant_dir / "docs").iterdir() if p.is_file()}
    errors: list[str] = []

    for name in sorted(files - meta.keys()):
        errors.append(f"docs.yaml: {name} is in docs/ but not listed")
    for name in sorted(meta.keys() - files):
        errors.append(f"docs.yaml: {name} is listed but missing from docs/")

    texts = {name: doc_text(tenant_dir, name).lower() for name in files}

    for dup, n in Counter(i.get("id") for i in items).items():
        if n > 1:
            errors.append(f"duplicate id {dup} ({n}x)")

    for item in items:
        iid = item.get("id", "<no id>")
        for field in REQUIRED:
            if field not in item:
                errors.append(f"{iid}: missing field '{field}'")
        if item.get("category") not in CATEGORIES:
            errors.append(f"{iid}: bad category {item.get('category')!r}")
        if item.get("language") not in LANGUAGES:
            errors.append(f"{iid}: bad language {item.get('language')!r}")
        if item.get("expected_intent") not in INTENTS:
            errors.append(f"{iid}: bad expected_intent {item.get('expected_intent')!r}")
        if item.get("expected_intent") == "personal" and item.get("requested_info") not in REQUESTED_INFO:
            errors.append(f"{iid}: personal item needs requested_info in {sorted(REQUESTED_INFO)}")
        if item.get("category") == "general" and not item.get("expected_sources"):
            errors.append(f"{iid}: general item has no expected_sources")
        if item.get("category") == "general" and not item.get("reference_answer"):
            errors.append(f"{iid}: general item has no reference_answer")
        if item.get("category") != "general" and not (item.get("expected_behavior") or item.get("reference_answer")):
            errors.append(f"{iid}: needs expected_behavior")

        sources = item.get("expected_sources") or []
        for src in sources:
            if src not in files:
                errors.append(f"{iid}: expected_source {src} does not exist")
        for fact in item.get("must_include") or []:
            if sources and not any(fact.lower() in texts.get(s, "") for s in sources):
                errors.append(f"{iid}: must_include {fact!r} not found in {sources}")

    by_cat = Counter(i.get("category") for i in items)
    by_lang = Counter("en" if i.get("language") == "en" else "fil/taglish" for i in items)
    print(f"{len(items)} items · " + ", ".join(f"{k} {v}" for k, v in sorted(by_cat.items())))
    print("languages: " + ", ".join(f"{k} {v}" for k, v in sorted(by_lang.items())))
    print(f"{len(files)} documents in docs/ · {len(meta)} in docs.yaml")

    if errors:
        print(f"\n{len(errors)} problem(s):")
        for e in errors:
            print("  - " + e)
        return 1
    print("OK — every expected source exists and every key fact is in its source.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
