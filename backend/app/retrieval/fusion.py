"""Pure ranking logic: Reciprocal Rank Fusion and the low-confidence rule."""

from __future__ import annotations

from typing import Hashable, Sequence, TypeVar

T = TypeVar("T", bound=Hashable)


def reciprocal_rank_fusion(rankings: Sequence[Sequence[T]], k: int = 60) -> list[tuple[T, float]]:
    """Merges ranked lists: score(item) = sum over lists of 1 / (k + rank), rank starting at 1."""
    scores: dict[T, float] = {}
    for ranking in rankings:
        for rank, item in enumerate(ranking, start=1):
            scores[item] = scores.get(item, 0.0) + 1.0 / (k + rank)
    # sorted() is stable, so ties keep first-seen order
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)


def similarity_scores(ids: Sequence[T], vector_similarity: dict[T, float]) -> list[float]:
    """Confidence scores without a reranker: each item's vector similarity to the question.
    Items found only by full-text search score 0, so they can't make a weak match look confident."""
    return [vector_similarity.get(i, 0.0) for i in ids]


def is_confident(scores: Sequence[float], min_score: float) -> bool:
    """True when the best passage (rerank score, or vector similarity without a reranker) is good enough."""
    return bool(scores) and max(scores) >= min_score
