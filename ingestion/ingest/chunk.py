"""Heading-based chunking of Markdown.

Sections are split at level-2 and level-3 headings. Small neighbouring sections are merged
until a chunk reaches `min_tokens` (never exceeding `max_tokens`); oversized sections are
split at paragraph boundaries. Every chunk starts with the document title so it is
self-describing for both vector and full-text search.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass

HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")


@dataclass
class Chunk:
    index: int
    section: str
    content: str


@dataclass
class _Section:
    label: str
    text: str


def estimate_tokens(text: str) -> int:
    """Approximate token count (~4 characters per token), good enough for sizing chunks."""
    return math.ceil(len(text) / 4)


def _split_sections(md: str, title: str) -> list[_Section]:
    sections: list[_Section] = []
    parent: str | None = None
    label, lines = title, []

    def flush() -> None:
        text = "\n".join(lines).strip()
        if text:
            sections.append(_Section(label, text))

    for line in md.splitlines():
        m = HEADING.match(line)
        if m:
            level, text = len(m.group(1)), m.group(2).strip()
            if text.lower() == title.lower() or level == 1:
                continue  # the document title (Docling may emit it as '##')
            if level <= 3:
                flush()
                lines = [line]
                if level == 2:
                    parent, label = text, text
                else:
                    label = f"{parent} > {text}" if parent else text
                continue
        lines.append(line)
    flush()
    return sections


def _split_oversized(section: _Section, budget: int) -> list[_Section]:
    parts, current = [], ""
    for para in re.split(r"\n\s*\n", section.text):
        candidate = f"{current}\n\n{para}" if current else para
        if current and estimate_tokens(candidate) > budget:
            parts.append(_Section(section.label, current))
            current = para
        else:
            current = candidate
    if current:
        parts.append(_Section(section.label, current))
    return parts


def chunk_markdown(md: str, title: str, min_tokens: int = 300, max_tokens: int = 800) -> list[Chunk]:
    header = f"# {title}\n\n"
    budget = max_tokens - estimate_tokens(header)

    pieces: list[_Section] = []
    for sec in _split_sections(md, title):
        pieces.extend(_split_oversized(sec, budget) if estimate_tokens(sec.text) > budget else [sec])

    merged: list[tuple[list[str], str]] = []   # (labels, text)
    for piece in pieces:
        if merged:
            labels, text = merged[-1]
            combined = f"{text}\n\n{piece.text}"
            if estimate_tokens(header + text) < min_tokens and estimate_tokens(combined) <= budget:
                merged[-1] = (labels + ([] if piece.label in labels else [piece.label]), combined)
                continue
        merged.append(([piece.label], piece.text))

    return [Chunk(index=i, section=_compact_label(labels, title), content=header + text)
            for i, (labels, text) in enumerate(merged)]


def _compact_label(labels: list[str], title: str, keep: int = 3) -> str:
    """Short, readable section label for citations: 'Fees; Interest; How to open …'."""
    if len(labels) > 1:
        labels = [l for l in labels if l != title] or labels
    parents = {l for l in labels if " > " not in l}
    labels = [l for l in labels if l.split(" > ")[0] not in parents or " > " not in l]
    return "; ".join(labels[:keep]) + (" …" if len(labels) > keep else "")
