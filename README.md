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

Setting up a second laptop: see [docs/setup-new-machine.md](docs/setup-new-machine.md).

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

## Run the assistant (Phase 2: general questions)

```powershell
docker compose up -d postgres ml-service backend     # first start downloads ~4.5 GB of models
docker compose run --rm migrate
docker compose run --rm ingestion --tenant demo-bank  # parse, chunk, embed, store the docs
```

Ask a question (streams Server-Sent Events: `token`, `citations`, `handoff`, `done`):

```powershell
curl.exe -N -X POST http://localhost:8000/chat -H "Content-Type: application/json" `
  -d '{\"session_id\": \"demo-1\", \"message\": \"What are the requirements for a housing loan?\"}'
```

Useful ingestion options: `--dry-run` (parse and chunk only, prints chunk sections),
`--target neon` (writes to `NEON_DATABASE_URL`). Unchanged documents are skipped.

## Demo website and chat widget (Phase 4)

The whole stack starts with one command (first build takes a while):

```powershell
docker compose up -d          # returns when every service is healthy (backend waits for the model warm-up)
```

Open http://localhost:3000: the demo bank page (name, colours, logo, greeting and highlights come
from `tenants/<id>/config.yaml` via the backend) with the chat widget. Personal questions show
**Log in securely** → Keycloak sign-in (e.g. user `maria`) → back to the page, and the pending
question is answered automatically. The access token stays on the Next.js server (encrypted
httpOnly cookie); `/api/chat` there relays each turn to the backend and adds the token.

`AUTH_SECRET` must be set in `.env` (any long random string).

### Website pages (content-first)

The site is a normal bank website; the assistant is a shortcut, not the centre. Pages:

| Page | Content |
|---|---|
| `/` | Banners, quick actions, customer groups, security section |
| `/personal`, `/business`, `/agri`, `/government` | One page per customer group (`segments` in the tenant config); cards link to product pages |
| `/products/<slug>` | A product document, rendered from `tenants/<id>/docs/<slug>.*` |
| `/help`, `/help/<slug>` | Help centre (search over titles and headings) and FAQ / fee / policy documents |
| `/dashboard` | Mock online banking (logged in) |

**Single source of truth:** the pages render the same documents the assistant answers from, via
the backend (`GET /content`, `/content/{slug}`, `/content/{slug}/pdf`). Markdown docs are parsed
directly; PDF docs are rendered from their HTML sources in `pdf-src/` and offered as a download.
Facts (rates, fees, requirements) live only in the documents. The tenant config maps cards to
documents by file name (`doc`, optional `section`), plus banners, quick links and the security
section; a backend test fails if any of those links point to a missing document or section.

## Login and account data (Phase 3)

```powershell
docker compose run --rm migrate                      # adds the accounts schema + synthetic data
docker compose up -d keycloak account-service        # Keycloak takes ~30 s to become healthy
```

Keycloak (stand-in for the bank's login) imports `keycloak/realm-export.json` on start: realm
`demo-bank`, browser client `chat-widget` (Auth Code + PKCE), a **dev-only** client
`assistant-dev-cli` (password grant, for terminal tests; disable before deploying) and four test
users with synthetic accounts:

| User | Customer | Has |
|---|---|---|
| `maria` | cust-001 | savings, checking, housing loan |
| `jose` | cust-002 | savings, time deposit, salary loan |
| `ana` | cust-003 | savings, auto loan (past due) |
| `carlo` | cust-004 | checking, SME loan |

Test password for all four: see `keycloak/realm-export.json` (demo accounts only).
Admin console: http://localhost:8080 (user `admin`, password `KEYCLOAK_ADMIN_PASSWORD`).

account-service (http://localhost:8002) only answers with a valid token and takes the customer
from the token's `customer_id` claim.

Try the full flow from the terminal (backend, Keycloak and account-service running):

```powershell
python scripts/chat_demo.py --session s1 "What's my savings balance?"   # not logged in -> login_required
python scripts/chat_demo.py --session s1 --user maria "yes"             # logged in -> resumes, shows balance
```

### Tests

```powershell
cd backend;   python -m pytest     # tenant-filtering tests need local Postgres running
cd ingestion; python -m pytest tests
cd account-service; python -m pytest   # security tests; need local Postgres + migrations
```

### Browser check (Playwright)

Walks the Checkpoint 4 scenarios in a real browser against the running stack (frontend :3000,
Keycloak :8080, docs ingested) and checks every page type at 375, 768 and 1440 px (no sideways
scrolling, one h1). Checks the redesign (issue #9) will switch on are marked `fixme`, each naming
its ticket.

> **Don't run it in the 24 h before rehearsal or the demo.** Each run asks the LLM 2 questions
> and the router ~8, from the same Groq free-tier daily quota the demo uses. Leave a minute
> between runs: back to back, gpt-oss-120b hits its 8k tokens/minute limit, the answer falls back
> to gpt-oss-20b (often without citations) and the English FAQ check fails.

```powershell
cd frontend
npx playwright install chromium     # once per machine (skip if ~/.cache/ms-playwright has chromium-1243)
npm run e2e                                         # against http://localhost:3000
$env:E2E_BASE_URL="https://<frontend-url>"; npm run e2e   # against another deployment
npx playwright test pages.spec.ts                   # page checks only, no LLM calls
```

A failure leaves a trace in `frontend/test-results/` (`npx playwright show-trace <trace.zip>`).

### Evals

Needs `postgres` and `ml-service` running and the docs ingested:

```powershell
python evals/run_evals.py                                   # pins the first model in LLM_ANSWER_CHAIN
python evals/run_evals.py --model groq/openai/gpt-oss-20b   # pin another model
python evals/run_evals.py --ids gen-004,gen-019             # re-test only some items
python evals/run_evals.py --judge                           # milestone run: add the LLM judge
```

Routing and security (metrics 9, 11, 12, 14) run against the live stack (backend, Keycloak,
account-service up); ~15 min because of Groq's per-minute limit, router model only:

```powershell
python evals/run_security_evals.py
```

To save free-tier quota: the judge is **off** unless you pass `--judge` (use it for checkpoint and
final runs only), and LLM responses are cached in `evals/.cache/`, so re-running unchanged items
costs nothing. Cached items are left out of latency; use `--no-cache` for a fresh latency run.

Reports are written to `evals/reports/<date>-<model>.md` and uploaded to Langfuse.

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

## Tenant content and eval set

Each tenant lives in `tenants/<tenant_id>/`:

| Path | Purpose |
|---|---|
| `config.yaml` | Name, logo, colours, greetings, languages, enabled tools, and all website text (product cards, banners, login options, security notes, contacts) |
| `docs/` | Knowledge base documents (`.md` and `.pdf`) — what the assistant answers from |
| `docs/site-guide.md` | **Generated** from `config.yaml` — everything the website shows, so the assistant knows it too. Don't edit by hand |
| `docs.yaml` | Metadata for every file in `docs/` (title, doc type, product, effective date; optional `chunk_min_tokens`, 0 = one chunk per section) |
| `pdf-src/` | HTML sources for the PDFs in `docs/` |

**Everything the website shows must be in the knowledge base.** Facts (rates, fees, requirements)
live only in the documents. Website text lives in `config.yaml`, never in the frontend code. After
editing `config.yaml`, regenerate the site guide and re-ingest:

```powershell
cd backend; python -m app.site_guide --tenant demo-bank; cd ..
docker compose run --rm ingestion --tenant demo-bank
docker compose up -d --build backend frontend
```

A backend test fails if `site-guide.md` is out of date, or if a new text field in `config.yaml`
is shown on the site but missing from the guide.

Rebuild the PDFs after editing their HTML sources:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build_pdfs.ps1
```

Validate the eval set after changing documents or questions (checks every expected source
exists and every key fact appears in it):

```powershell
python evals/check_eval_set.py
```

## Repository layout

| Path | Purpose |
|---|---|
| `backend/` | FastAPI + plain Python orchestrator (Phase 2+) |
| `ml-service/` | Embeddings and reranker (Phase 2) |
| `ingestion/` | Offline document ingestion CLI (Phase 2) |
| `account-service/` | Mock accounts API with synthetic data (Phase 3) |
| `frontend/` | Next.js demo bank page and chat widget (Phase 4) |
| `keycloak/` | Realm export for the demo IdP (Phase 3) |
| `db/` | SQL migrations and the migration runner |
| `tenants/<id>/` | Per-tenant config and knowledge documents |
| `evals/` | Eval set, runner and reports |
| `scripts/` | Host-side helper scripts |
