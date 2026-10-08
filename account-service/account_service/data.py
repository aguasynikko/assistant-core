"""Read-only queries. Every query is scoped by tenant AND by the customer from the token."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from psycopg_pool import ConnectionPool


def last4(number: str) -> str:
    digits = "".join(ch for ch in number if ch.isdigit())
    return digits[-4:]


def money(value: Decimal | None) -> str | None:
    return None if value is None else f"{value:.2f}"


def iso(value: datetime | None) -> str | None:
    return None if value is None else value.isoformat()


class AccountData:
    def __init__(self, pool: ConnectionPool, tenant_id: str):
        self.pool = pool
        self.tenant_id = tenant_id

    def _rows(self, sql: str, params: tuple) -> list[tuple]:
        with self.pool.connection() as conn:
            return conn.execute(sql, params).fetchall()

    def balances(self, customer_id: str) -> list[dict]:
        rows = self._rows(
            "SELECT id, type, product_name, number, current_balance, available_balance, currency, updated_at "
            "FROM accounts.deposit_accounts WHERE tenant_id = %s AND customer_id = %s ORDER BY id",
            (self.tenant_id, customer_id))
        return [{"account_id": r[0], "type": r[1], "product_name": r[2], "number_last4": last4(r[3]),
                 "current_balance": money(r[4]), "available_balance": money(r[5]), "currency": r[6],
                 "as_of": iso(r[7])} for r in rows]

    def owns_account(self, customer_id: str, account_id: str) -> bool:
        return bool(self._rows(
            "SELECT 1 FROM accounts.deposit_accounts WHERE tenant_id = %s AND customer_id = %s AND id = %s",
            (self.tenant_id, customer_id, account_id)))

    def transactions(self, customer_id: str, account_id: str | None, limit: int,
                     since: datetime | None = None) -> list[dict]:
        # The join on deposit_accounts.customer_id is what keeps another customer's
        # transactions out, even when an account_id is given.
        sql = ("SELECT t.account_id, a.number, t.posted_at, t.description, t.amount, t.balance_after, a.currency, "
               "t.kind, a.type FROM accounts.transactions t JOIN accounts.deposit_accounts a ON a.id = t.account_id "
               "WHERE a.tenant_id = %s AND a.customer_id = %s")
        params: tuple = (self.tenant_id, customer_id)
        if account_id:
            sql += " AND a.id = %s"
            params += (account_id,)
        if since:
            sql += " AND t.posted_at >= %s"
            params += (since,)
        sql += " ORDER BY t.posted_at DESC, t.id DESC LIMIT %s"
        rows = self._rows(sql, params + (limit,))
        return [{"account_id": r[0], "number_last4": last4(r[1]), "posted_at": iso(r[2]), "description": r[3],
                 "amount": money(r[4]), "balance_after": money(r[5]), "currency": r[6], "kind": r[7],
                 "account_type": r[8]} for r in rows]

    def loans(self, customer_id: str) -> list[dict]:
        rows = self._rows(
            "SELECT id, type, number, principal, outstanding_balance, next_due_date, next_due_amount, status, updated_at "
            "FROM accounts.loans WHERE tenant_id = %s AND customer_id = %s ORDER BY id",
            (self.tenant_id, customer_id))
        return [{"loan_id": r[0], "type": r[1], "number_last4": last4(r[2]), "principal": money(r[3]),
                 "outstanding_balance": money(r[4]), "next_due_date": r[5].isoformat() if r[5] else None,
                 "next_due_amount": money(r[6]), "currency": "PHP", "status": r[7], "as_of": iso(r[8])}
                for r in rows]
