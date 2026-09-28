"""Search must only ever return active chunks of the requested tenant.

Runs against a real Postgres with the schema applied (TEST_DATABASE_URL, default: local
docker compose Postgres). Uses a throwaway schema-local transaction that is rolled back.
"""

import os

import numpy as np
import psycopg
import pytest
from pgvector.psycopg import register_vector

from app.retrieval.search import text_search, vector_search

URL = os.getenv("TEST_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/assistant")


@pytest.fixture
def conn():
    try:
        c = psycopg.connect(URL, connect_timeout=3)
    except psycopg.OperationalError:
        pytest.skip("Postgres not reachable (start it with: docker compose up -d postgres)")
    register_vector(c)
    c.autocommit = False
    yield c
    c.rollback()
    c.close()


def add_doc(conn, tenant, status, text, vec):
    doc_id = conn.execute(
        "INSERT INTO documents (tenant_id, source_uri, title, content_hash, status) "
        "VALUES (%s, %s, %s, 'h', %s) RETURNING id",
        (tenant, f"docs/{tenant}-{status}.md", f"{tenant} {status}", status),
    ).fetchone()[0]
    return conn.execute(
        "INSERT INTO chunks (document_id, tenant_id, chunk_index, section, content, embedding) "
        "VALUES (%s, %s, 0, 'S', %s, %s) RETURNING id",
        (doc_id, tenant, text, np.asarray(vec, dtype=np.float32)),
    ).fetchone()[0]


def unit(i):
    v = np.zeros(1024, dtype=np.float32)
    v[i] = 1.0
    return v


def test_vector_search_is_scoped_to_tenant_and_active_docs(conn):
    mine = add_doc(conn, "tenant-a-test", "active", "maintaining balance savings", unit(0))
    add_doc(conn, "tenant-a-test", "superseded", "maintaining balance savings old", unit(0))
    add_doc(conn, "tenant-b-test", "active", "maintaining balance savings", unit(0))

    results = vector_search(conn, "tenant-a-test", unit(0), k=10)
    assert [r.chunk_id for r in results] == [str(mine)]


def test_text_search_is_scoped_to_tenant_and_active_docs(conn):
    mine = add_doc(conn, "tenant-a-test", "active", "dormancy fee explained", unit(1))
    add_doc(conn, "tenant-a-test", "superseded", "dormancy fee old version", unit(1))
    add_doc(conn, "tenant-b-test", "active", "dormancy fee explained", unit(1))

    results = text_search(conn, "tenant-a-test", "What is the dormancy fee?", k=10)
    assert [r.chunk_id for r in results] == [str(mine)]


def test_text_search_with_no_usable_terms_returns_nothing(conn):
    add_doc(conn, "tenant-a-test", "active", "anything", unit(2))
    assert text_search(conn, "tenant-a-test", "?? !!", k=10) == []
