"""Async client for ml-service (/embed, /rerank)."""

from __future__ import annotations

import httpx


class MLClient:
    def __init__(self, base_url: str, timeout: float = 60.0):
        self._client = httpx.AsyncClient(base_url=base_url, timeout=timeout)

    async def embed(self, texts: list[str]) -> list[list[float]]:
        resp = await self._client.post("/embed", json={"texts": texts})
        resp.raise_for_status()
        return resp.json()["embeddings"]

    async def rerank(self, query: str, documents: list[str]) -> list[float]:
        resp = await self._client.post("/rerank", json={"query": query, "documents": documents})
        resp.raise_for_status()
        return resp.json()["scores"]

    async def aclose(self) -> None:
        await self._client.aclose()
