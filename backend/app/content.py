"""Public website content: the tenant's knowledge documents, served as structured blocks.

The website renders the same files the assistant answers from (tenants/<id>/docs/*, listed in
docs.yaml), so pages and answers can't disagree. Markdown docs are parsed directly; PDF docs
are parsed from their HTML sources (tenants/<id>/pdf-src/<name>.html) and the PDF is offered
for download.

Output is a small, safe block format (no raw HTML reaches the browser):
    {"type": "heading", "level": 2|3, "text": str, "id": str}
    {"type": "paragraph", "text": str}
    {"type": "list", "ordered": bool, "items": [{"text": str, "children": [str, ...]}]}
    {"type": "table", "header": [str], "rows": [[str]]}
    {"type": "note", "text": str}
Inline text keeps **bold** and *italic* markers for the frontend to render.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

import yaml

# Shown separately on every page, so dropped from the body.
_SAMPLE_NOTE = re.compile(r"sample content", re.I)
_EFFECTIVE = re.compile(r"^(?:petsa ng pagkakabisa\s*\(effective date\)|effective date)\s*:", re.I)


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


@dataclass(frozen=True)
class DocInfo:
    slug: str
    file: str
    title: str
    doc_type: str | None
    product: str | None
    language: str
    effective_date: date | None
    is_pdf: bool
    # Optional {label, value} from docs.yaml; the value is quoted word for word from the document.
    key_figure: dict | None = None
    # Optional further {label, value} facts for the product page's Key facts strip, also quoted word for word.
    key_facts: tuple = ()
    # Optional: the account-service loan type (loans.type) this product document explains.
    loan_type: str | None = None

    def public(self) -> dict:
        return {"key_figure": self.key_figure, "key_facts": list(self.key_facts), "loan_type": self.loan_type, "slug": self.slug, "file": self.file, "title": self.title, "doc_type": self.doc_type,
                "product": self.product, "language": self.language, "is_pdf": self.is_pdf,
                "effective_date": self.effective_date.isoformat() if self.effective_date else None}


# ---------------------------------------------------------------- Markdown → blocks

def _heading(level: int, text: str) -> dict:
    return {"type": "heading", "level": level, "text": text, "id": slugify(text)}


def markdown_blocks(md: str) -> list[dict]:
    blocks: list[dict] = []
    para: list[str] = []
    lines = md.splitlines()

    def flush_para():
        if para:
            blocks.append({"type": "paragraph", "text": " ".join(s.strip() for s in para)})
            para.clear()

    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            flush_para(); i += 1; continue
        if m := re.match(r"^(#{1,6})\s+(.*)$", stripped):
            flush_para()
            level = len(m.group(1))
            if level > 1:                                   # the H1 is the page title
                blocks.append(_heading(min(level, 3), m.group(2).strip()))
            i += 1; continue
        if _EFFECTIVE.match(stripped):
            flush_para(); i += 1; continue
        if stripped.startswith(">"):
            flush_para()
            quote = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote.append(lines[i].strip().lstrip(">").strip()); i += 1
            text = " ".join(quote)
            if not _SAMPLE_NOTE.search(text):
                blocks.append({"type": "note", "text": text})
            continue
        if stripped.startswith("|"):
            flush_para()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{2,}:?", c) for c in cells):   # skip the |---| row
                    rows.append(cells)
                i += 1
            if rows:
                blocks.append({"type": "table", "header": rows[0], "rows": rows[1:]})
            continue
        if m := re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", line):
            flush_para()
            ordered = m.group(2)[0].isdigit()
            items: list[dict] = []
            while i < len(lines):
                m = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", lines[i])
                if not m:
                    break
                if len(m.group(1)) >= 2 and items:          # indented → sub-item of the previous one
                    items[-1]["children"].append(m.group(3).strip())
                elif m.group(2)[0].isdigit() != ordered:
                    break
                else:
                    items.append({"text": m.group(3).strip(), "children": []})
                i += 1
            blocks.append({"type": "list", "ordered": ordered, "items": items})
            continue
        para.append(line); i += 1
    flush_para()
    return blocks


# ---------------------------------------------------------------- PDF source HTML → blocks

class _HtmlBlocks(HTMLParser):
    """Our own PDF sources use h1/h2/h3, p, ul/ol/li, table/tr/th/td, b/strong, i/em."""

    SKIP = {"head", "style", "script", "title", "header"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks: list[dict] = []
        self.skip_depth = 0
        self.text: list[str] | None = None      # current inline buffer
        self.kind: str | None = None             # heading | paragraph | li | cell
        self.level = 2
        self.p_class = ""
        self.list_stack: list[dict] = []
        self.table: dict | None = None
        self.row: list[str] | None = None
        self.row_is_header = False

    # inline buffer helpers
    def _start(self, kind: str):
        self.kind, self.text = kind, []

    def _take(self) -> str:
        text = re.sub(r"\s+", " ", "".join(self.text or [])).strip()
        text = re.sub(r"\*\*\s*\*\*", "", text)
        self.text, self.kind = None, None
        return text

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip_depth += 1; return
        if self.skip_depth:
            return
        a = dict(attrs)
        if tag in ("h1", "h2", "h3", "h4"):
            self.level = int(tag[1]); self._start("heading")
        elif tag == "p":
            self.p_class = a.get("class") or ""; self._start("paragraph")
        elif tag in ("ul", "ol"):
            if self.kind == "li" and self.list_stack:        # nested list: save the parent item first
                self.list_stack[-1]["items"].append({"text": self._take(), "children": []})
            self.list_stack.append({"type": "list", "ordered": tag == "ol", "items": []})
        elif tag == "li":
            self._start("li")
        elif tag == "table":
            self.table = {"type": "table", "header": [], "rows": []}
        elif tag == "tr":
            self.row, self.row_is_header = [], False
        elif tag in ("th", "td"):
            self.row_is_header = self.row_is_header or tag == "th"; self._start("cell")
        elif tag in ("b", "strong") and self.text is not None:
            self.text.append("**")
        elif tag in ("i", "em") and self.text is not None:
            self.text.append("*")
        elif tag == "br" and self.text is not None:
            self.text.append(" ")

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip_depth = max(0, self.skip_depth - 1); return
        if self.skip_depth:
            return
        if tag in ("b", "strong") and self.text is not None:
            self.text.append("**")
        elif tag in ("i", "em") and self.text is not None:
            self.text.append("*")
        elif tag in ("h1", "h2", "h3", "h4") and self.kind == "heading":
            text = self._take()
            if self.level > 1 and text:
                self.blocks.append(_heading(min(self.level, 3), text))
        elif tag == "p" and self.kind == "paragraph":
            text = self._take()
            if text and "meta" not in self.p_class and not _SAMPLE_NOTE.search(text) and not _EFFECTIVE.match(text):
                self.blocks.append({"type": "note" if "note" in self.p_class else "paragraph", "text": text})
        elif tag == "li" and self.kind == "li" and self.list_stack:
            self.list_stack[-1]["items"].append({"text": self._take(), "children": []})
        elif tag in ("ul", "ol") and self.list_stack:
            done = self.list_stack.pop()
            if self.list_stack and self.list_stack[-1]["items"]:   # nested list → children
                self.list_stack[-1]["items"][-1]["children"].extend(it["text"] for it in done["items"])
            else:
                self.blocks.append(done)
        elif tag in ("th", "td") and self.kind == "cell" and self.row is not None:
            self.row.append(self._take())
        elif tag == "tr" and self.table is not None and self.row is not None:
            if self.row_is_header and not self.table["header"]:
                self.table["header"] = self.row
            else:
                self.table["rows"].append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            if not self.table["header"] and self.table["rows"]:
                self.table["header"] = self.table["rows"].pop(0)
            self.blocks.append(self.table)
            self.table = None

    def handle_data(self, data):
        if not self.skip_depth and self.text is not None:
            self.text.append(data)


def html_blocks(html: str) -> list[dict]:
    parser = _HtmlBlocks()
    parser.feed(html)
    parser.close()
    return parser.blocks


# ---------------------------------------------------------------- catalog

class ContentCatalog:
    """The tenant's public documents. Only files listed in docs.yaml exist here."""

    def __init__(self, tenants_dir: str, tenant_id: str):
        self.base = (Path(tenants_dir) / tenant_id).resolve()
        meta = yaml.safe_load((self.base / "docs.yaml").read_text(encoding="utf-8"))["documents"]
        self.docs: dict[str, DocInfo] = {}
        for file, m in meta.items():
            path = self.base / "docs" / file
            if not path.is_file():
                continue
            eff = m.get("effective_date")
            self.docs[Path(file).stem] = DocInfo(
                slug=Path(file).stem, file=file, title=m.get("title") or Path(file).stem,
                doc_type=m.get("doc_type"), product=m.get("product"), language=m.get("language", "en"),
                effective_date=eff if isinstance(eff, date) else (date.fromisoformat(eff) if eff else None),
                is_pdf=path.suffix.lower() == ".pdf",
                key_figure={"label": str(m["key_figure"]["label"]), "value": str(m["key_figure"]["value"])}
                if m.get("key_figure") else None,
                key_facts=tuple({"label": str(f["label"]), "value": str(f["value"])} for f in m.get("key_facts") or ()),
                loan_type=m.get("loan_type"))

    def list(self) -> list[dict]:
        return [d.public() | {"headings": [b["text"] for b in self.blocks(d.slug) if b["type"] == "heading"]}
                for d in sorted(self.docs.values(), key=lambda d: d.title.lower())]

    def get(self, slug: str) -> DocInfo | None:
        return self.docs.get(slug)

    def blocks(self, slug: str) -> list[dict]:
        doc = self.docs[slug]
        if doc.is_pdf:
            source = self.base / "pdf-src" / f"{slug}.html"
            return html_blocks(source.read_text(encoding="utf-8")) if source.is_file() else []
        return markdown_blocks((self.base / "docs" / doc.file).read_text(encoding="utf-8"))

    def pdf_path(self, slug: str) -> Path | None:
        doc = self.docs.get(slug)
        return (self.base / "docs" / doc.file) if doc and doc.is_pdf else None

    def page(self, slug: str) -> dict | None:
        doc = self.docs.get(slug)
        if doc is None:
            return None
        blocks = self.blocks(slug)
        toc = [{"id": b["id"], "text": b["text"]} for b in blocks if b["type"] == "heading" and b["level"] == 2]
        related = [d.public() for d in self.docs.values()
                   if d.slug != slug and doc.product and d.product == doc.product][:4]
        return {"doc": doc.public(), "blocks": blocks, "toc": toc, "related": related}
