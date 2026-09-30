"""Ingest a tenant's documents into the knowledge index.

    python -m ingest.cli --tenant demo-bank                # local DB (DATABASE_URL)
    python -m ingest.cli --tenant demo-bank --target neon  # NEON_DATABASE_URL
    python -m ingest.cli --tenant demo-bank --dry-run      # parse + chunk only, print stats
"""

from __future__ import annotations

import argparse
import hashlib
import json
import multiprocessing
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import yaml

from ingest.chunk import chunk_markdown, estimate_tokens
from ingest.parse import clean_markdown, to_markdown
from ingest.sources import SourceDocument
from ingest.sources.files import FilesSource


# Bump when parsing, cleaning or chunking logic changes, so every document is re-processed.
PIPELINE_VERSION = "2"


def content_hash(doc: SourceDocument, min_tokens: int, max_tokens: int, embedder: dict | None = None) -> str:
    """Changes when the file, its metadata, the pipeline, chunk settings or the embedding model change."""
    h = hashlib.sha256(doc.path.read_bytes())
    meta = {k: str(v) for k, v in vars(doc).items() if k != "path"}
    h.update(json.dumps({"meta": meta, "pipeline": PIPELINE_VERSION, "chunking": [min_tokens, max_tokens],
                         "embedder": embedder}, sort_keys=True).encode())
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tenant", required=True)
    parser.add_argument("--tenants-dir", default=os.getenv("TENANTS_DIR", "tenants"))
    parser.add_argument("--target", choices=["local", "neon"], default="local")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--min-tokens", type=int, default=int(os.getenv("CHUNK_MIN_TOKENS", "300")))
    parser.add_argument("--max-tokens", type=int, default=int(os.getenv("CHUNK_MAX_TOKENS", "800")))
    args = parser.parse_args()

    tenant_dir = Path(args.tenants_dir) / args.tenant
    config = yaml.safe_load((tenant_dir / "config.yaml").read_text(encoding="utf-8"))
    disclaimer = config.get("disclaimer")
    drop_headings = {config.get("name", ""), config.get("short_name", "")} - {""}
    docs = list(FilesSource(tenant_dir).documents())
    print(f"{len(docs)} documents in {tenant_dir}")

    if args.dry_run:
        for doc in docs:
            chunks = chunk_markdown(clean_markdown(to_markdown(doc.path), disclaimer, drop_headings), doc.title,
                                    doc.metadata.get("chunk_min_tokens", args.min_tokens), args.max_tokens)
            sizes = [estimate_tokens(c.content) for c in chunks]
            print(f"  {doc.source_uri:<44} {len(chunks):>2} chunks  tokens {min(sizes)}–{max(sizes)}")
            for c in chunks:
                print(f"      [{c.index}] {c.section}")
        return 0

    import httpx

    from ingest import store
    from ingest.embed import embed_texts

    url_var = "NEON_DATABASE_URL" if args.target == "neon" else "DATABASE_URL"
    database_url = os.getenv(url_var)
    if not database_url:
        print(f"{url_var} is not set", file=sys.stderr)
        return 2
    ml_url = os.getenv("ML_SERVICE_URL", "http://ml-service:8001")
    health = httpx.get(f"{ml_url}/health", timeout=30).json()
    embedder = {"model": health.get("embed_model"), "quantize": health.get("quantize")}
    print(f"embedder: {embedder}")

    with store.connect(database_url) as conn:
        active = store.active_documents(conn, args.tenant)
        seen, stats = set(), {"unchanged": 0, "new": 0, "updated": 0, "chunks": 0}
        todo: list[tuple[SourceDocument, str]] = []
        for doc in docs:
            seen.add(doc.source_uri)
            digest = content_hash(doc, args.min_tokens, args.max_tokens, embedder)
            if (previous := active.get(doc.source_uri)) and previous.content_hash == digest:
                stats["unchanged"] += 1
                print(f"  skip     {doc.source_uri}")
            else:
                todo.append((doc, digest))

        # Phase 1: parse everything first, in a child process that exits afterwards, so Docling's
        # models are out of memory before the embedding model is needed (both don't fit on small machines).
        start = time.perf_counter()
        with ProcessPoolExecutor(max_workers=1, mp_context=multiprocessing.get_context("spawn")) as pool:
            markdown = list(pool.map(to_markdown, [doc.path for doc, _ in todo]))
        if todo:
            print(f"  parsed {len(todo)} documents in {time.perf_counter() - start:.1f}s")

        # Phase 2: chunk, embed, store.
        for (doc, digest), raw in zip(todo, markdown):
            previous = active.get(doc.source_uri)
            start = time.perf_counter()
            md = clean_markdown(raw, disclaimer, drop_headings)
            chunks = chunk_markdown(md, doc.title, doc.metadata.get("chunk_min_tokens", args.min_tokens), args.max_tokens)
            vectors = embed_texts(ml_url, [c.content for c in chunks])
            store.replace_document(conn, args.tenant, doc, digest, chunks, vectors, previous)
            stats["updated" if previous else "new"] += 1
            stats["chunks"] += len(chunks)
            print(f"  {'update' if previous else 'new':<8} {doc.source_uri}  {len(chunks)} chunks  "
                  f"{time.perf_counter() - start:.1f}s")

        removed = [d.id for uri, d in active.items() if uri not in seen]
        store.supersede(conn, removed)
        print(f"done: {stats['new']} new, {stats['updated']} updated, {stats['unchanged']} unchanged, "
              f"{len(removed)} removed, {stats['chunks']} chunks written")
    return 0


if __name__ == "__main__":
    sys.exit(main())
