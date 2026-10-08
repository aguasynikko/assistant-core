"""Mock accounts API (synthetic data). Read-only, GET only.

Every /me endpoint requires `Authorization: Bearer <access token>`; the customer is the token's
`customer_id` claim. No endpoint accepts a customer ID, and responses show only the last 4
digits of account and loan numbers.
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg_pool import ConnectionPool

from account_service.auth import AuthError, AuthUnavailable, TokenVerifier, jwks_verifier, warm_up_keys
from account_service.config import Settings
from account_service.data import AccountData

log = logging.getLogger("account_service")
bearer = HTTPBearer(auto_error=False)
UNAUTHORIZED = HTTPException(401, "Login required", headers={"WWW-Authenticate": "Bearer"})
# Keycloak's keys couldn't be fetched: the token wasn't checked, so no data, but the customer
# shouldn't be told to log in again.
UNAVAILABLE = HTTPException(503, "Sign-in service unavailable, try again", headers={"Retry-After": "5"})


def create_app(settings: Settings | None = None, verifier: TokenVerifier | None = None,
               data: AccountData | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        pool = None
        if data is None:
            pool = ConnectionPool(settings.database_url, min_size=1, max_size=4, open=True)
            app.state.data = AccountData(pool, settings.tenant_id)
        keys = asyncio.create_task(warm_up_keys(app.state.verifier.prefetch)) if app.state.verifier.prefetch else None
        yield
        if keys:
            keys.cancel()
        if pool:
            pool.close()

    app = FastAPI(title="account-service", lifespan=lifespan)
    app.state.data = data
    app.state.verifier = verifier or jwks_verifier(
        settings.keycloak_issuer, settings.keycloak_audience, settings.keycloak_jwks_url)

    def current_customer(request: Request,
                         creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
        if creds is None or creds.scheme.lower() != "bearer":
            raise UNAUTHORIZED
        try:
            claims = request.app.state.verifier.verify(creds.credentials)
        except AuthUnavailable:
            log.warning("signing keys unavailable; request not served")
            raise UNAVAILABLE from None
        except AuthError as exc:
            log.info("rejected request: %s", exc)       # reason only; never the token or data
            raise UNAUTHORIZED from None
        return claims["customer_id"]

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/me/balances")
    def balances(request: Request, customer_id: str = Depends(current_customer)):
        return {"accounts": request.app.state.data.balances(customer_id)}

    @app.get("/me/transactions")
    def transactions(request: Request, customer_id: str = Depends(current_customer),
                     account_id: str | None = None, limit: int = Query(5, ge=1, le=100),
                     since: datetime | None = None):
        # `since` (ISO date-time with offset) + a larger `limit` let the assistant compute a period's
        # money in / money out; still only this customer's transactions.
        store: AccountData = request.app.state.data
        if account_id and not store.owns_account(customer_id, account_id):
            raise HTTPException(404, "Account not found")   # same answer whether it exists or not
        return {"transactions": store.transactions(customer_id, account_id, limit, since)}

    @app.get("/me/loans")
    def loans(request: Request, customer_id: str = Depends(current_customer)):
        return {"loans": request.app.state.data.loans(customer_id)}

    return app


app = create_app()
