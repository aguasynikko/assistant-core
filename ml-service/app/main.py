"""ml-service: text embeddings (bge-m3) and reranking (bge-reranker-v2-m3).

Endpoints
  GET  /health
  POST /embed   {"texts": [...]}                         -> {"embeddings": [[...]], "dim": 1024}
  POST /rerank  {"query": "...", "documents": [...]}     -> {"scores": [...]}   (0..1, same order as input)

Models load lazily on first use, so the reranker stays out of memory during ingestion.
"""

from __future__ import annotations

import gc
import os
import threading
import time

import torch
from fastapi import FastAPI
from pydantic import BaseModel, Field
from sentence_transformers import CrossEncoder, SentenceTransformer

EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-m3")
RERANK_MODEL = os.getenv("RERANK_MODEL", "BAAI/bge-reranker-v2-m3")
# int8: dynamic int8 quantization of Linear layers — ~4x less memory than float32 and fast on CPUs
# with VNNI. none: keep ML_DTYPE weights (use on machines with enough RAM, or a GPU).
QUANTIZE = os.getenv("ML_QUANTIZE", "int8")
DTYPE = getattr(torch, os.getenv("ML_DTYPE", "float32"))
EMBED_MAX_TOKENS = int(os.getenv("EMBED_MAX_TOKENS", "1024"))
RERANK_MAX_TOKENS = int(os.getenv("RERANK_MAX_TOKENS", "512"))
BATCH_SIZE = int(os.getenv("ML_BATCH_SIZE", "8"))

torch.set_num_threads(int(os.getenv("ML_THREADS", str(os.cpu_count() or 4))))

app = FastAPI(title="ml-service")
_lock = threading.Lock()
_embedder: SentenceTransformer | None = None
_reranker: CrossEncoder | None = None


def _quantize(module: torch.nn.Module) -> torch.nn.Module:
    if QUANTIZE != "int8":
        return module
    # inplace: swap each Linear for its int8 version without copying the whole float32 model first
    torch.ao.quantization.quantize_dynamic(module, {torch.nn.Linear}, dtype=torch.qint8, inplace=True)
    gc.collect()  # release the float32 Linear weights
    return module


def embedder() -> SentenceTransformer:
    global _embedder
    with _lock:
        if _embedder is None:
            dtype = torch.float32 if QUANTIZE == "int8" else DTYPE
            model = SentenceTransformer(EMBED_MODEL, device="cpu", model_kwargs={"torch_dtype": dtype})
            model.max_seq_length = EMBED_MAX_TOKENS
            model[0].auto_model = _quantize(model[0].auto_model)
            _embedder = model
    return _embedder


def reranker() -> CrossEncoder:
    global _reranker
    with _lock:
        if _reranker is None:
            dtype = torch.float32 if QUANTIZE == "int8" else DTYPE
            model = CrossEncoder(
                RERANK_MODEL, device="cpu", max_length=RERANK_MAX_TOKENS, model_kwargs={"torch_dtype": dtype}
            )
            model.model = _quantize(model.model)
            _reranker = model
    return _reranker


class EmbedRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=256)


class EmbedResponse(BaseModel):
    embeddings: list[list[float]]
    dim: int
    elapsed_ms: int


class RerankRequest(BaseModel):
    query: str
    documents: list[str] = Field(min_length=1, max_length=100)


class RerankResponse(BaseModel):
    scores: list[float]
    elapsed_ms: int


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "embed_model": EMBED_MODEL,
        "rerank_model": RERANK_MODEL,
        "quantize": QUANTIZE,
        "embed_loaded": _embedder is not None,
        "rerank_loaded": _reranker is not None,
    }


@app.post("/embed", response_model=EmbedResponse)
def embed(req: EmbedRequest) -> EmbedResponse:
    start = time.perf_counter()
    with torch.inference_mode():
        vectors = embedder().encode(
            req.texts, batch_size=BATCH_SIZE, normalize_embeddings=True, convert_to_numpy=True
        )
    return EmbedResponse(
        embeddings=vectors.astype("float32").tolist(),
        dim=int(vectors.shape[1]),
        elapsed_ms=int((time.perf_counter() - start) * 1000),
    )


@app.post("/rerank", response_model=RerankResponse)
def rerank(req: RerankRequest) -> RerankResponse:
    start = time.perf_counter()
    pairs = [(req.query, doc) for doc in req.documents]
    with torch.inference_mode():
        # Raw logits -> sigmoid ourselves, so scores are 0..1 regardless of library defaults.
        logits = reranker().predict(
            pairs, batch_size=BATCH_SIZE, activation_fn=torch.nn.Identity(), convert_to_tensor=True
        )
        scores = torch.sigmoid(logits.float()).tolist()
    return RerankResponse(scores=scores, elapsed_ms=int((time.perf_counter() - start) * 1000))
