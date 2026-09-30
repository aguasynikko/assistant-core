"""Reads tenants/<tenant_id>/docs/* with metadata from tenants/<tenant_id>/docs.yaml."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Iterable

import yaml

from ingest.sources import SourceDocument

SUPPORTED = {".md", ".markdown", ".txt", ".pdf"}


class FilesSource:
    def __init__(self, tenant_dir: Path):
        self.tenant_dir = tenant_dir
        self.docs_dir = tenant_dir / "docs"
        meta_file = tenant_dir / "docs.yaml"
        self.meta: dict = yaml.safe_load(meta_file.read_text(encoding="utf-8"))["documents"] if meta_file.exists() else {}

    def documents(self) -> Iterable[SourceDocument]:
        for path in sorted(self.docs_dir.iterdir()):
            if not path.is_file() or path.suffix.lower() not in SUPPORTED:
                continue
            meta = self.meta.get(path.name)
            if meta is None:
                raise ValueError(f"{path.name} is not listed in {self.tenant_dir.name}/docs.yaml")
            effective = meta.get("effective_date")
            if isinstance(effective, str):
                effective = date.fromisoformat(effective)
            yield SourceDocument(
                source_uri=f"docs/{path.name}",
                title=meta["title"],
                path=path,
                doc_type=meta.get("doc_type"),
                product=meta.get("product"),
                language=meta.get("language", "en"),
                effective_date=effective,
                # chunk_min_tokens: per-document override (0 = one chunk per section, for FAQ-style docs)
                metadata={"filename": path.name,
                          **({"chunk_min_tokens": int(meta["chunk_min_tokens"])} if "chunk_min_tokens" in meta else {})},
            )
