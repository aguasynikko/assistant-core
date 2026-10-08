# Architecture (demo, as built)

How the AI customer assistant is built today: the demo stack that runs with Docker Compose on a
laptop (and, in Phase 6, on a host such as Railway). What the assistant must *do* is in
[spec.md](spec.md); why and by when is in [goals.md](goals.md); how this moves into a bank's data
centre is in [on-prem.md](on-prem.md). Terms follow [GLOSSARY.md](../GLOSSARY.md); decisions are in
[adr/](adr/).

## Components

```mermaid
flowchart LR
    C["Customer browser"] -->|HTTPS| FE["frontend<br/>Next.js :3000<br/>site + chat widget"]
    C -->|login page| KC["keycloak :8080<br/>stand-in for the bank's IdP"]
    FE -->|"/api/chat relay<br/>(token attached server-side)"| BE["backend<br/>FastAPI :8000<br/>orchestrator"]
    FE -->|"/api/me/* (dashboard)"| AS["account-service :8002<br/>mock accounts API"]
    BE --> ML["ml-service :8001<br/>bge-m3 embeddings<br/>(reranker optional)"]
    BE --> PG[("postgres + pgvector :5432<br/>knowledge index + accounts schema")]
    BE -->|"read-only, customer's token"| AS
    AS --> PG
    BE -.->|"verify token (JWKS)"| KC
    AS -.->|"verify token (JWKS)"| KC
    BE -->|LiteLLM| LLM["Groq<br/>router + answer models"]
    BE -.->|"traces, no personal figures"| LF["Langfuse Cloud"]
    ING["ingestion job<br/>(one-off)"] --> ML
    ING --> PG
```

| Service | Code | Role |
|---|---|---|
| `frontend` | `frontend/` (Next.js 16, App Router, Tailwind 4, next-auth 4) | Content-first demo bank site (products, help centre, segment pages, online-banking dashboard) and the chat widget. Its server routes hold the access token in an encrypted httpOnly cookie and attach it to backend and account-service calls; browser JavaScript never sees it. |
| `backend` | `backend/app/` (FastAPI, Python 3.12) | `/chat` (SSE), `/health`, `/tenant`, `/tenant/logo`, `/content/*`. Runs the orchestrator, router, Path A, Path B, guardrails and tracing. |
| `ml-service` | `ml-service/` | `POST /embed` (bge-m3, 1024 dims) and `POST /rerank` (bge-reranker-v2-m3). Models load int8-quantized on CPU by default (`ML_QUANTIZE`). |
| `postgres` | `db/migrations/` | Knowledge index (`documents`, `chunks` with pgvector + full-text) and the synthetic `accounts` schema. Neon in shared dev and deployment. |
| `account-service` | `account-service/account_service/` | Mock core banking: `GET /me/balances`, `/me/transactions`, `/me/loans`. Validates the JWT itself and reads the customer only from its `customer_id` claim. GET only. |
| `keycloak` | `keycloak/realm-export.json` | Realm `demo-bank`, public client `chat-widget` (Auth Code + PKCE), audience `assistant-api`, `customer_id` attribute mapped into the access token, 4 test users. Dev-only client `assistant-dev-cli` (password grant) for terminal tests. |
| `ingestion` | `ingestion/ingest/` | Offline CLI: tenant documents → Docling → chunks → embeddings → upsert. |
| tools | `docker-compose.yml` profile `tools` | `ingestion`, `migrate`, `migrate-neon`, `refresh-demo-dates` (one-shot jobs). |

All services are containers; local and deployed runs use the same images (rule 9).

## Request flow

```mermaid
sequenceDiagram
    participant W as Chat widget
    participant F as frontend /api/chat
    participant B as backend orchestrator
    participant R as router model
    participant A as Path A
    participant P as Path B
    participant S as account-service
    W->>F: message (+ session cookie)
    F->>B: POST /chat (Bearer token if logged in)
    B->>B: verify token (JWKS) · mask typed account numbers
    B->>R: classify → intent, requested_info, product, period, flags
    alt general
        B->>A: retrieve → grounded answer with citations
        A-->>W: token… citations / handoff, done
    else personal, no valid token
        B-->>W: login_required (request saved as pending)
    else personal, valid token
        B->>P: fetch with the customer's token
        P->>S: GET /me/... (customer from the token claim)
        S-->>P: own records only
        P-->>W: template, or LLM wording from placeholders · done
    else out_of_scope / injection
        B-->>W: polite decline from tenant config · done
    end
```

### Orchestrator (`backend/app/graph/orchestrator.py`)

Plain Python, no framework: **token check → route → dispatch**.

1. The access token is the only source of identity. `app/auth.py` validates signature (RS256
   via JWKS), issuer, audience, expiry and the `customer_id` claim; an invalid token counts as
   logged out.
2. Typed digit runs of 8+ (account or card numbers, any separator) are replaced by
   `[number removed]` before routing, retrieval, the LLM and traces (`redact`).
3. If a personal request is pending and the customer, now logged in, confirms ("yes", "sige"…),
   the saved route and original question resume; otherwise the router classifies the message.
4. Dispatch: `out_of_scope` (decline, or "blocked" for injection), `personal` (Path B), anything
   else `general` (Path A).

Session state (`graph/session.py`) is an in-memory dict per `session_id`, 30-minute TTL: recent
messages for router context, detected language, the pending route. It never holds account figures.

### Router (`graph/router.py`, prompt `prompts/router.txt`)

- One small model returns JSON `{intent, requested_info, product, period, third_party, injection}`;
  parsing is strict and anything unusable falls back.
- `LLM_ROUTER_MODEL` is a comma-separated list (qwen3.8-27b, then gpt-oss-20b): each has its own
  free-tier quota. Live chat gives the router 8 s and never waits on rate limits.
- If every model fails, the **keyword guard** (`graph/guard.py`, EN/FIL/Taglish) routes: own-account
  words → personal (login), someone else's data → refused, injection without a banking question →
  blocked, everything else → general.
- Language is detected separately with lingua (`app/language.py`), not by the router.

### Path A — general questions (`graph/path_a.py`, `retrieval/`)

1. Embed the question (ml-service).
2. Hybrid search in Postgres, filtered by `tenant_id` and `status = 'active'`: vector top 20 +
   full-text top 20, merged with Reciprocal Rank Fusion.
3. Rerank to the top 5 (reranker on), or keep the RRF top 5 (`USE_RERANKER=false`, the laptop
   default).
4. Confidence check: best rerank score < `RERANK_MIN_SCORE`, or best vector similarity <
   `VECTOR_MIN_SCORE` (0.5) when the reranker is off → low-confidence reply + `handoff`.
5. Otherwise the answer model streams an answer from the 5 passages only (`prompts/answer_general.txt`;
   question fenced in `<customer_question>`, reply language stated, injection warning when flagged).
   Citation markers `[n]` become `citations` events; an answer that cites nothing → `handoff`.

### Path B — personal questions (`graph/path_b.py`, `account_facts.py`, `personal_writer.py`, `tools/`)

- `third_party` → "only your own data", no tool call. No valid token → `login_required` + pending
  route. Each `requested_info` maps to an enabled tool in the tenant config (`TOOL_FOR`).
- Tools (`tools/account_tools.py`) are bound to one token and take **no customer parameter**
  (rule 2). They call account-service, which re-validates the token. A 401 → ask to log in again.
- **Basic answers** (`balance`, `transactions`, `loan_status`) are fixed EN/FIL templates with masked
  numbers and an "as of" time.
- **Computed facts** (ADR 0001): `money_in_out`, `largest_transactions`, `month_comparison`,
  `next_payment`, `total_balance`. Code computes them in the tenant's time zone, leaving own-account
  transfers out of combined totals. The answer model receives only placeholder names, their
  meanings and direction words (`prompts/answer_personal.txt`); its draft must contain no digit
  outside placeholders and no unknown placeholder, else the template is used. Code fills the
  placeholders with exact values. `LLM_PERSONAL_REPLIES=false` → templates only.
- `unsupported_calculation` → the nearest basic template, prefixed with "I can't calculate that".
- The trace records the placeholder draft only; the filled reply is `[personal data: not logged]`.

### LLM access (`backend/app/llm.py`)

The only module that calls a model (rule 1), through LiteLLM. Model names live in `.env`.

| Role | Setting | Today |
|---|---|---|
| Router | `LLM_ROUTER_MODEL` | `groq/qwen/qwen3.8-27b,groq/openai/gpt-oss-20b` |
| Answers (Path A, personal wording) | `LLM_ANSWER_CHAIN` (+ `LLM_LAST_RESORT`) | `groq/openai/gpt-oss-120b,groq/openai/gpt-oss-20b` |
| Eval judge | `LLM_JUDGE_MODEL` | first model of another family than the answering model |
| Eval pinning | `LLM_PIN_MODEL` | one model, no fallback |

The answer chain is a LiteLLM Router: on a rate limit or error the model cools down
(`LLM_COOLDOWN_SECONDS`) and the next tier answers; the first tier is used again after the
cooldown. Retries read Groq's "try again in …" wait and give up on waits over 120 s.
Groq free tier: per model ~200k tokens/day and 8k tokens/minute.

### Tracing (`backend/app/tracing.py`)

Langfuse Cloud; a no-op without keys. Each `/chat` turn is a trace with route, retrieval and
generation observations and the model used. Rule 5 is enforced in code: typed numbers masked,
Path B output replaced by `[personal data: not logged]`, personal LLM calls traced as placeholder
drafts. `evals/check_traces.py` audits traces and container logs against every figure in the
accounts database.

## Data model

### Knowledge index (`db/migrations/001_init.sql`)

```sql
documents (id uuid, tenant_id, source_uri, title, doc_type, product, language, effective_date,
           content_hash, status 'active' | 'superseded', created_at, updated_at)
chunks    (id uuid, document_id → documents, tenant_id, chunk_index, section, content,
           embedding vector(1024), tsv tsvector (generated, 'simple'), metadata jsonb)
-- indexes: hnsw (embedding vector_cosine_ops), gin (tsv), (tenant_id)
```

Every query filters by `tenant_id` and `documents.status = 'active'`.

### Synthetic accounts (`002_accounts.sql`, `003_transaction_kind_and_history.sql`)

Schema `accounts`, every row with `tenant_id`:

- `customers` (id, display_name): cust-001…004 (Maria, Jose, Ana, Carlo)
- `deposit_accounts` (id, customer_id, type savings | checking | time_deposit, product_name, number,
  current_balance, available_balance, currency, updated_at)
- `transactions` (id, account_id, posted_at, description, amount (negative = debit), balance_after,
  kind regular | own_transfer): two months of history
- `loans` (id, customer_id, type housing | salary | auto | sme, number, principal,
  outstanding_balance, next_due_date, next_due_amount, status current | past_due | paid, updated_at)

account-service returns numbers as the last 4 digits only. `db/refresh_demo_dates.sql`
(`docker compose run --rm refresh-demo-dates`) shifts all dates so the latest transaction is today.

## Ingestion (`ingestion/ingest/`)

```
tenants/<id>/docs/* + docs.yaml → FilesSource → Docling parse → clean → chunk by heading
→ bge-m3 embeddings (ml-service) → upsert (skip unchanged by content_hash)
```

- Chunks target 300–800 tokens and keep their section label; `docs.yaml` can set
  `chunk_min_tokens` per document (the site guide uses 0: one chunk per question).
- `content_hash` includes the embedder (model + quantization), so changing models re-embeds.
- A changed document's new chunks are written before the old version is marked `superseded`.
- Sources sit behind a `Source` interface; only `FilesSource` exists (no website crawler).
- Run: `docker compose run --rm ingestion --tenant demo-bank`.

## Tenant configuration (`tenants/<tenant_id>/`)

Nothing is hardcoded to one bank (rule 7). `TENANT_ID` selects the folder.

| File | Holds |
|---|---|
| `config.yaml` | Name, logo, colours, greetings, languages, enabled tools, time zone, chat messages (EN/FIL), and all website text: segments and product cards, banners, quick links, login channels, security notes, support contacts |
| `docs.yaml` + `docs/` | The knowledge documents (Markdown and PDF) and their metadata (title, doc_type, product, effective_date) |
| `docs/site-guide.md` | Generated from `config.yaml` by `python -m app.site_guide` (rule 13), so the assistant can answer anything the website shows |
| `pdf-src/` | HTML sources of the PDFs (`scripts/build_pdfs.ps1`) |

The website pages (`/products/<slug>`, `/help/<slug>`) are rendered from the same documents through
`GET /content`, so the site and the assistant cannot disagree.

## Frontend (`frontend/`)

- Pages: home, `/[segment]` (Personal, Business, Agri, Government), `/products/<slug>`,
  `/help`, `/help/<slug>`, `/dashboard` (mock online banking).
- Server routes: `/api/chat` (relays to the backend, attaches the token, drops it within 10 s of
  expiry), `/api/me/[resource]` (balances, transactions, loans for the dashboard), `/api/auth/*`
  (next-auth with a Keycloak provider; logout ends the Keycloak session).
- The chat history lives in the tab's `sessionStorage`, tagged with an opaque owner key; another
  customer's or an expired customer's chat is wiped.

## Configuration

All settings come from environment variables; `.env.example` is the full list with comments.
Secrets live only in `.env` (rule 8).

## Moving on-prem

The same containers run at a bank with different settings: Groq → vLLM on the bank's GPUs
(`hosted_vllm/…` in `LLM_*`), Keycloak → the bank's identity provider, account-service → a
read-only adapter to core banking, Langfuse Cloud → self-hosted or the bank's monitoring. Details
in [on-prem.md](on-prem.md).
