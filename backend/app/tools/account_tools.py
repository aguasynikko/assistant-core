"""Read-only account tools (Path B). Adapters over account-service; swap this module for the
bank's real APIs on-prem.

None of the tools takes a customer ID (CLAUDE.md rule 2). An `AccountTools` instance is bound
to one validated access token by the orchestrator, and account-service reads the customer from
that token. The results carry personal figures: never log them or put them in traces (rule 5).
"""

from __future__ import annotations

from datetime import datetime

import httpx

# What the tools look like to an LLM (OpenAI function format). No customer or token parameters.
TOOL_SCHEMAS = [
    {"type": "function", "function": {
        "name": "get_balance",
        "description": "Current and available balance of each of the logged-in customer's deposit accounts.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
    {"type": "function", "function": {
        "name": "get_transactions",
        "description": "Recent transactions of the logged-in customer's accounts, newest first.",
        "parameters": {"type": "object", "properties": {
            "account_hint": {"type": "string", "enum": ["savings", "checking", "time_deposit"],
                             "description": "Which kind of account, if the customer said so."},
            "limit": {"type": "integer", "minimum": 1, "maximum": 20}},
            "additionalProperties": False}}},
    {"type": "function", "function": {
        "name": "get_loan_status",
        "description": "Outstanding balance, next due date and amount, and status of the logged-in customer's loans.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
]


class LoginRequired(Exception):
    """account-service rejected the token (missing, expired or invalid)."""


class AccountTools:
    def __init__(self, base_url: str, token: str, *, transport: httpx.AsyncBaseTransport | None = None,
                 timeout: float = 10.0):
        self._client = httpx.AsyncClient(base_url=base_url, transport=transport, timeout=timeout,
                                         headers={"Authorization": f"Bearer {token}"})

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get(self, path: str, params: dict | None = None) -> dict:
        r = await self._client.get(path, params=params)
        if r.status_code == 401:
            raise LoginRequired()
        r.raise_for_status()
        return r.json()

    async def get_balance(self) -> list[dict]:
        return (await self._get("/me/balances"))["accounts"]

    async def get_transactions(self, account_hint: str | None = None, limit: int = 5) -> list[dict]:
        limit = max(1, min(int(limit), 20))
        params: dict = {"limit": limit}
        if account_hint:
            match = [a for a in await self.get_balance() if a["type"] == account_hint]
            if not match:
                return []
            params["account_id"] = match[0]["account_id"]
        return (await self._get("/me/transactions", params))["transactions"]

    async def get_transactions_since(self, since: datetime, limit: int = 100) -> list[dict]:
        """All of the customer's transactions since `since` (for computed facts; not an LLM tool)."""
        params = {"since": since.isoformat(), "limit": max(1, min(int(limit), 100))}
        return (await self._get("/me/transactions", params))["transactions"]

    async def get_loan_status(self) -> list[dict]:
        return (await self._get("/me/loans"))["loans"]
