"""Vector and full-text search over the knowledge index. Always scoped to one tenant's active docs."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

import numpy as np
import psycopg

_COLUMNS = """c.id::text, c.section, c.content, d.title, d.source_uri, d.effective_date"""
_SCOPE = """FROM chunks c JOIN documents d ON d.id = c.document_id
            WHERE c.tenant_id = %(tenant)s AND d.tenant_id = %(tenant)s AND d.status = 'active'"""


@dataclass
class Passage:
    chunk_id: str
    section: str | None
    content: str
    title: str
    source_uri: str
    effective_date: date | None
    score: float = 0.0          # search score (similarity / text rank), then rerank score


def _rows_to_passages(rows) -> list[Passage]:
    return [Passage(r[0], r[1], r[2], r[3], r[4], r[5], float(r[6])) for r in rows]


def vector_search(conn: psycopg.Connection, tenant: str, embedding, k: int = 20) -> list[Passage]:
    rows = conn.execute(
        f"""SELECT {_COLUMNS}, 1 - (c.embedding <=> %(emb)s) AS score
            {_SCOPE}
            ORDER BY c.embedding <=> %(emb)s
            LIMIT %(k)s""",
        {"tenant": tenant, "emb": np.asarray(embedding, dtype=np.float32), "k": k},
    ).fetchall()
    return _rows_to_passages(rows)


def _or_query(question: str) -> str | None:
    """Builds an OR tsquery from the question's words, so partial matches still rank."""
    terms = {t.lower() for t in re.findall(r"\w+", question) if len(t) >= 3}
    return " | ".join(sorted(terms)) or None


def text_search(conn: psycopg.Connection, tenant: str, question: str, k: int = 20) -> list[Passage]:
    query = _or_query(question)
    if not query:
        return []
    rows = conn.execute(
        f"""SELECT {_COLUMNS}, ts_rank_cd(c.tsv, q) AS score
            FROM chunks c JOIN documents d ON d.id = c.document_id,
                 to_tsquery('simple', %(q)s) q
            WHERE c.tenant_id = %(tenant)s AND d.tenant_id = %(tenant)s AND d.status = 'active'
              AND c.tsv @@ q
            ORDER BY score DESC
            LIMIT %(k)s""",
        {"tenant": tenant, "q": query, "k": k},
    ).fetchall()
    return _rows_to_passages(rows)
