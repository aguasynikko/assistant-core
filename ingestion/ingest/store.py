"""Writes documents and chunks to Postgres (pgvector).

A changed document is written as a new row with its chunks, and the old version is marked
'superseded' in the same transaction — readers never see a document with missing chunks.
"""

from __future__ import annotations

import json
from dataclasses import dataclass

import numpy as np
import psycopg
from pgvector.psycopg import register_vector

from ingest.chunk import Chunk
from ingest.sources import SourceDocument


@dataclass
class ActiveDoc:
    id: str
    content_hash: str


def connect(database_url: str) -> psycopg.Connection:
    # autocommit: each `with conn.transaction()` below is a real, independently committed transaction
    # (without it they'd be savepoints inside one run-long transaction, and a crash would undo the whole run).
    conn = psycopg.connect(database_url, autocommit=True)
    register_vector(conn)
    return conn


def active_documents(conn: psycopg.Connection, tenant_id: str) -> dict[str, ActiveDoc]:
    rows = conn.execute(
        "SELECT source_uri, id, content_hash FROM documents WHERE tenant_id = %s AND status = 'active'",
        (tenant_id,),
    ).fetchall()
    return {uri: ActiveDoc(str(doc_id), h) for uri, doc_id, h in rows}


def replace_document(
    conn: psycopg.Connection,
    tenant_id: str,
    doc: SourceDocument,
    content_hash: str,
    chunks: list[Chunk],
    embeddings: list[list[float]],
    previous: ActiveDoc | None,
) -> str:
    with conn.transaction():
        doc_id = conn.execute(
            """INSERT INTO documents (tenant_id, source_uri, title, doc_type, product, language,
                                      effective_date, content_hash, status)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'active') RETURNING id""",
            (tenant_id, doc.source_uri, doc.title, doc.doc_type, doc.product, doc.language,
             doc.effective_date, content_hash),
        ).fetchone()[0]
        with conn.cursor() as cur:
            cur.executemany(
                """INSERT INTO chunks (document_id, tenant_id, chunk_index, section, content, embedding, metadata)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                [
                    (doc_id, tenant_id, c.index, c.section, c.content, np.asarray(e, dtype=np.float32),
                     json.dumps(doc.metadata))
                    for c, e in zip(chunks, embeddings, strict=True)
                ],
            )
        if previous:
            conn.execute(
                "UPDATE documents SET status = 'superseded', updated_at = now() WHERE id = %s",
                (previous.id,),
            )
    return str(doc_id)


def supersede(conn: psycopg.Connection, doc_ids: list[str]) -> None:
    if doc_ids:
        with conn.transaction():
            conn.execute(
                "UPDATE documents SET status = 'superseded', updated_at = now() WHERE id = ANY(%s::uuid[])",
                (doc_ids,),
            )
