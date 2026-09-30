"""Pluggable document sources. FilesSource only; a WebsiteSource (e.g. Crawl4AI) could be added after the demo."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Iterable, Protocol


@dataclass
class SourceDocument:
    source_uri: str                 # stable identity of the document within the tenant
    title: str
    path: Path                      # local file to parse (a source may download to a temp file)
    doc_type: str | None = None
    product: str | None = None
    language: str = "en"
    effective_date: date | None = None
    metadata: dict = field(default_factory=dict)


class Source(Protocol):
    def documents(self) -> Iterable[SourceDocument]:
        """Yields every document currently published by this source."""
        ...
