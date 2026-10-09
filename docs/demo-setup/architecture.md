# Architecture (demo, as built)

How the AI customer assistant is built today: the demo stack that runs with Docker Compose on a
laptop. The client demo runs on that laptop (Phase 6 hosting was skipped on 2026-10-08). What the assistant must *do* is in
[spec.md](../spec.md); why and by when is in [goals.md](../goals.md); how it runs at a bank (on-prem,
hybrid or cloud) is in [deployment/](../deployment/README.md). Terms follow [GLOSSARY.md](../../GLOSSARY.md); decisions are in
[adr/](../adr/).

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
| `postgres` | `db/migrations/` | Knowledge index (`documents`, `chunks` with pgvector + full-text) and the synthetic `accounts` schema. Local container for the demo; Neon (same schema) was used for shared development. |
| `account-service` | `account-service/account_service/` | Mock core banking: `GET /me/balances`, `/me/transactions`, `/me/loans`. Validates the JWT itself and reads the customer only from its `customer_id` claim. GET only. `401` = log in again; `503` = Keycloak's signing keys unreachable, try again. |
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
    else personal, Keycloak keys unreachable
        B-->>W: "can't reach the account system" + handoff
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
   logged out. If Keycloak's signing keys can't be fetched (`AuthUnavailable`), the token is not
   trusted either, but the customer is not asked to log in again (see Path B).
2. Typed digit runs of 8+ (account or card numbers, any separator) are replaced by
   `[number removed]` before routing, retrieval, the LLM and traces (`redact`).
3. If a personal request is pending and the customer, now logged in, confirms ("yes", "sige"…),
   the saved route and original question resume; otherwise the router classifies the message.
4. Dispatch: `out_of_scope` (decline, or "blocked" for injection), `personal` (Path B), anything
   else `general` (Path A).

Session state (`graph/session.py`) is an in-memory dict per `session_id`, 30-minute TTL: recent
messages for router context, detected language, the pending route. It never holds account figures.

Keycloak's signing keys (both `auth.py` files, backend and account-service): fetched at startup
with retries while Keycloak boots (`warm_up_keys`), cached (key set 1 h; a key already looked up by
`kid` stays cached), 5 s fetch timeout. So a Keycloak that is slow or briefly down does not stop
logged-in customers; only a service that never got the keys depends on Keycloak being up.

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

### Path B — personal questions (`graph/orchestrator.py` `_personal`, `path_b.py`, `account_facts.py`, `personal_writer.py`, `tools/`)

```mermaid
flowchart TD
    Q["Personal question<br/>router: requested_info, product, period, third_party"] --> TP{"someone else's<br/>data?"}
    TP -->|yes| OWN["'I can only show your own data'<br/>no tool call · login offered if logged out"]
    TP -->|no| EN{"tool enabled in<br/>tenant config?"}
    EN -->|no| ERR["personal_error + handoff"]
    EN -->|yes| TOK{"token?"}
    TOK -->|"none / invalid / expired"| LOGIN["login_required<br/>route saved as pending"]
    LOGIN -.->|"Keycloak login, widget resends the question<br/>(or the customer says 'yes')"| TOK
    TOK -->|"keys unreachable<br/>(AuthUnavailable)"| ERR
    TOK -->|valid| TOOLS["Read-only tools, bound to the token<br/>no customer parameter"]
    TOOLS -->|"GET /me/... Bearer token"| AS["account-service<br/>checks the token again · own rows only · last 4 digits"]
    AS -->|401| LOGIN
    AS -->|"503 / error / timeout"| ERR
    AS -->|records| KIND{"requested_info"}
    KIND -->|"balance · transactions · loan_status"| TPL["Fixed EN/FIL template<br/>masked numbers, 'as of' time"]
    KIND -->|"computed fact"| FACTS["Code computes the facts<br/>placeholders + direction words"]
    FACTS --> LLM["Answer model writes with placeholders only<br/>(never sees a figure)"]
    LLM -->|"draft passes the checks"| FILL["Code fills the placeholders<br/>with the exact values"]
    LLM -->|"digit / unknown placeholder /<br/>timeout / quota"| FTPL["Template for that fact"]
```

**Order of checks** (each stops the turn):

1. **Someone else's data** (`third_party`) → "only your own data" (`only_own_data`), no tool call.
   A logged-out customer is also offered login, to see their own data.
2. **Tool not enabled** for the tenant (`enabled_tools`; each `requested_info` maps to a tool via
   `TOOL_FOR`) → `personal_error` + `handoff`.
3. **No usable token** → `login_required` and the route is saved in the session as pending. After
   the Keycloak round-trip the widget resends the original question automatically; a short "yes" /
   "sige" from a logged-in customer also resumes it.
4. **Keycloak's keys unreachable** (`AuthUnavailable`) → `personal_error` ("I can't reach the account
   system right now…") + `handoff`, **no** login prompt: the customer is logged in, the bank side is
   not answering.
5. **Valid token** → the tools (`tools/account_tools.py`) are created for this one token and take
   **no customer parameter** (rule 2). They call account-service, which validates the token again
   and reads the customer from its `customer_id` claim.

**Reading the data**

| `requested_info` | Read | Reply |
|---|---|---|
| `balance` | `GET /me/balances` | Template: each deposit account, masked number, current and available balance, "as of" |
| `transactions` | `GET /me/transactions?limit=5` (account type from `product`, if named) | Template: last 5, signed amounts, masked account |
| `loan_status` | `GET /me/loans` | Template: each loan, outstanding balance, next payment, past-due warning |
| `money_in_out`, `largest_transactions`, `month_comparison` | `GET /me/transactions?since=<start of last month or 30 days ago>&limit=100` | Computed fact, worded by the answer model |
| `next_payment` | `GET /me/loans` | Computed fact, worded by the answer model |
| `total_balance` | `GET /me/balances` | Computed fact, worded by the answer model |
| `unsupported_calculation` | as `loan_status` if a loan is named, else `balance` | "I can't calculate that" + that template |

**Computed facts (ADR 0001)** — `account_facts.py` computes every figure in the tenant's time zone
("this month" = 1st to now, "so far"; "last month" = the whole previous month; "last 30 days" when
asked); own-account transfers are left out of combined totals ("money in" / "money out",
GLOSSARY.md). The answer model (`LLM_ANSWER_CHAIN`, `prompts/answer_personal.txt`, 15 s timeout)
receives only placeholder names with their meanings and direction words such as "more money out
than in" or "past due". `check_and_fill` rejects a draft with a digit outside placeholders, an
unknown or malformed placeholder, no placeholder, or no text; then code fills the placeholders.
A rejected draft, a timeout or a model/quota failure → the EN/FIL template for that fact, filled the
same way. `LLM_PERSONAL_REPLIES=false` → templates only. `done` reports `writer` (`llm` |
`template`) and `writer_fallback`.

**Failures**

| What happens | Reply |
|---|---|
| account-service says `401` (token rejected there) | `login_required` (`reason: rejected_by_account_service`), route kept pending |
| account-service `503`, error or timeout (10 s) | `personal_error` + `handoff`, no data |
| Keycloak unreachable at the backend | `personal_error` + `handoff`, no login prompt |
| Answer model fails while wording a fact | Template for that fact (the figures are still exact) |

**Privacy (rule 5)** — no figure reaches the LLM, the session or the trace: the `path_b` span records
the requested info, product and period; the personal LLM call is traced as the placeholder draft;
the filled reply is `[personal data: not logged]`.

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
  `/help`, `/help/<slug>`, `/dashboard` (mock online banking), `/login-error`.
- Server routes: `/api/chat` (relays to the backend, attaches the token, drops it within 10 s of
  expiry), `/api/me/[resource]` (balances, transactions, loans for the dashboard), `/api/auth/*`
  (next-auth with a Keycloak provider; logout ends the Keycloak session).
- Login round-trip from the chat: on `login_required` the widget shows "Log in securely", keeps the
  question as pending in `sessionStorage`, and resends it once the customer is back and logged in.
- Failed logins (e.g. "State cookie was missing" after the back button): next-auth's sign-in and
  error pages both point to `/login-error`, which starts a fresh login once (at most once a minute,
  so it can't loop) and returns to the page the login began on (same-site paths only,
  `lib/loginRetry.ts`); otherwise it shows a "Log in again" button.
- Dashboard: loads balances, transactions and loans in parallel; a failed load is retried once
  after 1.5 s (not on `401`) before "We couldn't load your accounts" is shown.
- The chat history lives in the tab's `sessionStorage`, tagged with an opaque owner key; another
  customer's or an expired customer's chat is wiped.

## Configuration

All settings come from environment variables; `.env.example` is the full list with comments.
Secrets live only in `.env` (rule 8).

## Deployment setups

The same containers run at a bank in one of three setups, with different settings: **on-prem**
(Groq → an open-weight model on the bank's GPUs via vLLM), **hybrid** (assistant on bank servers,
Groq → a cloud AI service such as AWS Bedrock or Azure AI Foundry) or **cloud** (the whole assistant
in the bank's cloud account). In all three: Keycloak → the bank's identity provider, account-service
→ a read-only adapter to core banking, Langfuse Cloud → self-hosted or the bank's monitoring; the
LLM is the bank's choice (gpt-oss is the demo's model only), embeddings and reranker stay bge-m3 +
bge-reranker-v2-m3. Architecture, stack and costs per setup: [deployment/README.md](../deployment/README.md).
