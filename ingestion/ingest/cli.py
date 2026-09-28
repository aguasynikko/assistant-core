"""Ingest a tenant's documents into the knowledge index.

    python -m ingest.cli --tenant demo-bank                # local DB (DATABASE_URL)
    python -m ingest.cli --tenant demo-bank --target neon  # NEON_DATABASE_URL
    python -m ingest.cli --tenant demo-bank --dry-run      # parse + chunk only, print stats
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import yaml

from ingest.chunk import chunk_markdown, estimate_tokens
from ingest.parse import clean_markdown, to_markdown
from ingest.sources import SourceDocument
from ingest.sources.files import FilesSource


def content_hash(doc: SourceDocument, min_tokens: int, max_tokens: int) -> str:
    """Changes when the file, its metadata or the chunking settings change."""
    h = hashlib.sha256(doc.path.read_bytes())
    meta = {k: str(v) for k, v in vars(doc).items() if k != "path"}
    h.update(json.dumps({"meta": meta, "chunking": [min_tokens, max_tokens]}, sort_keys=True).encode())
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
    docs = list(FilesSource(tenant_dir).documents())
    print(f"{len(docs)} documents in {tenant_dir}")

    if args.dry_run:
        for doc in docs:
            chunks = chunk_markdown(clean_markdown(to_markdown(doc.path), disclaimer), doc.title,
                                    args.min_tokens, args.max_tokens)
            sizes = [estimate_tokens(c.content) for c in chunks]
            print(f"  {doc.source_uri:<44} {len(chunks):>2} chunks  tokens {min(sizes)}–{max(sizes)}")
            for c in chunks:
                print(f"      [{c.index}] {c.section}")
        return 0

    from ingest.embed import embed_texts
    from ingest import store

    url_var = "NEON_DATABASE_URL" if args.target == "neon" else "DATABASE_URL"
    database_url = os.getenv(url_var)
    if not database_url:
        print(f"{url_var} is not set", file=sys.stderr)
        return 2
    ml_url = os.getenv("ML_SERVICE_URL", "http://ml-service:8001")

    with store.connect(database_url) as conn:
        active = store.active_documents(conn, args.tenant)
        seen, stats = set(), {"unchanged": 0, "new": 0, "updated": 0, "chunks": 0}
        for doc in docs:
            seen.add(doc.source_uri)
            digest = content_hash(doc, args.min_tokens, args.max_tokens)
            previous = active.get(doc.source_uri)
            if previous and previous.content_hash == digest:
                stats["unchanged"] += 1
                print(f"  skip     {doc.source_uri}")
                continue
            start = time.perf_counter()
            md = clean_markdown(to_markdown(doc.path), disclaimer)
            chunks = chunk_markdown(md, doc.title, args.min_tokens, args.max_tokens)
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
