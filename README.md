# assistant-core

Reusable AI customer assistant for retail banking, demoed as a fictional bank.
General questions are answered from the bank's public documents with citations (Path A);
personal questions (balance, transactions, loan status) require login and use read-only,
customer-scoped tools (Path B). See [CLAUDE.md](CLAUDE.md) for the full plan and rules.

> Demo only — all bank content is sample content and all account data is synthetic.

## Prerequisites

- Docker Desktop (running)
- Python 3.12 (host-side scripts only)
- Node LTS (frontend, from Phase 4)

## Setup

```powershell
copy .env.example .env      # then fill in the keys (see comments in the file)
```

Never commit `.env`.

## Database

Start local Postgres (pgvector) and apply migrations:

```powershell
docker compose up -d postgres
docker compose run --rm migrate
```

Apply the same migrations to Neon (uses `NEON_DATABASE_URL` from `.env`):

```powershell
docker compose run --rm migrate-neon
```

Migrations live in `db/migrations/` and are applied in filename order, once each
(tracked in the `schema_migrations` table). Add new ones as `002_<name>.sql`, `003_...`.

Check the tables:

```powershell
docker compose exec postgres psql -U postgres -d assistant -c "\dt"
```

Reset local data completely: `docker compose down -v`.

## Host-side scripts

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r scripts/requirements.txt
```

### Filipino / Taglish model test (Phase 0)

```powershell
python scripts/lang_test.py
```

Sends 10 Filipino/Taglish banking questions to every model in `LANG_TEST_MODELS` (via LiteLLM)
and writes `scripts/lang_test_results.md` for manual scoring.

## Repository layout

| Path | Purpose |
|---|---|
| `backend/` | FastAPI + LangGraph orchestrator (Phase 2+) |
| `ml-service/` | Embeddings and reranker (Phase 2) |
| `ingestion/` | Offline document ingestion CLI (Phase 2) |
| `account-service/` | Mock accounts API with synthetic data (Phase 3) |
| `frontend/` | Next.js demo bank page and chat widget (Phase 4) |
| `keycloak/` | Realm export for the demo IdP (Phase 3) |
| `db/` | SQL migrations and the migration runner |
| `tenants/<id>/` | Per-tenant config and knowledge documents |
| `evals/` | Eval set, runner and reports |
| `scripts/` | Host-side helper scripts |
