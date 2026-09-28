"""Hybrid retrieval: vector top-k + full-text top-k -> RRF -> rerank -> top n."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field

from psycopg_pool import ConnectionPool

from app.retrieval.fusion import is_confident, reciprocal_rank_fusion, similarity_scores
from app.retrieval.ml_client import MLClient
from app.retrieval.search import Passage, text_search, vector_search


@dataclass
class RetrievalResult:
    passages: list[Passage]                 # top n, best first (score = rerank score)
    confident: bool
    best_score: float
    fused_ids: list[str] = field(default_factory=list)   # RRF order before rerank
    # Source file of each rerank candidate, before and after reranking (for MRR in evals)
    sources_before_rerank: list[str] = field(default_factory=list)
    sources_after_rerank: list[str] = field(default_factory=list)
    timings_ms: dict[str, int] = field(default_factory=dict)


class Retriever:
    def __init__(self, pool: ConnectionPool, ml: MLClient, *, vector_k: int, text_k: int,
                 rerank_candidates: int, top_n: int, min_score: float, use_reranker: bool = True,
                 vector_min_score: float = 0.5):
        self.pool, self.ml = pool, ml
        self.vector_k, self.text_k = vector_k, text_k
        self.rerank_candidates, self.top_n = rerank_candidates, top_n
        self.min_score, self.use_reranker = min_score, use_reranker
        self.vector_min_score = vector_min_score

    def _search(self, fn, *args):
        with self.pool.connection() as conn:
            return fn(conn, *args)

    async def retrieve(self, tenant: str, question: str) -> RetrievalResult:
        timings: dict[str, int] = {}

        t0 = time.perf_counter()
        [embedding] = await self.ml.embed([question])
        timings["embed"] = int((time.perf_counter() - t0) * 1000)

        t0 = time.perf_counter()
        vec, txt = await asyncio.gather(
            asyncio.to_thread(self._search, vector_search, tenant, embedding, self.vector_k),
            asyncio.to_thread(self._search, text_search, tenant, question, self.text_k),
        )
        timings["search"] = int((time.perf_counter() - t0) * 1000)

        by_id = {p.chunk_id: p for p in txt + vec}   # vector hits win, keeping their similarity score
        vector_similarity = {p.chunk_id: p.score for p in vec}
        fused_ids = [cid for cid, _ in reciprocal_rank_fusion([[p.chunk_id for p in vec], [p.chunk_id for p in txt]])]
        candidates = [by_id[cid] for cid in fused_ids[: self.rerank_candidates]]
        if not candidates:
            return RetrievalResult([], False, 0.0, fused_ids, timings_ms=timings)
        before = [p.source_uri for p in candidates]

        if self.use_reranker:
            t0 = time.perf_counter()
            scores = await self.ml.rerank(question, [p.content for p in candidates])
            timings["rerank"] = int((time.perf_counter() - t0) * 1000)
            for p, s in zip(candidates, scores):
                p.score = s
            ranked = sorted(candidates, key=lambda p: p.score, reverse=True)
            threshold = self.min_score
        else:
            # No reranker: keep RRF order; confidence comes from vector similarity to the question.
            ranked = candidates
            for p, s in zip(ranked, similarity_scores([p.chunk_id for p in ranked], vector_similarity)):
                p.score = s
            threshold = self.vector_min_score

        top = ranked[: self.top_n]
        scores = [p.score for p in top]
        return RetrievalResult(top, is_confident(scores, threshold), max(scores), fused_ids,
                               before, [p.source_uri for p in ranked], timings)
