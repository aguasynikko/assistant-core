"""FastAPI app: GET /health, GET /tenant, GET /tenant/logo, GET /tenant/mark, GET /content..., POST /chat (SSE)."""

from __future__ import annotations

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pgvector.psycopg import register_vector
from psycopg_pool import ConnectionPool
from pydantic import BaseModel, Field

from app.auth import jwks_verifier, warm_up_keys
from app.config import get_settings
from app.content import ContentCatalog
from app.content_api import router as content_router
from app.graph.orchestrator import OrchestratorDeps, handle_message, redact
from app.graph.path_a import PathADeps
from app.graph.personal_writer import PersonalWriter
from app.graph.router import IntentRouter
from app.graph.session import SessionStore
from app.language import detect_language
from app.llm import LLM
from app.retrieval import Retriever
from app.retrieval.ml_client import MLClient
from app.tenants import brand_asset, load_tenant
from app.tools.account_tools import AccountTools
from app.tracing import Tracer

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("assistant")


async def _warm_up(app: FastAPI, ml: MLClient) -> None:
    try:
        await ml.embed(["warm up"])
        log.info("ml-service warmed up")
    except Exception as exc:  # not fatal: the first real question will just be slower
        log.warning("ml-service warm-up failed: %s", type(exc).__name__)
    finally:
        app.state.ready = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    pool = ConnectionPool(s.database_url, min_size=1, max_size=5, configure=register_vector, open=True)
    ml = MLClient(s.ml_service_url)
    app.state.settings = s
    app.state.tenant = load_tenant(s.tenants_dir, s.tenant_id)
    app.state.content = ContentCatalog(s.tenants_dir, s.tenant_id)
    app.state.tracer = Tracer(s)
    llm = LLM(s)
    path_a = PathADeps(
        tenant=app.state.tenant,
        retriever=Retriever(pool, ml, vector_k=s.retrieval_vector_k, text_k=s.retrieval_text_k,
                            rerank_candidates=s.rerank_candidates, top_n=s.retrieval_top_n,
                            min_score=s.rerank_min_score, use_reranker=s.use_reranker,
                            vector_min_score=s.vector_min_score),
        llm=llm,
    )
    app.state.flow = OrchestratorDeps(
        tenant=app.state.tenant,
        router=IntentRouter(llm, s.llm_router_model, app.state.tenant),
        path_a=path_a,
        verifier=jwks_verifier(s.keycloak_issuer, s.keycloak_audience, s.keycloak_jwks_url),
        tools_factory=lambda token: AccountTools(s.account_service_url, token),
        sessions=SessionStore(ttl_seconds=s.session_ttl_seconds),
        # ADR 0001: the answer model words personal replies from placeholders; off → templates only.
        writer=PersonalWriter(llm, s.personal_reply_timeout_seconds) if s.llm_personal_replies else None,
    )
    # ml-service loads its model on first use (~30 s on a laptop CPU); do that now, in the
    # background, so the first customer question isn't slow.
    app.state.ready = False
    warmup = asyncio.create_task(_warm_up(app, ml))
    # Keycloak's signing keys too, so the first logged-in question doesn't wait on Keycloak.
    keys = asyncio.create_task(warm_up_keys(app.state.flow.verifier.prefetch))
    yield
    warmup.cancel()
    keys.cancel()
    app.state.tracer.flush()
    await ml.aclose()
    pool.close()


app = FastAPI(title="assistant-core", lifespan=lifespan)
app.include_router(content_router)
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
def health(request: Request) -> JSONResponse:
    # 503 until the embedding model is warm, so "healthy" means the first question is fast.
    if not getattr(request.app.state, "ready", False):
        return JSONResponse({"status": "starting"}, status_code=503)
    return JSONResponse({"status": "ok", "tenant": request.app.state.tenant.tenant_id})


@app.get("/tenant")
def tenant(request: Request) -> dict:
    return request.app.state.tenant.public()


@app.get("/tenant/logo")
def tenant_logo(request: Request) -> FileResponse:
    return _brand_file(request, request.app.state.tenant.logo)


@app.get("/tenant/mark")
def tenant_mark(request: Request) -> FileResponse:
    """The hero watermark: the tenant's mark.svg if it has one, else its logo."""
    return _brand_file(request, "mark.svg")


def _brand_file(request: Request, name: str) -> FileResponse:
    s, t = request.app.state.settings, request.app.state.tenant
    path = brand_asset(s.tenants_dir, t, name, t.logo)
    if not path.is_file():   # the logo must live inside the tenant folder
        raise HTTPException(404, "No logo")
    return FileResponse(path, headers={"Cache-Control": "public, max-age=3600"})


@app.post("/chat")
async def chat(req: ChatRequest, request: Request,
               authorization: str | None = Header(default=None)) -> StreamingResponse:
    state = request.app.state

    async def stream() -> AsyncIterator[str]:
        start = time.perf_counter()
        language = detect_language(req.message)
        # Never log the token; long digit runs in the message are masked.
        trace = state.tracer.start_trace("chat", req.session_id, input={"message": redact(req.message)},
                                         metadata={"tenant": state.tenant.tenant_id, "language": language,
                                                   "has_token": authorization is not None})
        try:
            async for event, data in handle_message(state.flow, req.session_id, req.message, authorization, trace):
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
