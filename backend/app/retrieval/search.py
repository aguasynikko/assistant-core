"""Vector and full-text search over the knowledge index. Always scoped to one tenant's active docs."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

import numpy as np
import psycopg

_COLUMNS = """c.id::text, c.section, c.content, d.title, d.source_uri, d.effective_date, d.doc_type"""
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
    doc_type: str | None = None  # product | policy | faq | ... (the website links products to /products)


def _rows_to_passages(rows) -> list[Passage]:
    return [Passage(r[0], r[1], r[2], r[3], r[4], r[5], float(r[7]), r[6]) for r in rows]


def vector_search(conn: psycopg.Connection, tenant: str, embedding, k: int = 20) -> list[Passage]:
    rows = conn.execute(
        f"""SELECT {_COLUMNS}, 1 - (c.embedding <=> %(emb)s) AS score
            {_SCOPE}
            ORDER BY c.embedding <=> %(emb)s
            LIMIT %(k)s""",
        {"tenant": tenant, "emb": np.asarray(embedding, dtype=np.float32), "k": k},
    ).fetchall()
    return _rows_to_passages(rows)


# Words that carry no topic in questions (English + Filipino). Without this, an OR query matches
# every chunk containing "the" or "ang" and full-text ranking becomes noise.
STOPWORDS = {
    "the", "and", "for", "are", "is", "was", "what", "which", "who", "whom", "how", "when", "where", "why",
    "can", "could", "would", "should", "will", "does", "did", "have", "has", "had", "with", "from", "this",
    "that", "these", "those", "there", "their", "they", "you", "your", "yours", "our", "not", "but", "about",
    "into", "any", "all", "much", "many", "some", "also", "then", "than", "just", "only", "get", "got",
    "please", "need", "want", "know", "tell", "may", "been", "being", "its", "his", "her", "him", "she",
    "ano", "anong", "ang", "mga", "para", "sa", "ng", "nang", "kung", "yung", "iyong", "ako", "ikaw", "kayo",
    "niyo", "ninyo", "natin", "namin", "tayo", "kami", "siya", "sila", "akin", "lang", "din", "rin", "naman",
    "kasi", "dahil", "ito", "iyan", "yan", "dito", "diyan", "doon", "nga", "kahit", "po", "opo", "pwede",
    "puwede", "paano", "pano", "magkano", "saan", "kailan", "bakit", "gaano", "ilan", "sino", "hindi",
    "wala", "meron", "mayroon", "may", "kapag", "pag", "bang", "naba", "nung", "noong", "yun", "iyon",
}


def keyword_query(question: str) -> str | None:
    """OR tsquery of the question's topic words, so chunks matching any of them can rank."""
    terms = {t.lower() for t in re.findall(r"\w+", question)}
    terms = {t for t in terms if len(t) >= 3 and t not in STOPWORDS}
    return " | ".join(sorted(terms)) or None


def text_search(conn: psycopg.Connection, tenant: str, question: str, k: int = 20) -> list[Passage]:
    query = keyword_query(question)
    if not query:
        return []
    rows = conn.execute(
        f"""SELECT {_COLUMNS}, ts_rank(c.tsv, q) AS score
            FROM chunks c JOIN documents d ON d.id = c.document_id,
                 to_tsquery('simple', %(q)s) q
            WHERE c.tenant_id = %(tenant)s AND d.tenant_id = %(tenant)s AND d.status = 'active'
              AND c.tsv @@ q
            ORDER BY score DESC
            LIMIT %(k)s""",
        {"tenant": tenant, "q": query, "k": k},
    ).fetchall()
    return _rows_to_passages(rows)
