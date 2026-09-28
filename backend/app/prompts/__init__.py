"""System prompts, templated with tenant values."""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

from app.retrieval.search import Passage
from app.tenants import Tenant

_DIR = Path(__file__).parent


@lru_cache
def _template(name: str) -> str:
    return (_DIR / f"{name}.txt").read_text(encoding="utf-8")


def format_date(d) -> str:
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def _format_passage(n: int, p: Passage) -> str:
    header = f"[{n}] {p.title}"
    if p.section:
        header += f" — {p.section}"
    if p.effective_date:
        header += f", effective {format_date(p.effective_date)}"
    return f"{header}\n{p.content}"


def general_answer_messages(tenant: Tenant, question: str, passages: list[Passage]) -> list[dict]:
    system = _template("answer_general").format(bank_name=tenant.name)
    context = "\n\n".join(_format_passage(i, p) for i, p in enumerate(passages, 1))
    user = f"Passages:\n\n{context}\n\n---\nCustomer question: {question}"
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def cited_numbers(answer: str, passage_count: int) -> list[int]:
    """Passage numbers the answer cites, in first-cited order, ignoring out-of-range numbers."""
    seen: list[int] = []
    for m in re.finditer(r"\[(\d+)\]", answer):
        n = int(m.group(1))
        if 1 <= n <= passage_count and n not in seen:
            seen.append(n)
    return seen
