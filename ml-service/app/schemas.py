"""Request/response models for /embed and /rerank, with bounded input sizes.

The models only read the first EMBED_MAX_TOKENS / RERANK_MAX_TOKENS tokens of each text, but an
unbounded request still costs memory and tokenizer time, so sizes are capped at the door (422).
Real traffic is far below the caps: chat messages are at most 2,000 characters and ingested
chunks stay under ~4,000. Kept free of torch so the limits can be tested on their own.
"""

import os
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

MAX_TEXT_CHARS = int(os.getenv("ML_MAX_TEXT_CHARS", "8000"))   # per text, query or document
MAX_TEXTS = int(os.getenv("ML_MAX_TEXTS", "256"))              # per /embed request
MAX_DOCUMENTS = int(os.getenv("ML_MAX_DOCUMENTS", "100"))      # per /rerank request

BoundedText = Annotated[str, StringConstraints(max_length=MAX_TEXT_CHARS)]


class EmbedRequest(BaseModel):
    texts: list[BoundedText] = Field(min_length=1, max_length=MAX_TEXTS)


class EmbedResponse(BaseModel):
    embeddings: list[list[float]]
    dim: int
    elapsed_ms: int


class RerankRequest(BaseModel):
    query: BoundedText
    documents: list[BoundedText] = Field(min_length=1, max_length=MAX_DOCUMENTS)


class RerankResponse(BaseModel):
    scores: list[float]
    elapsed_ms: int
