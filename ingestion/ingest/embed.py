"""Client for ml-service /embed."""

from __future__ import annotations

import httpx

BATCH = 16


def embed_texts(ml_service_url: str, texts: list[str], timeout: float = 600.0) -> list[list[float]]:
    vectors: list[list[float]] = []
    with httpx.Client(base_url=ml_service_url, timeout=timeout) as client:
        for i in range(0, len(texts), BATCH):
            resp = client.post("/embed", json={"texts": texts[i : i + BATCH]})
            resp.raise_for_status()
            vectors.extend(resp.json()["embeddings"])
    return vectors
