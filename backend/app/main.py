"""FastAPI app: GET /health, GET /tenant, POST /chat (SSE)."""

from __future__ import annotations

import json
import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pgvector.psycopg import register_vector
from psycopg_pool import ConnectionPool
from pydantic import BaseModel, Field

from app.config import get_settings
from app.graph.path_a import PathADeps, answer_general
from app.language import detect_language
from app.llm import LLM
from app.retrieval import Retriever
from app.retrieval.ml_client import MLClient
from app.tenants import load_tenant
from app.tracing import Tracer

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("assistant")


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    pool = ConnectionPool(s.database_url, min_size=1, max_size=5, configure=register_vector, open=True)
    ml = MLClient(s.ml_service_url)
    app.state.settings = s
    app.state.tenant = load_tenant(s.tenants_dir, s.tenant_id)
    app.state.tracer = Tracer(s)
    app.state.path_a = PathADeps(
        tenant=app.state.tenant,
        retriever=Retriever(pool, ml, vector_k=s.retrieval_vector_k, text_k=s.retrieval_text_k,
                            rerank_candidates=s.rerank_candidates, top_n=s.retrieval_top_n,
                            min_score=s.rerank_min_score, use_reranker=s.use_reranker,
                            vector_min_score=s.vector_min_score),
        llm=LLM(s),
    )
    yield
    app.state.tracer.flush()
    await ml.aclose()
    pool.close()


app = FastAPI(title="assistant-core", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",") if o.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


class ChatRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=100)
    message: str = Field(min_length=1, max_length=2000)


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.get("/health")
def health(request: Request) -> dict:
    return {"status": "ok", "tenant": request.app.state.tenant.tenant_id}


@app.get("/tenant")
def tenant(request: Request) -> dict:
    return request.app.state.tenant.public()


@app.post("/chat")
async def chat(req: ChatRequest, request: Request) -> StreamingResponse:
    state = request.app.state

    async def stream() -> AsyncIterator[str]:
        start = time.perf_counter()
        language = detect_language(req.message)
        trace = state.tracer.start_trace("chat", req.session_id, input={"message": req.message},
                                         metadata={"tenant": state.tenant.tenant_id, "language": language})
        try:
            # Phase 2: no intent router yet — every message goes to Path A (general).
            async for event, data in answer_general(state.path_a, req.message, language, trace):
                if event.startswith("_"):
                    continue  # internal events (eval runner only)
                if event == "done":
                    data["timings_ms"] = {**(data.get("timings_ms") or {}),
                                          "total": int((time.perf_counter() - start) * 1000)}
                yield sse(event, data)
        finally:
            trace.end()

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
