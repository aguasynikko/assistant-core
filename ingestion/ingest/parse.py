"""Turns source files into clean Markdown. PDFs go through Docling; Markdown is used as-is."""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path


def clean_markdown(md: str, disclaimer: str | None = None, drop_headings: set[str] | None = None) -> str:
    """Removes boilerplate that would only add noise to every chunk: the tenant disclaimer, image
    markers, and headings in `drop_headings` (e.g. the bank name that Docling reads from PDF page headers)."""
    drop = {h.strip().lower() for h in (drop_headings or set())}
    lines = []
    for line in md.splitlines():
        stripped = line.strip().lstrip(">").strip()
        if disclaimer and stripped == disclaimer.strip():
            continue
        if stripped.startswith("#") and stripped.lstrip("#").strip().lower() in drop:
            continue
        if stripped == "<!-- image -->":
            continue
        lines.append(line.rstrip())
    text = "\n".join(lines)
    return re.sub(r"\n{3,}", "\n\n", text).strip() + "\n"


@lru_cache(maxsize=1)
def _pdf_converter():
    # Imported lazily: Docling pulls in torch and layout models, which Markdown-only runs don't need.
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions
    from docling.document_converter import DocumentConverter, PdfFormatOption

    options = PdfPipelineOptions(do_ocr=False, do_table_structure=True)  # our PDFs have a text layer
    return DocumentConverter(format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)})


def to_markdown(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix in (".md", ".markdown", ".txt"):
        return path.read_text(encoding="utf-8")
    if suffix == ".pdf":
        return _pdf_converter().convert(str(path)).document.export_to_markdown()
    raise ValueError(f"Unsupported file type: {path.name}")
