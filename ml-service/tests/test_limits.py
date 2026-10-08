"""Issue #5: bounded input sizes. Loads app/schemas.py by path, so these tests need only
pydantic (no torch or models): python -m pytest ml-service/tests"""

import importlib.util
from pathlib import Path

import pytest
from pydantic import ValidationError

_spec = importlib.util.spec_from_file_location("ml_schemas", Path(__file__).resolve().parents[1] / "app" / "schemas.py")
schemas = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(schemas)

OK = "What are the requirements for a housing loan?"
TOO_LONG = "x" * (schemas.MAX_TEXT_CHARS + 1)


def test_normal_requests_are_accepted():
    schemas.EmbedRequest(texts=[OK, "a chunk " * 400])
    schemas.RerankRequest(query=OK, documents=["passage one", "passage two"])


def test_embed_rejects_a_text_longer_than_the_limit():
    with pytest.raises(ValidationError):
        schemas.EmbedRequest(texts=[OK, TOO_LONG])


def test_embed_rejects_too_many_texts():
    with pytest.raises(ValidationError):
        schemas.EmbedRequest(texts=[OK] * (schemas.MAX_TEXTS + 1))


def test_embed_rejects_an_empty_list():
    with pytest.raises(ValidationError):
        schemas.EmbedRequest(texts=[])


def test_rerank_rejects_a_long_query_or_document_and_too_many_documents():
    with pytest.raises(ValidationError):
        schemas.RerankRequest(query=TOO_LONG, documents=["passage"])
    with pytest.raises(ValidationError):
        schemas.RerankRequest(query=OK, documents=["passage", TOO_LONG])
    with pytest.raises(ValidationError):
        schemas.RerankRequest(query=OK, documents=["passage"] * (schemas.MAX_DOCUMENTS + 1))


def test_limits_fit_real_traffic():
    """Chat messages are capped at 2,000 chars and ingested chunks stay well under 4,000."""
    assert schemas.MAX_TEXT_CHARS >= 4000
