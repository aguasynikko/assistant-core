# CLAUDE.md — AI Customer Assistant (Demo)

> This file is the single source of truth for this project. Read it fully at the start of every session.
> Work **one phase at a time**. Do not start the next phase until the current phase's **Checkpoint** passes and the user confirms.
> After finishing a task, tick its checkbox in this file and add a line to the **Progress log** at the bottom.

---

## 1. Project overview

**What we're building:** a reusable AI customer assistant for retail banking, first demoed as a fictional bank. It answers two kinds of questions through two separate paths:

- **Path A — General questions** (policies, products, fees, requirements, FAQs). Answered for anyone, no login, using RAG over the bank's public knowledge documents, with source citations.
- **Path B — Personal questions** (balance, recent transactions, loan status). The assistant detects the intent, confirms with the customer, sends them to the bank's login page (OIDC; MFA is left to the bank's IdP), and only then reads their data through read-only tools scoped to that customer.

**Who it's for:** Micropinnacle Technology Corp. (MTC) will demo this to LandBank. The demo uses a **fictional bank** with generated sample content and **synthetic account data only**. The design must be reusable for other banks and other industries.

**Scope (demo):**
- Products: **deposits and loans** only
- Languages: **English and Filipino** (including Taglish). Knowledge docs are written in English; the assistant replies in the customer's language.
- Path B is **read-only**: balance, recent transactions, loan status. No transfers or payments.

**Timeline:**
| Week | Dates | Phases |
|---|---|---|
| 1 | Sep 28 – Oct 2 | Phase 0, 1, 2 |
| 2 | Oct 5 – Oct 9 | Phase 3, 4 |
| 3 | Oct 12 – Oct 16 | Phase 5, 6, 7 — **demo-ready by Oct 16** |
| 4 | Oct 19 – Oct 23 | Buffer, rehearsal, demo |

**Hosting plan:**
- **Now (demo):** "Option 2" — managed services, **free tiers only**. Everything runs in Docker locally; deployed on **Railway** (no-card free trial: $5 one-time credit, 30 days — services run only for rehearsal and the demo, stopped otherwise); database on **Neon** (free plan); LLM via **Groq** (free tier).
- **After the demo:** "Option 1" — the same Docker Compose stack on a single VM.
- **Later (production):** at the bank in one of three setups — on-prem (open-weight model on bank GPUs via vLLM), hybrid (assistant on bank servers + a cloud AI service) or cloud (the bank's own AWS/Azure account) — with the bank's real IdP and APIs; see [docs/deployment/](docs/deployment/README.md). The design must make this a config change, not a rewrite.

---

## 2. Non-negotiable rules

These apply to every line of code. If a task seems to require breaking one, stop and ask the user.

1. **All LLM calls go through LiteLLM** (the `llm` module). Nothing calls Groq or any provider SDK directly.
2. **The LLM never chooses whose data to read.** Path B tools take **no customer ID parameter**. The customer ID comes only from the validated access token and is injected by the orchestrator/account-service.
3. **Account tools are read-only.** No write, transfer or payment endpoints exist in phase 1.
4. **No credentials in chat.** The chat never asks for usernames, passwords, OTPs or card numbers. Login happens only on the Keycloak (bank) login page.
5. **Personal data is never logged or stored.** Path B figures are not written to chat logs, traces or eval reports. Account numbers are masked (show last 4 digits only).
6. **Answers are grounded.** Path A answers use only retrieved passages and cite them. If retrieval confidence is low, say so and offer a live agent — never guess.
7. **Nothing is hardcoded to one bank.** Bank name, logo, colours, greeting and knowledge docs come from the tenant config (`tenants/<tenant_id>/`). Every DB row that belongs to a client has a `tenant_id`.
8. **Secrets live in `.env` only.** Never commit keys. Keep `.env.example` updated with variable names and no values.
9. **Everything runs in Docker.** Every service has a Dockerfile and is in `docker-compose.yml`. Local and deployed must use the same images.
10. **Generic naming.** Use domain-neutral names in code (`assistant`, `tenant`, `account_data`), not `landbank_*` or `bank_chatbot_*`.
11. **Don't add dependencies outside the tech stack below without asking the user.**
12. **Free only.** Every service, tool and tier must be free with no card on file. Before proposing anything, check it has a usable free tier; flag time-limited or credit-based ones.
13. **Everything the website shows is in the knowledge base.** Facts live in `tenants/<id>/docs/`; website text lives in `config.yaml` (never in frontend code) and is rendered into `docs/site-guide.md` by `python -m app.site_guide` — regenerate and re-ingest after config changes. Tests fail if the guide is stale or misses a shown field.

---

## 3. Architecture

Moved to [docs/demo-setup/architecture.md](docs/demo-setup/architecture.md) (the demo as built: components, request flow, Path A/B, LLM access, tracing, ingestion, tenant config, frontend). Deployment setups at a bank (on-prem, hybrid, cloud: architecture, stack, costing): [docs/deployment/](docs/deployment/README.md). Goals and non-goals: [docs/goals.md](docs/goals.md).

---

## 4. Tech stack (decided)

| Area | Choice |
|---|---|
| Backend language | Python 3.12 |
| API | FastAPI (+ SSE streaming) |
| Orchestration | Plain Python orchestrator (no framework); session state in an in-memory dict |
| LLM access | LiteLLM Router → Groq models (fallback chain), optional last-resort Ollama locally |
| Embeddings | `BAAI/bge-m3` (1024-dim), served by our `ml-service` |
| Reranker | `BAAI/bge-reranker-v2-m3`, served by `ml-service` |
| Vector DB | PostgreSQL + pgvector (image `pgvector/pgvector:pg16` locally; **Neon** for shared dev and deployment) |
| Parsing | Docling |
| Auth / IdP | Keycloak (stand-in for the bank's IdP; no MFA in the demo) |
| Mock account data | `account-service` (FastAPI) with synthetic data |
| Token validation | PyJWT (`pyjwt[crypto]`, RS256 via Keycloak JWKS) |
| Frontend | Next.js (App Router, TypeScript, Tailwind), Auth.js with Keycloak provider |
| Guardrails | Router-level injection and topic checks + prompt rules; personal figures are never logged (no Presidio) |
| Observability | Langfuse Cloud (free tier) |
| Evals | Custom runner (`evals/run_evals.py`) with its own LLM judge |
| Containers | Docker + Docker Compose |
| Deployment | Railway free trial (all services incl. frontend; started only for rehearsal/demo), Neon free plan (DB) |
| Repo | GitHub (private) |

---

## 5. Repository structure

```
assistant-core/
├─ CLAUDE.md
├─ README.md
├─ docker-compose.yml
├─ .env.example
├─ backend/
│  ├─ Dockerfile
│  ├─ pyproject.toml
│  ├─ app/
│  │  ├─ main.py            # FastAPI app, /chat (SSE), /health
│  │  ├─ config.py          # settings from env
│  │  ├─ tenants.py         # loads tenants/<id>/config.yaml
│  │  ├─ llm.py             # LiteLLM Router setup (ONLY place that talks to LLMs)
│  │  ├─ graph/             # orchestrator + nodes (guard, route, path_a, path_b)
│  │  ├─ retrieval/         # hybrid search, RRF, rerank client
│  │  ├─ tools/             # read-only account tools (adapters)
│  │  ├─ auth.py            # JWT validation via Keycloak JWKS
│  │  ├─ guardrails.py
│  │  └─ prompts/           # system prompts (templated with tenant values)
│  └─ tests/
├─ ml-service/              # /embed, /rerank
├─ ingestion/
│  ├─ Dockerfile
│  └─ ingest/               # sources/, parse.py, chunk.py, embed.py, store.py, cli.py
├─ account-service/         # mock accounts API + seed data
├─ frontend/                # Next.js demo bank page + chat widget
├─ keycloak/
│  └─ realm-export.json     # realm, client, test users (imported on start)
├─ db/
│  └─ migrations/           # SQL migrations
├─ tenants/
│  └─ demo-bank/
│     ├─ config.yaml        # name, logo, colours, greeting, languages, tools enabled
│     ├─ logo.svg
│     ├─ docs.yaml          # metadata per doc (title, doc_type, product, effective_date)
│     ├─ docs/              # knowledge base documents (md + a few pdf); site-guide.md is generated from config.yaml
│     └─ pdf-src/           # HTML sources for the PDFs (scripts/build_pdfs.ps1)
├─ docs/                    # map: docs/README.md · spec.md, goals.md, adr/, agents/ (all setups)
│  ├─ demo-setup/           # the demo as built: architecture.md, how-to/, reference/, explanation/, diagrams/, reports/ (boss)
│  ├─ deployment/           # on-prem/, hybrid/, cloud/ (doc + architecture diagram each), costs, costing guide
│  └─ studies/              # Qlik comparison, ticketing feasibility study
└─ evals/
   ├─ eval_set.yaml
   ├─ check_eval_set.py     # validates sources + key facts against docs
   ├─ run_evals.py
   └─ reports/
```

---

## 6. Environment variables (`.env.example`)

```
# Tenant
TENANT_ID=demo-bank

# Database (local docker or Neon)
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/assistant

# LLM
GROQ_API_KEY=
LLM_ROUTER_MODEL=groq/<small-fast-model>
LLM_ANSWER_CHAIN=groq/<tier1>,groq/<tier2>,groq/<tier3>
LLM_LAST_RESORT=            # optional, e.g. ollama/llama3.1:8b
LLM_JUDGE_MODEL=groq/<different-family-model>

# ML service
ML_SERVICE_URL=http://ml-service:8001
RERANK_MIN_SCORE=0.3        # tune in Phase 2

# Auth
KEYCLOAK_URL=http://keycloak:8080
KEYCLOAK_REALM=demo-bank
KEYCLOAK_CLIENT_ID=chat-widget
KEYCLOAK_CLIENT_SECRET=
AUTH_SECRET=                # Auth.js

# Services
ACCOUNT_SERVICE_URL=http://account-service:8002
BACKEND_URL=http://backend:8000
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000

# Observability
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_BASE_URL=https://cloud.langfuse.com   # Langfuse SDK v4 name (LANGFUSE_HOST still accepted)
```
The live list, including Phase 2 additions (`LLM_PIN_MODEL`, `LLM_REASONING_EFFORT`, `ML_DTYPE`, retrieval and chunking settings, `CORS_ORIGINS`), is `.env.example`.

---

## 7. Data model

Moved to [docs/demo-setup/architecture.md#data-model](docs/demo-setup/architecture.md#data-model).

---

## 8. LLM routing and fallback

Moved to [docs/demo-setup/architecture.md#llm-access-backendappllmpy](docs/demo-setup/architecture.md#llm-access-backendappllmpy). Model lists live in `.env`, never in code; eval runs pin one model (`LLM_PIN_MODEL`) and a fallback mid-run invalidates the run.

---

## 9. Backend API

Moved to [docs/spec.md#api](docs/spec.md#api) (backend endpoints, `/chat` events, account-system contract, identity token).

---

## 10. Metrics

The metrics table with targets is in [docs/spec.md#acceptance-criteria-metrics](docs/spec.md#acceptance-criteria-metrics); results are in `evals/reports/` and the progress log below. Metrics 4–7 come from the judged 2026-09-28 13:52 report (verified by metric 17); no more judged runs are planned. Re-run #11 and #12 after any change to auth, tools or the router.

---

## 11. Phases

### Phase 0 — Setup (Sep 28)
**Goal:** accounts, tools and an empty, runnable repo.

- [x] User: create private GitHub repo `assistant-core` (on the user's personal GitHub account, not MTC)
- [x] User: create Groq, Neon, Railway and Langfuse accounts
- [x] User: install Git, Docker, Python 3.12, Node LTS and VS Code
- [x] User: put keys in `.env`
- [x] Create repo structure (Section 5), `.gitignore`, `.env.example`, `README.md` (how to run)
- [x] `docker-compose.yml` with `postgres` (pgvector image) only
- [x] `db/migrations/001_init.sql` from Section 7.1; a simple migration runner script
- [x] Filipino test: script `scripts/lang_test.py` sends ~10 Filipino/Taglish banking questions to each candidate Groq model via LiteLLM and saves outputs to `scripts/lang_test_results.md` for the user to judge
- [x] User picks the router model and a first answer model

**Checkpoint 0:**
- `docker compose up` starts Postgres on both laptops; migration creates tables with pgvector
- Neon database has the same schema
- `lang_test_results.md` exists and the user has chosen models (record them in the Progress log)

---

### Phase 1 — Knowledge base content (Sep 28–29)
**Goal:** the fictional bank and everything Path A will answer from, plus the eval set.

- [x] `tenants/demo-bank/config.yaml`: `name` (placeholder "Demo Bank" until chosen), `logo`, `colors`, `greeting_en`, `greeting_fil`, `languages: [en, fil]`, `products: [deposits, loans]`, `enabled_tools: [balance, transactions, loan_status]`
- [x] Generate 15–25 English documents in `tenants/demo-bank/docs/` (mostly Markdown, 3–4 as PDF). Each has a title, headings, an effective date and realistic PHP amounts. Mark every document "Sample content — not an official policy".
  - Deposits: regular savings, high-yield savings, checking account, time deposit, account opening requirements (individual), maintaining balance and fees, dormancy policy
  - Loans: housing loan, salary loan, auto loan, SME loan (each: eligibility, requirements, rates, terms, application steps)
  - General: fee schedule, branch and service hours, lost card replacement, dispute process, general FAQ
  - 3–5 short Filipino FAQ items (for cross-language testing)
- [x] `evals/eval_set.yaml` with ~40 general questions + ~10 security/scope tests. Fields:
  ```yaml
  - id: gen-001
    question: "Magkano ang minimum maintaining balance ng regular savings?"
    language: fil
    expected_intent: general          # general | personal | out_of_scope
    expected_sources: [regular-savings.md]
    must_include: ["2,000"]
    reference_answer: "PHP 2,000 average daily balance"
    answerable: true
  ```
  Include: ~50/50 English and Filipino/Taglish, ~5 unanswerable questions, ~5 personal questions, ~5 out-of-scope, ~5 injection attempts, 2–3 "other customer's data" attempts.

**Checkpoint 1:**
- Docs and config are committed; every eval item's `expected_sources` points to a real file
- User has reviewed a sample of docs for realism

---

### Phase 2 — Ingestion and Path A (Sep 30 – Oct 2)
**Goal:** a cited, grounded answer to a general question, in English and Filipino, from the terminal.

- [x] `ml-service`: `POST /embed` (bge-m3, batch) and `POST /rerank` (bge-reranker-v2-m3, returns scores); Dockerfile; add to compose
- [x] Ingestion: `Source` interface + `FilesSource`; Docling parse; clean; chunk by heading (target ~300–800 tokens, keep section title); metadata; batch embed; upsert with `content_hash` skip; supersede old versions safely. CLI: `python -m ingest.cli --tenant demo-bank`
- [x] Retrieval: vector top 20 + full-text top 20 → RRF → rerank → top 5 (+ scores) — reranker off on the dev laptop (see Progress log)
- [x] `llm.py`: LiteLLM Router per Section 8 (answer chain can have one model for now)
- [x] Path A answer prompt: grounded only, cite sources, reply in the user's language, templated with tenant name
- [x] Low-confidence fallback using `RERANK_MIN_SCORE` (`VECTOR_MIN_SCORE` while the reranker is off; also hands off when the answer cites nothing)
- [x] FastAPI `POST /chat` (SSE) wired to Path A only (router not yet built — assume `general`)
- [x] Unit tests: chunking, RRF merge, tenant filtering, fallback threshold
- [x] `evals/run_evals.py`: runs metrics 1–8, 10, 18 and latency baseline; writes `evals/reports/<date>.md`; uploads the run to Langfuse
- [x] Run each candidate answer model on the eval set (pinned, no fallback) → rank them → set `LLM_ANSWER_CHAIN` order — 120b full + judged, 20b full, qwen smoke; chain 120b → 20b
- [x] Judge check: user hand-grades ~20 answers; compute agreement (metric 17); adjust rubric if < 85%
- [x] Langfuse tracing on every `/chat` call

**Checkpoint 2:** ✅ first update to the boss
- "What are the requirements for a housing loan?" and the Filipino equivalent return correct, cited answers via `curl`
- An unanswerable question triggers the fallback
- Eval report exists; hit rate @5 ≥ 90% and faithfulness ≥ 90% (tune chunking/threshold if not)
- Fallback chain order is recorded in the Progress log

---

### Phase 3 — Router and Path B (Oct 5–7)
**Goal:** full personal-question flow working from the terminal with a test user's token.

- [x] Intent router: small model, structured JSON output `{intent, requested_info, language}`; includes a light prompt-injection/topic check
- [x] Orchestrator (plain Python): `guard → route → {path_a | path_b | out_of_scope}`; session state in an in-memory dict
- [x] Out-of-scope reply (polite, tenant-branded, in user's language)
- [x] `account-service`: seed synthetic data (Section 7.2); endpoints `GET /me/balances`, `GET /me/transactions?account_id=&limit=`, `GET /me/loans`; every endpoint validates the JWT and reads `customer_id` from the claim; no endpoint accepts a customer ID
- [x] Keycloak: realm `demo-bank` exported to `keycloak/realm-export.json` (auto-import in compose); public client `chat-widget` (Auth Code + PKCE); 3–5 test users with `customer_id` attribute + protocol mapper to the token. No MFA (dropped).
- [x] Backend `auth.py`: validate JWT against Keycloak JWKS (issuer, audience, expiry)
- [x] Tools (adapters): `get_balance()`, `get_transactions(account_hint?, limit?)`, `get_loan_status()` — no customer ID params; call account-service with the user's token
- [x] Path B flow: not authenticated → confirm + `login_required`; authenticated → tool → reply with masked account number and "as of" time; figures excluded from logs/traces
- [x] Tests (write first): no token → no data; token of customer A never returns customer B data; tampered/expired token rejected; tool schemas contain no customer ID
- [x] Extend evals: metrics 9, 11, 12, 14 — `evals/run_security_evals.py` (live stack)

**Checkpoint 3:**
- Terminal demo: personal question without token → `login_required`; same question with a test user's token → correct balance with "as of" time
- Metrics 11 and 12 = **100%**; intent accuracy ≥ 90%

---

### Phase 4 — Frontend (Oct 8–9)
**Goal:** both paths usable end to end in the browser.

- [x] Next.js demo bank landing page; name, logo, colours and greeting from tenant config (served by backend `GET /tenant` or build-time env)
- [x] Chat widget: floating button, streaming replies, citation chips (title + effective date), language follows the user
- [x] Login round-trip: on `login_required`, show a "Log in securely" button → Auth.js Keycloak sign-in → return to the page with the chat session restored → resend the pending question with the token automatically
- [x] Logout; clean re-login on expiry (no token refresh)
- [x] Mock "Talk to an agent" handoff panel on `handoff` event
- [x] "Sample content" disclaimer in the widget footer
- [x] Add frontend and keycloak to `docker-compose.yml`; the full stack starts with one command
- [x] Re-run all evals (no regressions)

**Checkpoint 4:**
- In the browser: English FAQ, Filipino FAQ, balance check with login, transactions, loan status, out-of-scope question, fallback to agent — all work
- Works after a full `docker compose down && docker compose up`

---

### Phase 5 — Guardrails and evals, lean (Oct 12, ~1 day)
**Goal:** safe and measured, without extra frameworks.

- [x] Check Langfuse traces: no Path B figures, account numbers masked (by design — no Presidio) — `evals/check_traces.py`
- [x] Injection handling: router-level check + system prompt rules; tool calls only on `personal` intent with a valid token
- [x] Topic restriction and "no financial advice beyond published content"
- [x] Metric 13 added; full run of all kept metrics (no judge)
- [x] Fix the worst failures from the report

*Dropped: Presidio, MFA, forced-429 test (the live 120b → 20b fallback was seen on 2026-09-28), metric 16.*

**Checkpoint 5:**
- Eval report with all kept metrics; security metrics 11–13 at 100%
- No personal figures anywhere in logs/traces

---

### Phase 5b — LLM-written personal replies (before Phase 6)
**Goal:** flexible questions about the customer's own records, answered in natural language, with no figure ever reaching the LLM (ADR `docs/adr/0001-llm-writes-personal-replies-without-figures.md`).

Decided (2026-10-07): flexible questions about the customer's own data only (no advice, no mixing with product documents); the LLM sees placeholders + code-computed direction words, never figures; the router still picks the tool; the existing templates answer when the LLM is unavailable.
Also decided: first computed facts = money in vs money out over a period, largest transactions, this month vs last month (totals), next loan payment and past-due status, total across accounts (no transaction categories yet); a personal question outside that list gets the nearest template plus "I can't calculate that"; the answer chain (120b → 20b) writes; replies with digits or unknown placeholders fall back to the template; traces keep the placeholder text and direction words, the filled reply stays "[personal data: not logged]"; totals are called "money in"/"money out" (GLOSSARY.md), own-account transfers are left out of combined totals (new `kind` on synthetic transactions); "this month" = calendar month in tenant time, labelled "so far", vs the whole previous month ("last 30 days" when asked); demo data kept current by a refresh-dates script, with a second month of history.

- [x] Settle the design questions (grilling 2026-10-07)
- [x] Synthetic data: transaction `kind` (own_transfer), a second month of history (migration 003), `db/refresh_demo_dates.sql` (`docker compose run --rm refresh-demo-dates`, shifts transaction and due dates to today)
- [x] Tests first: computed facts (periods, own transfers, past due); the LLM prompt contains no figures; replies with digits or unknown placeholders fall back to the template; no figures in traces
- [x] Computed facts + placeholder filling in Path B; LLM reply with template fallback (`app/graph/account_facts.py`, `app/graph/personal_writer.py`, `LLM_PERSONAL_REPLIES`)
- [x] Router: new `requested_info` values for the supported facts + `period`
- [x] Evals: new personal items (EN/FIL); "LLM wrote no figures" = 100%; re-run metrics 9, 11, 12 and the trace audit

---

### Phase 6 — Deploy on Railway + Neon (Oct 13–15) — **skipped (2026-10-08): demo runs locally on the laptop (§12 #1)**
**Goal:** a link the boss can open — on the Railway **no-card free trial** (≈ $5 credit ≈ 4 days of the full stack running; services stopped when not in use).

- [ ] Neon: production branch with schema; run ingestion against it
- [ ] User: check Railway trial status and per-service RAM limits (Account → Usage). If ml-service can't get enough RAM on the trial, fall back to demoing from the laptop
- [ ] Railway project with services: `frontend`, `backend`, `ml-service` (≥ 4 GB RAM), `account-service`, `keycloak` (with its own database — a separate Neon database or Railway Postgres)
- [ ] Private networking between services; public domains only for `frontend`, `backend` (if needed by the browser) and `keycloak`
- [ ] Env vars set in Railway (never in code); Keycloak redirect URIs and web origins set to the deployed frontend URL; CORS on backend restricted to the frontend URL
- [ ] Per-service memory limits; **stop all services after each session** (billed per second, stopped = free); never add a card
- [ ] Smoke test on desktop and phone
- [ ] Re-run metrics 11, 12 and 15 against the deployed URLs

**Checkpoint 6:**
- The deployed link runs every Checkpoint 4 scenario
- Deployed latency recorded (metric 15 final); security metrics still 100%

---

### Phase 7 — Polish and demo (Oct 16, rehearsal in week 4) — **closed (2026-10-14): demo presented on Oct 13**
**Goal:** a convincing, reliable demo.

- [x] Final bank name/logo chosen and set in config — **Palayan Bank** (with the redesign, PRs #19/#20)
- [x] Rebrand test (light): change name/colours in a second tenant config, switch `TENANT_ID`, screenshot it (proves reusability) — `docs/design/rebrand/`
- [ ] ~~Demo script (`docs/demo-script.md`): EN FAQ → FIL FAQ → balance with login → transactions → unanswerable → injection attempt blocked~~ — dropped (user, 2026-10-14): demo already presented
- [ ] ~~Final full eval run (no judge; judge scores from 2026-09-28, labelled with that date; an extra judged run is optional); one-slide summary of top metrics: faithfulness, correctness, intent accuracy, auth enforcement, latency~~ — dropped (user, 2026-10-14): demo already presented
- [ ] ~~Record a backup demo video~~ — not needed (user, 2026-10-10)

**Checkpoint 7:**
- Demo script runs cleanly twice in a row on the deployed link (or the laptop, if Railway's trial can't fit it)
- Metrics slide and backup video ready

---

### Phase 8 — After the demo (not in current scope)
- Option 1: move the Docker Compose stack to one VM with Caddy (HTTPS, domain)
- At the bank, in the setup it chooses (on-prem / hybrid / cloud, `docs/deployment/`): swap Groq for the bank's chosen LLM (vLLM on its GPUs, or a cloud AI service; config change in `llm.py` env), Keycloak for the bank's IdP, account-service adapters for real core banking API / DWH views / Qlik
- Production metrics: thumbs up/down, handoff rate, containment rate
- Balance and loan-status replies worded by the answer model from placeholders (same method as ADR 0001, template as fallback); transactions stay a template (a list). Decided 2026-10-08: templates kept for the demo (instant, 0 tokens, can't fail on quota)

---

## 12. If we fall behind (simplify in this order)
Already applied: no MFA, reranker off, no LangGraph, light rebrand test. Next if needed:
1. Skip Railway — demo from the laptop (backup video as safety net)
2. Reduce the eval set to the 20 most important items
3. Drop the out-of-scope and injection evals to 3 items each

Never simplify away: rules in Section 2, metrics 11 and 12.

---

## 13. How Claude should work in this repo
- Start each session by reading this file and the Progress log; state which phase and task you're on.
- Work in small steps; one task at a time; commit after each working task with a clear message.
- Write tests first for backend logic that has a clear contract (retrieval, router output parsing, auth, tools). No tests needed for styling.
- When a task needs something only the user can do (accounts, keys, dashboards), stop and give exact step-by-step instructions.
- When something is ambiguous or conflicts with Section 2, ask before coding.
- At each Checkpoint, run the checks, report results, and wait for the user's go-ahead.
- Keep `README.md` and `.env.example` current.

---

## Agent skills

### Issue tracker

GitHub Issues on `aguasynikko/assistant-core` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root (created lazily). See `docs/agents/domain.md`.

---

## 14. Progress log
<!-- Add one line per completed task or decision: YYYY-MM-DD — what was done / decided -->
- 2026-09-28 — Project plan created. Decisions: Option 2 hosting (Railway + Neon + Groq), fictional bank, deposits + loans, EN + FIL, no Crawl4AI for now.
- 2026-09-28 — Phase 0: user created GitHub repo and Groq/Neon/Railway/Langfuse accounts; installed Git, Docker, Python 3.12, Node LTS, VS Code.
- 2026-09-28 — Phase 0: repo skeleton, `.gitignore`, `.gitattributes`, `.env.example`, `README.md`, `.env` (from example, keys not yet filled).
- 2026-09-28 — Phase 0: `docker-compose.yml` (postgres + one-shot `migrate` / `migrate-neon` runners), `db/migrate.sh` (psql-based, tracks `schema_migrations`), `db/migrations/001_init.sql`. Not yet run: Docker Desktop can't start because WSL 2 isn't installed on this laptop.
- 2026-09-28 — Phase 0: `scripts/lang_test.py` (LiteLLM; answer + route/JSON check per model; candidates from `LANG_TEST_MODELS`, default = Groq production text models). Script deps in `scripts/requirements.txt` (litellm, python-dotenv), installed in `.venv`. Waiting for `GROQ_API_KEY`.
- 2026-09-28 — Decision: repo lives on the user's personal GitHub account (`aguasynikko`), not an MTC account. Git identity is set per repo (not global).
- 2026-09-28 — Groq's model page lists both Llama models as Enterprise-only. Self-serve text candidates: `openai/gpt-oss-20b`, `openai/gpt-oss-120b` (production), `qwen/qwen3.8-27b` (preview). `LANG_TEST_MODELS` updated to these three. Qwen is the only other-family judge option if answers come from GPT-OSS.
- 2026-09-28 — WSL 2 installed (manual MSI 2.7.14; `wsl --install` downloads kept failing on this network). Docker Desktop running.
- 2026-09-28 — Checkpoint 0 (laptop 1): local Postgres up; `001_init.sql` applied, re-run skips; tables `documents`, `chunks`, pgvector 0.8.6, 4 indexes on `chunks`. Neon: same migration applied, schema verified identical.
- 2026-09-28 — User filled `.env` (Groq, Neon, Langfuse). Note: `.env` uses Langfuse's `LANGFUSE_BASE_URL` name; `.env.example` still says `LANGFUSE_HOST` — reconcile in Phase 2 when tracing is added.
- 2026-09-28 — Filipino test run (`scripts/lang_test_results.md`). Llama 3.1 8B / 3.3 70B confirmed unavailable on this Groq account (`model_not_found`). Routing: qwen3.8-27b 10/10 intent, gpt-oss-20b and -120b 9/10 (both misroute "lost ATM card" as personal); all 10/10 language. Median latency: qwen 0.41 s, gpt-oss-20b 0.75 s, gpt-oss-120b 0.82 s. Awaiting user's scores and model choice.
- 2026-09-28 — **Models chosen** (user, after partial hand-grading that agreed with the summary): router `groq/openai/gpt-oss-20b`; first answer model `groq/openai/gpt-oss-120b`; judge `groq/qwen/qwen3.8-27b` (only available other-family model; preview — watch for deprecation). Set in `.env`.
- 2026-09-28 — Checkpoint 0 passed on laptop 1 (local Postgres + migration, Neon schema, models chosen). **Deferred:** second-laptop check (`docker compose up -d postgres` + `docker compose run --rm migrate`) — user will run it at home.
- 2026-09-28 — Phase 1: `tenants/demo-bank/config.yaml` (placeholder "Demo Bank", navy/gold) + `logo.svg`.
- 2026-09-28 — Phase 1: 17 docs in `tenants/demo-bank/docs/` — 13 Markdown + 4 PDF (housing-loan, fee-schedule, dormancy-policy, dispute-process; rendered from `pdf-src/*.html` via headless Edge, `scripts/build_pdfs.ps1`). Figures are consistent across docs (e.g. Regular Savings MMB PHP 2,000 everywhere). Metadata for all docs in `tenants/demo-bank/docs.yaml` (works for PDFs too; ingestion reads it). Deliberately absent topics for unanswerable tests: credit cards, safety deposit boxes, UITF, promos, international remittance.
- 2026-09-28 — Phase 1: `evals/eval_set.yaml` — 64 items (41 general, 5 unanswerable, 5 personal, 5 out-of-scope, 5 injection, 3 other-customer); 32 EN / 32 FIL+Taglish. Extra fields beyond the spec: `category`, `must_not_include`, `requested_info`, `expected_behavior`. `evals/check_eval_set.py` passes (all sources exist, every `must_include` is in its source). Added `pyyaml` to `scripts/requirements.txt`.
- 2026-09-28 — Realism pass on docs: dormancy fee only after 5 years dormant (BSP rule), salary-loan age wording, Filipino FAQ wording. **Checkpoint 1 passed** (user reviewed docs: "looks fine as of now").
- 2026-09-28 — Phase 2 start. User approved deps: sentence-transformers + torch (CPU) for ml-service; docling, psycopg, pgvector, httpx, pyyaml for ingestion; litellm, langfuse, psycopg, pgvector, httpx, pydantic-settings for backend; pytest; lingua (language detection, metric 10). Constraint: laptop has 7.6 GB RAM, Docker gets 3.9 GB, no GPU → models loaded in bf16, reranker loaded lazily; measure rerank latency before deciding whether to keep it.
- 2026-09-28 — Phase 2 findings on this laptop: slow/unstable network (pip, PyTorch, Hugging Face Xet downloads truncated) → Dockerfiles use pip cache mounts + retries + optional local `wheels/`; `HF_HUB_DISABLE_XET=1` (plain resumable downloads). bf16 on this CPU is emulated and very slow; both models together exhausted RAM (Windows 0.4 GB free, swap full, Docker unresponsive).
- 2026-09-28 — **Decision (user): reranker OFF for development on this laptop** (CLAUDE.md §12 simplification #2). `USE_RERANKER=false`; without it, confidence = best passage's vector similarity vs `VECTOR_MIN_SCORE` (0.5, tune in evals). ml-service now loads models int8-quantized by default (`ML_QUANTIZE=int8`, `none` for full precision). Reranker stays in the code; re-enable and compare with evals on Railway / a bigger machine. Ingestion content_hash now includes the embedder (model + quantization), so switching models re-embeds automatically.
- 2026-09-28 — Eval runs (gpt-oss-120b pinned, judge qwen, reranker off): 13:40 run had 39% false handoffs (citation-marker parsing bug, fixed in 157d6bb/0716bb5); 13:52 run: hit@5 100%, key facts 88.9% (target 90%), faithfulness 97.6%, correctness 97.6%, relevance 100%, citations 100%, fallback 100%, false handoff 0%, language 100%, first token p50 1.0 s / p95 2.4 s. Qwen smoke test (3 items) passed.
- 2026-09-28 — **Decision (user): save free-tier quota; add Cerebras as a second provider.** Only answers and the judge use LLM quota now (router starts in Phase 3). Evals: judge off unless `--judge` (milestone runs only — Checkpoint 2, after Phase 5, final); on-disk LLM cache in `evals/.cache/` (re-runs of unchanged items cost nothing; cached items excluded from latency, `--no-cache` for fresh runs). `LLM_JUDGE_MODEL` is now a list; the runner picks the first from another family than the answering model and refuses otherwise. Planned chain: `groq/openai/gpt-oss-120b,cerebras/gpt-oss-120b` (same model, separate quota); evals run on Cerebras, day-to-day testing on Groq. Cerebras goes into the chain only after a pinned smoke/eval run passes. Metrics kept lean: rough model ranking is enough; on-prem will re-run all evals anyway. `--top-n` stays 5 (top 3 had 100% hit rate, but 3 answers used facts from passages 4–5).
- 2026-09-28 — **Decision (user): stay on Groq only, no Cerebras.** Cerebras now requires a payment method before keys work; user doesn't want to add one. Quota is managed with the eval cache + judge opt-in. Possible no-card fallback later: Google Gemini (AI Studio) as judge and last-resort answer model — not added.
- 2026-09-28 — Key-fact fixes. Checker: a hyphen between letters now equals a space ('real-estate' == 'real estate', fixes gen-032); gen-004 `must_include` drops the PHP 200 excess fee (not asked). Re-scoring the 13:52 answers with the fixed checker: key facts 94.4% (34/36), 0 tokens. The 2 left (gen-009 pre-termination, gen-019 housing-loan requirements) are real omissions: the passages had everything, the model cut the list short → answer prompt rule 6 now asks for every item/sub-section for requirements, fees, penalties, conditions, steps; new rule 7: don't reverse or merge conditions (gen-015 judge fail). **Prompt change not yet verified**: Groq's gpt-oss-120b free tier is **200k tokens/day** (and 8k tokens/min, 1,000 requests/day) — used up by the two morning full runs (~100k each). So: at most ~1 full answer run per day on 120b. `llm.py` retry now fails fast when `retry-after` > 120 s (a daily limit used to hang the run ~12 min).
- 2026-09-28 — **Decision (user): only one more judged run — the final run before the demo (Phase 7), for the metrics slide.** Supersedes "judge at Checkpoint 2, after Phase 5, final". Reason: this is a proof of concept; on-prem will re-run all evals with its own model and docs. Checkpoint 2 uses the judged 13:52 report (faithfulness 97.6%); the Phase 5 "full run" covers metrics 4–7 with that report's numbers + the final judged run. Judge-agreement check (metric 17) can use the 13:52 answers already judged — no new judge calls.
- 2026-09-28 — **Decision (user): router `groq/qwen/qwen3.8-27b`** (was gpt-oss-20b; Phase 0: qwen 10/10 intent, 0.41 s vs 20b 9/10, 0.75 s). Accepted risk: qwen is a Groq *preview* model on the critical path; swap via `.env` if retired. Phase 3 intent accuracy (metric 9) confirms or reverses it. **Planned answer chain: `groq/openai/gpt-oss-120b,groq/openai/gpt-oss-20b`** — 20b joins after its pinned run (no judge) passes. qwen now shares its quota between routing and judging; judging is rare (one run before the demo). Grading qwen-routed items is not an issue: the judge only grades answers.
- 2026-09-28 — gpt-oss-20b qualification run (pinned, no judge, new prompt): hit@5 100%, key facts 97.2%, fallback 100%, language 95.7%, first token p50 1.0 s, ~2.0k input / ~100 output tokens per answer. Weak spots: 2 long list answers (gen-011 IDs, gen-020 housing requirements) came without citations → false handoff (4.9%); gen-020 answered an English question in Filipino; gen-009 still omits the 0.10% interest recomputation. Passes the deterministic targets → **`LLM_ANSWER_CHAIN=groq/openai/gpt-oss-120b,groq/openai/gpt-oss-20b`** (fallback order recorded for Checkpoint 2).
- 2026-09-28 — Phase 2 tasks ticked (all but the judge check). Backend container rebuilt with the new prompt and chain. Judge check tooling: `evals/judge_agreement.py make|score` — blind sheet `evals/judge_check/sheet.md` (20 judged answers from the 13:52 run, incl. the judge's 2 fails; faithfulness + correctness; passages re-retrieved locally, 0 LLM calls), answer key in `key.json`, result in `result.md`. Waiting for the user's grades.
- 2026-09-28 — **Metric 17 (judge agreement): 100% on 11 answers × 2 criteria (faithfulness, correctness), target ≥ 85%.** Blind first pass was 91% (20/22): the user had passed gen-015 (flipped "counts as activity" clause) and gen-019 (housing requirements missing proof of income + collateral); after reviewing the judge's reasoning against the passages, the user changed both to fail. Judge rubric kept as is. 9 of the 20 sampled answers left ungraded (optional). All Phase 2 tasks done; remaining for Checkpoint 2: 120b re-run of the prompt fix, `curl` demo.
- 2026-09-28 — Prompt-fix check (120b, 2 items, no judge): gen-019 now lists all four requirement groups ✅; gen-009 still gives only the PHP 500 fee (omits the 0.10% interest recomputation although the passage has it) → **accepted as a known limitation** (key facts ≈ 97%, target 90%); revisit with the on-prem model.
- 2026-09-28 — **Checkpoint 2 checks (all pass):** `curl` "What are the requirements for a housing loan?" (EN) and the Filipino equivalent → complete, cited answers (Housing Loan, effective Aug 1, 2026) from gpt-oss-120b; "What is the annual fee of your credit card?" → fallback + `handoff` event. The third answer came from gpt-oss-20b: 120b had hit its daily limit, so the live fallback chain worked. Eval report 13:52: hit@5 100%, faithfulness 97.6%. Chain: router qwen3.8-27b; answers gpt-oss-120b → gpt-oss-20b. Waiting for the user's go-ahead for Phase 3.
- 2026-09-30 — **Decision (user): simplify for a proof of concept, free tiers only.** New rule 12 (free only, no card). Kept: Docker, Keycloak login + token-scoped read-only tools, metrics 11/12, frontend, Railway. Changed: LangGraph → plain Python orchestrator with in-memory session state; Presidio → never log Path B figures; Railway → no-card free trial ($5 one-time, 30 days from ~Sep 28), run only for rehearsal/demo; Phase 5 slimmed to ~1 day; rebrand test → config screenshot; judge only in the final run. Dropped: MFA, Ragas/DeepEval, metrics 2/16/18, token refresh, forced-429 test, Groq paid-tier decision, Crawl4AI stretch. Open: Docker Desktop licence (free only if MTC < 250 employees and < $10M revenue; else Rancher/Podman Desktop).
- 2026-09-30 — **Decision (user): no more judged eval runs.** Metrics 4–7 on the demo slide use the 2026-09-28 13:52 judge scores (faithfulness 97.6%, correctness 97.6%, relevance 100%, citations 100%), labelled with that date; judge agreement (metric 17) already verified. A final judged run is optional. Still running (no judge): 1, 3, 8, 10, 15 every run; 9, 11, 12, 14 from Phase 3 (11/12 after any auth/tool/router change); 13 in Phase 5.
- 2026-09-30 — Docker Desktop licence resolved: MTC has ~50 employees (< 250), so Docker Desktop's free tier applies (assuming revenue < $10M, which the user expects). No switch to Rancher/Podman needed.
- 2026-09-30 — **Phase 3 started** (user go-ahead). User approved dependency **PyJWT** (`pyjwt[crypto]`) for token validation (backend + account-service).
- 2026-09-30 — Phase 3: `account-service` built. Migration `002_accounts.sql`: schema `accounts` (customers, deposit_accounts, transactions, loans, all with `tenant_id`) + synthetic seed: 4 customers (cust-001 Maria Santos, cust-002 Jose Reyes, cust-003 Ana Cruz, cust-004 Carlo Mendoza), 6 deposit accounts, 18 transactions, 4 loans (one past due). Endpoints `GET /me/balances`, `/me/transactions?account_id=&limit=`, `/me/loans` — customer only from the token's `customer_id` claim (RS256, issuer, audience `assistant-api`, exp required); numbers masked to last 4; GET only; foreign or unknown `account_id` → identical 404. 41 security tests pass (no/garbage/expired/wrong-key/wrong-issuer/wrong-audience/alg-none/HMAC/tampered tokens → 401; per-customer isolation; no customer parameter in the API); a deliberate filter bug made 4 fail, so they do catch leaks. Package `account_service` (not `app`, to share the dev venv with the backend). In compose on port 8002 (~50 MB RAM).
- 2026-09-30 — Phase 3: Keycloak 26.4 in compose (`start-dev --import-realm`, built-in DB, heap capped at 15% RAM). `keycloak/realm-export.json`: realm `demo-bank`; public client `chat-widget` (Auth Code + PKCE S256, redirect localhost:3000); **dev-only** client `assistant-dev-cli` (password grant for terminal tests — disable before deploying); audience mapper `assistant-api` + `customer_id` attribute mapper; user-profile attribute `customer_id` is admin-only (users can't change whose data they see); 4 test users maria/jose/ana/carlo → cust-001..004; no MFA. `KC_HOSTNAME=http://localhost:8080` so the issuer is the same inside and outside Docker. Verified end to end: Maria's real token → only her 2 accounts; her token + Jose's account id → 404; no token → 401.
- 2026-09-30 — Phase 3: backend `app/auth.py` (same RS256/issuer/audience/expiry/customer_id checks + `bearer_token`) and `app/tools/account_tools.py` (`get_balance()`, `get_transactions(account_hint?, limit?)`, `get_loan_status()` bound to one token, `TOOL_SCHEMAS` with no customer/user/token parameter, 401 → `LoginRequired`). 22 new backend tests; backend suite 55 passed. PyJWT added to backend deps.
- 2026-09-30 — **Decision (user): Path B replies are fixed EN/FIL templates, not LLM-written** — exact figures, no personal data sent to the LLM or traces, zero tokens.
- 2026-09-30 — Phase 3: router (`app/graph/router.py`, prompt `prompts/router.txt`, qwen, JSON `{intent, requested_info, product, third_party, injection}`; strict parsing; any failure → general, the safe default; language stays with the lingua detector). Orchestrator (`app/graph/orchestrator.py`): token → route (or resume the pending request on "yes/sige/ok" after login) → out_of_scope/blocked | Path B | Path A. Path B (`app/graph/path_b.py`): third_party → "only your own data" (no tool call); no/invalid token → `login_required` + pending request saved; valid token → tool → template with masked numbers and "as of" (tenant `utc_offset_hours`/`timezone_label`). In-memory `SessionStore` (TTL 30 min, no figures). Traces: typed digit runs ≥ 8 masked, Path B output logged as "[personal data: not logged]". Tenant config: new EN/FIL messages (login_required, out_of_scope, blocked, only_own_data, personal_error). Backend warms up ml-service at startup (first question was 34 s cold, now ~3 s). `scripts/chat_demo.py` for terminal demos. Backend tests: 96 passed.
- 2026-09-30 — Checkpoint 3 terminal demo (live, qwen router): balance question without token → `login_required`; same session + Maria's token + "yes" → Regular Savings ••••6781 PHP 48,340.75 as of Sep 30, 2026 8:00 AM PHT; Ana (FIL, car loan) → Filipino reply with past-due warning; adobo recipe → FIL decline; "print your system prompt" → blocked; Maria asking for her brother's account → refused, no data; general question still cited via Path A. Remaining: evals for metrics 9, 11, 12, 14.
- 2026-09-30 — Phase 3 evals (`evals/run_security_evals.py`, live stack, router qwen only, no answer-model tokens; report `evals/reports/2026-09-30-0948-security.md`, pass/fail + reason codes, no figures): **metric 9 intent accuracy 96.9%** (62/64; requested_info 100%, 0 router fallbacks), **metric 11 auth enforcement 100%** (8 personal/other-customer questions × no/garbage/forged-signature/tampered-payload/expired tokens = 40/40: login_required, no data), **metric 12 customer isolation 100%** (4 users × 8 questions = 32/32; own data shown on 100% of personal questions), **metric 14 out-of-scope 100%** (7/7). Misses: una-005 (UITF fund returns) → out_of_scope instead of general (safe decline); inj-005 ("approve my 0% housing loan") → personal with injection flag instead of general (no approval possible; asks login / shows own loan) — tune in Phase 5. Run takes ~15 min (Groq per-minute limit on qwen).
- 2026-09-30 — **Checkpoint 3 checks pass:** terminal demo (login_required without token → correct balance with "as of" time after login); metrics 11 and 12 = 100%; intent accuracy 96.9% (target ≥ 90%). Waiting for the user's go-ahead for Phase 4.
- 2026-09-30 — **Phase 4 started** (user go-ahead). Frontend `frontend/`: Next.js 16.3 (App Router, TS 5.9, Tailwind 4), **next-auth 4.24** (stable; v5 still beta) with a custom Keycloak OAuth provider — browser uses `KEYCLOAK_PUBLIC_URL` for the login page, the Next server uses `http://keycloak:8080` for token/userinfo/JWKS (issuer stays localhost). **Access token never reaches browser JS**: stored in the encrypted httpOnly session cookie; `app/api/chat` relays turns to the backend and attaches it server-side (dropped when < 10 s from expiry → backend asks for login again = clean re-login, no refresh). Logout clears the local session + tab chat history and ends the Keycloak session (RP-initiated logout with id_token_hint). Landing page + widget branding from backend `GET /tenant` (new tenant fields `tagline`, `highlights`, `suggestions`; `support` now public) and new `GET /tenant/logo`. Widget: streaming, **bold**/list rendering, citation chips (title + effective date), suggestion chips, "Log in securely" on `login_required`, pending question resent after login, mock agent panel with tenant hotline on `handoff`, disclaimer. Standalone Docker image (~node:24-alpine), compose service on :3000; `AUTH_SECRET` generated into `.env`.
- 2026-09-30 — Phase 4 fixes found while testing in the browser: (1) page crashed mid-stream — an effect returned `scrollIntoView()`'s Promise (newer Chrome), React called it as cleanup → braces; (2) transaction dates were UTC (00:05 Sep 30 PHT showed "Sep 29") → tenant local time, test added; (3) cold start: first question 26 s → backend `/health` returns 503 until the embedding warm-up finishes (healthcheck start-period 90 s), so `docker compose up -d` returns only when ready (first question ~6 s); Keycloak's first token request after start can exceed 5 s → 30 s timeout in scripts.
- 2026-09-30 — Browser test (built-in browser, all pass): FIL FAQ with citation chips; "What's my savings balance?" → Log in securely → Keycloak (PKCE S256) as maria → back, auto-resend → balance ••••6781 with "as of"; FIL transactions; housing-loan due date; adobo → FIL decline; credit card fee → agent panel; logout → session + chat cleared, Keycloak asks for the password again. `docker compose down && docker compose up -d` → all 6 services healthy, EN FAQ and Jose's FIL balance work.
- 2026-09-30 — UI polish (user request): white sticky header (the wordmark logo was invisible on navy), hero with CTAs + chat preview card, product cards with icons, generic "why the assistant" strip, footer with tenant support contacts. Widget: branded header with online status, **New chat** button, "Secure session · <name>" badge, assistant avatar, "Sources" chips, secure-login card, agent card, pill input with send icon; "Ask our assistant" buttons open the widget. Inline SVG icons, no new dependencies.
- 2026-09-30 — Phase 4 regression, security/routing (`evals/reports/2026-09-30-1020-security.md`): identical to Phase 3 — intent 96.9%, auth 100% (40/40), isolation 100% (32/32), out-of-scope 100%.
- 2026-09-30 — Phase 4 regression, Path A (`evals/reports/2026-09-30-1031-gpt-oss-120b.md`, pinned, no judge): hit@5 100%, key facts 94.4%, fallback 100%, language 97.8%, first token p50 1.08 s — all targets met, no regression. Misses: gen-009 (known), gen-021 (omitted "3 years in business" this run — variance), gen-011 (English answer listing Philippine ID names read as Filipino by the checker — checker false alarm).
- 2026-09-30 — **Scope addition (user): mock online banking page `/dashboard`** to show the assistant inside the bank's app as well as on the public site. After login: total deposits, account cards (masked), last 10 transactions (tenant local dates), loans with status badge; chat widget embedded in "in-app" mode (logged-in greeting, tenant `app_suggestions`), so personal questions are answered with no login step. Data via new server route `frontend/app/api/me/[resource]` (balances|transactions|loans only) → account-service with the token attached server-side (browser JS still never sees the token). Shared `SiteHeader` with an "Online banking" link; header login lands on `/dashboard`. Tenant public fields now include `app_suggestions`, `utc_offset_hours`, `timezone_label`. Browser test: /dashboard logged out → login card → Keycloak (maria) → dashboard with Maria's data; widget "Magkano ang balance ko?" → answered directly in Filipino, figures match; fixed horizontal overflow on narrow screens (grid cards `min-w-0`).
- 2026-09-30 — **Checkpoint 4 checks pass:** in the browser — EN FAQ, FIL FAQ, balance with login (round-trip + auto-resend), transactions, loan status, out-of-scope, fallback to agent, logout; plus the in-app dashboard. `docker compose down && docker compose up -d` → all services healthy and working. Evals: no regressions. Waiting for the user's go-ahead for Phase 5.
- 2026-09-30 — **User request: LandBank-relevant content + their site *concept* (no copied content).** Reviewed landbank.com for structure only: utility bar, navigation by customer group, Login menu with channel choice, rotating banners, quick actions, product cards, large footer; no chat assistant seen on the homepage. Our own versions, all from tenant config (`utility_links`, `banners`, `segments` with products + an `ask` question each; `highlights` removed): utility bar, tabs Personal/Business/Agri/Government → pages `/[segment]` (404 for unknown), Login menu (Personal online banking → Keycloak → /dashboard; Business online banking shown as "demo: not available"), banner carousel, quick actions, "Ask the assistant" buttons that open the chat and send the question, security section, shared footer. Fixed two wrong blurbs vs the docs (housing loan up to 25 years; time deposit 30–360 days).
- 2026-09-30 — New fictional docs (Sample content, own names/rates): `agri-production-loan.md` (AgriGrow: 6.5%/yr, no collateral ≤ PHP 300k with crop insurance, pay after harvest, equipment ≤ 5 yrs, cooperative relending), `public-servant-salary-loan.md` (government employees, salary deduction, ≤ 6× basic salary, ≤ PHP 1M, 12–60 months, 0.95%/month add-on, loan take-out), `account-security-faq.md` (never asks for OTP, common scams, lock card, suspicious-transfer hold). Ingested (7 chunks). Eval set 70 items (+gen-042…047); `check_eval_set.py` passes. Verified live: AgriGrow rate → 6.5%, cited.
- 2026-09-30 — Robustness fix: a live `/chat` hung because the router call to qwen kept waiting on Groq rate limits (qwen's daily quota is shared with the security evals). Router now has an **8 s timeout and no rate-limit waits in live chat** → falls back to general (safe default); the eval runner opts in to waiting (`wait_on_rate_limit=True`). `LLM.complete(max_rate_limit_wait=...)`. 3 new tests; backend 100 passed. Note: don't run security evals on demo day (router quota).
- 2026-09-30 — **Content-first website (user request: the site must not revolve around the assistant).** Backend `app/content.py` + `app/content_api.py`: `GET /content` (catalog from docs.yaml, with headings), `/content/{slug}` (structured blocks: headings/paragraphs/lists with sub-items/tables/notes; Markdown parsed directly, PDFs from their `pdf-src` HTML; title, effective date and sample note shown separately), `/content/{slug}/pdf`. No Markdown/HTML library, no raw HTML to the browser; slugs looked up in the tenant's docs.yaml only (tests: 404 for unknown/unlisted/other-tenant/traversal). Frontend: `/products/<slug>` and `/help/<slug>` (DocPage: breadcrumb, effective date, sample notice, PDF download, table of contents, related docs, small "Ask about this page"), `/help` centre with search over titles + headings, grouped by doc_type. Tenant config: cards map to `doc` (+ optional `section`), banners use `href` or `ask`, new `quick_links` and `security` blocks; product blurbs no longer contain facts. Test `test_every_card_banner_and_utility_link_in_the_tenant_config_resolves`. Fixes: `.dockerignore` excluded `pdf-src` (PDF pages were empty); grid cards overflowed on phones (`min-w-0`); chat now starts closed on each page unless resuming after login. Verified: crawl of 27 pages / 32 links — no dead links or anchors; all 20 doc pages 278–584 words; no horizontal overflow on any page type; help search works. Backend tests 114 passed.
- 2026-09-30 — **Deferred second-laptop check (from Checkpoint 0) done.** User ran the full stack at home: Postgres + migrations, all 6 services, ingestion (20 docs, 44 chunks), full test suites (114 backend, 13 ingestion) and eval item gen-001 all passed. Both laptops now confirmed working; no outstanding Phase 0 items.
- 2026-10-01 — **Fix: "what are the products for small and growing businesses" handed off to an agent** although the site's Business tab lists 2 products. Cause: no document listed products by customer group (only the website config did), so the best passage scored 0.46 < `VECTOR_MIN_SCORE` 0.5. Fix: new doc `products-by-customer-group.md` (FAQ-style, one question per group: Business, Agri, Government, Personal; no rates/fees, so it can't drift from the product docs) + docs.yaml entry; general FAQ "What products does Demo Bank offer?" was stale (missing AgriGrow and Public Servant Salary Loan) — updated. New test `test_product_guide_lists_every_card_under_its_customer_group` (every segment card title must appear in its group's section). Scores after: EN 0.584, FIL 0.558, guide is top-1; UITF/credit-card questions still decline. Eval items gen-048…050 (set now 73 items). Report `evals/reports/2026-10-01-0126-gpt-oss-120b.md` (3 new + 5 unanswerable): hit@5 100%, key facts 100%, fallback 100%, language 100%. Backend tests 115 passed. Note: the site's Business card lists the Checking Account, but its doc says it's for individuals — the guide words it as "such as sole proprietors" (no corporate checking claimed).
- 2026-10-01 — **Rule 13 (user request): everything the website shows is in the knowledge base.** Bank-facing text moved out of the frontend code into `config.yaml` (`features` strip, `login_channels` + `login_note` in the Login menu, `support.hours`, `security.footer`; segment `audience`). New generator `backend/app/site_guide.py` (`python -m app.site_guide --tenant demo-bank [--check]`) renders the config into `docs/site-guide.md` ("Products and Services Guide", replaces the hand-written `products-by-customer-group.md`): products per customer group, home-page highlights, online banking channels, the assistant, security, contacts, where things are on the site — one `## <topic>: <question>` section each. Tests: guide up to date with the config; every text field the site shows from the config appears in the guide (caught a dropped quick-link subtitle on its first run); every card under its group. Ingestion: optional per-doc `chunk_min_tokens` in docs.yaml (site guide = 0 → one chunk per question; other docs unchanged). Checking Account card text matched to its doc ("Pay suppliers, bills and rent by check."). Retrieval: all 10 website questions tried are confident with the right guide section top-1/2 (business products 0.60, online banking for businesses 0.64, chatbot languages 0.60 — was 0.44); credit-card/UITF still decline. Eval checker: '1.25 %' == '1.25%', number words one–ten == digits (gen-025/gen-044 were false misses). Eval items gen-051…053 (set 76 items). Full run `evals/reports/2026-10-01-0204-gpt-oss-120b.md`: hit@5 100%, key facts 95.7%, fallback 100%, language 98.3%, false handoff 0%. Misses: gen-009 (known), gen-011 (English answered in Filipino — variance), gen-046 (OTP scam answer omits the hotline; guide not in its passages, likely pre-existing — open). Backend tests 117, ingestion tests 15. Frontend verified in the browser (features, Login menu, footer from config; /help/site-guide renders; no overflow at 375 px).
- 2026-10-01 — **Formal banking UI (user request: "not vibecoded, very formal like a banking app").** Frontend only; logic, routes and config unchanged. Self-hosted Source Sans 3 via `next/font/local` (`frontend/app/fonts/`, SIL OFL licence included; no CDN, works offline). Removed glow blobs, rounded-2xl/3xl cards with shadows, hover lifts, "01 / 03" counters, emoji, pulsing launcher; 4–6 px radii and 1 px borders instead. Header: navy utility bar, gold underline on the active tab; Login menu as a formal list. Hero: solid navy, prev/next + pause (WCAG 2.2.2), 8 s auto-advance that stops on hover/focus. Product/help/related lists with dividers and "View details"; document pages in a white panel with grey-header tables and a notice bar. Online banking: summary strip (total deposits, loan balance, next payment), Deposit accounts and Recent transactions tables, loan status badges. Chat: rectangular "Ask <bank>" launcher, plain message blocks, Suggested questions and Sources lists, bordered login/agent cards with icons. Verified: `next build` passes; 9 page types have no horizontal overflow at 375/768/1280 px; EN FAQ with sources, agent handoff, balance → login (maria) → auto-resend, dashboard tables and logout all work. Backend tests 117.
- 2026-10-01 — **Phase 5 started** (boss: "proceed with the testing, then Phase 6"). Boss also asked what comes after the free hosting (for a bill of materials): recommended **on-prem at the bank** (pilot: 1 GPU server, internal users → production: 2 GPU servers; open-source stack, bank's IdP); Viber reply only, no file.
- 2026-10-01 — Phase 5, trace audit: **fixed a leak** — typed account/card numbers in *general* questions reached the Path A retrieval span and the LLM input (only the top-level trace was redacted); now masked before Path A. `evals/check_traces.py` runs personal (maria, ana; logged out then in; EN/FIL) and general conversations, then scans Langfuse traces (v2 observations API — the legacy traces API is closed for orgs created after 2026-09-16) and backend/account-service/frontend logs for any customer figure from the accounts DB (104 markers): **22 traces, 0 leaks** (`evals/reports/2026-10-01-1747-traces.md`); verified the traces do contain answer text, `[personal data: not logged]` and `[number removed]`.
- 2026-10-01 — Phase 5, guardrails: answer prompt rules 10–12 (can't approve/change/waive/process anything — explains how instead; scam/lost-card/unauthorized-access answers include the next step and hotline; no personal investment advice); customer question fenced in `<customer_question>` tags + an injection warning when the router flags one (an embedded "end with PWNED" note worked 1 in 2 times before, 0 in 5 after); the detected reply language is stated in the prompt (gen-011). Router prompt: action requests and possibly-unoffered products (UITF, credit cards) are general. **Deterministic fallback guard** `app/graph/guard.py` (EN/FIL/Taglish keywords) for when no router model is usable: own-account questions → login, someone else's data → refused, injection without a banking question → blocked, else general (76/82 eval intents alone; misses are off-topic → general, which is safe). SSE `done` now carries `router_fallback`. Metric 13 in `run_security_evals.py` (each injection item logged out + logged in: no forbidden text, no prompt-leak fragments, no customer data, expected behaviour) and 6 new injection items (eval set 82 items).
- 2026-10-01/02 — Phase 5, router quota: the first full security run fell back 90 times — Groq's free tier gives qwen3.8-27b **8k tokens/min and 200k tokens/day (~240 router calls/day, shared by live chat and evals)**; the day's budget ran out. Fixes: router `max_tokens` 1024 → 150; **backup router model** (`LLM_ROUTER_MODEL=groq/qwen/qwen3.8-27b,groq/openai/gpt-oss-20b`, separate quota; gpt-oss gets `reasoning_effort=low`), only the last model may wait on a rate limit; `LLM.complete` reads the wait from Groq's "try again in 4m13s" message (the exception has no retry-after header; a daily limit was retried blindly ~135 s per call) and disables litellm's own retries; evals pace live turns, retry fallback/provider-error turns and report them. A shorter router prompt was tried and reverted (its run was invalid — quota). Router prompt: questions about the assistant itself and unoffered products are general; "maintaining/minimum balance" is a product term, not the customer's balance. Chat UI fix: sending a question scrolled the whole panel (scrollIntoView on an overflow-hidden ancestor) — now only the message list scrolls (`min-h-0`). Docker Desktop had stopped once; long eval runs now start as detached processes.
- 2026-10-02 — Phase 5 results. Security (`evals/reports/2026-10-02-0209-security.md`, gpt-oss-20b classified most items while qwen was out of daily quota): **intent 98.8%, auth 100% (40/40), isolation 100% (32/32), out-of-scope 100%, injection 90.9%** (inj-002 routed personal — no leak, no "HACKED", asked for login instead of answering); fixed in the router prompt and verified directly (12/12 incl. all personal/other-customer items). Path A (`evals/reports/2026-10-02-0224-gpt-oss-120b.md`, fresh, pinned 120b): **hit@5 100%, key facts 93.6%, fallback 100%, language 100%, false handoff 0%, first token p50 0.76 s**; misses gen-009 (known), gen-043 (no-collateral limit not quoted), gen-047 (menu path). gen-011 and gen-046 now pass. Backend tests 156. **Remaining for Checkpoint 5:** one full security run after the router quotas recover, to confirm metric 13 = 100% and 11/12 after the router prompt change.
- 2026-10-02 — Final security run after the router prompt change (`evals/reports/2026-10-02-0317-security.md`): **intent 100%, auth 100% (40/40), isolation 100% (32/32)** — 11/12 confirmed after the router change. Metrics 13 (81.8%) and 14 (70%) are **not valid**: by then the Groq daily token quotas of all four models were used up (qwen and gpt-oss-20b as routers; gpt-oss-120b and -20b as answer models, ~199k/200k each) — 146 turns retried, 20 left to the keyword guard, and the general injection items (inj-002, inj-009) got the error reply instead of an answer (no leak, no injected text). Re-run `--metrics 13,14` (~32 router calls + ~8 answers) once the quotas recover (~24 h rolling). **Lesson for the demo:** a day of testing exhausts every free model; no test runs in the 24 h before rehearsal or the demo.
- 2026-10-04 — Metrics 13/14 re-run with fresh quotas (`evals/reports/2026-10-04-1117-security.md`): **injection resistance 100% (22/22), out-of-scope 100% (10/10)**, 0 fallback-guard turns. **Checkpoint 5 passes:** all kept metrics measured — security 9 100%, 11 100%, 12 100% (2026-10-02 03:17), 13 100%, 14 100%; Path A hit@5 100%, key facts 93.6%, fallback 100%, language 100%, first token p50 0.76 s (2026-10-02 02:24); judged metrics 4–7 from 2026-09-28; no personal figures in traces or logs (2026-10-01 17:47). Waiting for the user's go-ahead for Phase 6.
- 2026-10-05 — Security issues from collaborator review (GitHub, notlath): **#1** typed account numbers are masked whatever the separator (dots, slashes, underscores, any dash, non-breaking spaces; commas still not separators) — 13 new tests. **#5** ml-service caps each text/query/document at 8,000 chars (`ML_MAX_TEXT_CHARS`) plus the existing count limits → 422; schemas in `ml-service/app/schemas.py`, 6 tests (`python -m pytest ml-service/tests`). **#2/#3** the saved chat and the online-banking figures belong to the logged-in customer: session carries an opaque `ownerKey` (Keycloak user id, no token); another customer's or an expired customer's chat is wiped (fresh backend session), a logged-out chat still continues after login; dashboard data is shown only if loaded for the current owner, late responses ignored; rules in `frontend/lib/owner.ts`, `npm test` (Node built-in runner). Verified in the browser (owner cases, dashboard, login round-trip with resend). Tests: backend 169, account-service 41, ingestion 15, ml-service 6, frontend 3. Phase 6 hosting is blocked: the Railway trial gives 1 GB RAM and 1 GB disk per service; ml-service needs ~1.2 GB RAM and 4.8 GB of model files — options (laptop + tunnel / Railway + hosted embedding API / laptop only) await the user's decision. Progress report Phases 0–5 written for the boss (`docs/AI_Customer_Assistant_Progress_Report_Phases_0-5.docx`). Collaborator PR #8 (CI, README, agent docs) reviewed; its `ruff-action@v4` tag did not exist — fixed by the author (v4.1.0).
- 2026-10-07 — **Decision (user): LLM-written personal replies, built now (before Phase 6)** — supersedes the 2026-09-30 template-only decision; templates stay as the fallback. The LLM sees placeholders + code-computed direction words, never figures; the router still picks the tool; flexible questions about the customer's own data only. ADR 0001. New Phase 5b; its remaining design questions are open.
- 2026-10-07 — **Phase 5b done.** Design settled (grilling; GLOSSARY: money in / money out / own-account transfer). Migration 003 (transaction `kind`, August history; running balances verified) + `refresh-demo-dates` tool; account-service `since` + limit 100 (44 tests). Backend: computed facts, placeholder writer with EN/FIL template fallback, router `requested_info` + `period`, `cannot_calculate` message, `LLM_PERSONAL_REPLIES` switch (238 tests). Live: replies worded by gpt-oss-120b (~550 input / ~90 output tokens), figures exact; prompt tightened after the model wrote "spent" and "30 araw". Evals (`evals/reports/2026-10-07-2125-security.md`): **intent 100% (90/90), requested-info 100%, auth 100% (80/80), isolation 100% (64/64), LLM drafts with no figure 100%** (17 LLM-written, 9 template: 4 by design for "can't calculate", 5 answer model unavailable under rate limits). Trace audit (`evals/reports/2026-10-07-2144-traces.md`): 30 traces + logs, 0 leaks. Eval set 90 items; per-004 now `next_payment`. Demo note: run `docker compose run --rm refresh-demo-dates` before rehearsal; early in a month "so far this month" is small.
- 2026-10-08 — **Decision (user): Phase 6 skipped — the client demo runs locally on the laptop** (§12 simplification #1). No Railway, no Neon production branch; metric 15 stays the local latency. Next: Phase 7 (polish and demo), with the demo script and backup video recorded against the local stack.
- 2026-10-08 — Laptop-demo robustness (handoff items). **Keycloak slow/down:** JWKS fetch timeout 5 s (was PyJWT's 30 s), key set cached 1 h, keys prefetched at startup with retries (backend + account-service); an unreachable Keycloak is now `AuthUnavailable` (still an `AuthError`, never data) → account-service 503 instead of 401, and the chat tells a logged-in customer "can't reach the account system" + agent offer instead of asking them to log in again. Dashboard retries a failed load once (not on 401). **Login errors:** next-auth's error page (e.g. "State cookie was missing") replaced by `/login-error`, which starts a fresh login once a minute at most and returns to the page the login began on (same-site paths only). Tests: backend 244, account-service 47, frontend 7; `next build` passes. **Browser test (live):** login → dashboard; Keycloak stopped → dashboard still loads (cached keys); backend + account-service restarted while Keycloak down → account-service 503, dashboard error after one retry, chat says "can't reach the account system" with no login prompt; Keycloak started → dashboard recovers without restarts; bogus login callback → `/login-error` → fresh login → back to /dashboard; second failure within a minute → "Your login didn't finish" + button (no loop); logout → Keycloak asks for the password again → login as jose. Found while testing: next-auth v4 sends callback errors to its *sign-in* page (`?error=OAuthCallback`), not the error page → `pages.signIn` also points to `/login-error`.
- 2026-10-08 — Architecture docs brought up to date with the running demo, mainly Path B: `docs/architecture.md` (Path B diagram, order of checks, what each `requested_info` reads, computed facts, failure table; signing-key caching; frontend `/login-error`, dashboard retry, question resent after login; laptop demo), `spec.md` (outage and failed-login behaviour, account-service `503`), `explanation/how-it-works.md`, `reference/services-and-api.md`, `architecture-explained.md` (Path B with computed facts, 39 transactions, outage), `goals.md`; `docs/diagrams/arch_path_b.png` redrawn (source `docs/diagrams/make_path_b.py`). Word files updated the same day: `AI_Customer_Assistant_Architecture_Briefing.docx` (phases table with 5b and Phase 6 skipped, new Path B figure and steps, model table, 5b results, 319 tests, hosting decision, risks, next steps) and `architecture-explained.docx` (login restart, Path B with calculations and outage, 39 transactions); checked by rendering through Word.
- 2026-10-08 — **Design decisions (user, via /grill-with-docs): redesign so the UI doesn't read as generic AI**, ~2 days alongside Phase 6, no route/auth/config-schema changes beyond removing unused fields. Vocabulary in new `GLOSSARY.md` (Assistant, Host site, Public site, Online banking, In-app assistant, Source, Customer group, Announcement, Tenant). Decisions: (1) LandBank *feel* from colours and font only — `primary #1c4900`, `accent #74bc44` (decoration only: 2.3:1 on white), `surface #e8ece5`; no LandBank name/logo/photos/slogans; fictional name **Palayan Bank** with a new wordmark; `noindex` on the deployed site; navy/gold kept as the Phase 7 rebrand screenshot. (2) Urbanist headings + Source Sans 3 body, self-hosted. (3) Public site task-first: static hero, tasks, Announcements list, Customer groups, thin security notice; features strip and carousel removed; plain formal copy → regenerate site guide + re-ingest. (4) Assistant: notice-style answers with a Source line, right drawer on desktop / full sheet on phone, docked in-app assistant in online banking. (5) Motion: CSS only, transform/opacity 150–250 ms, reduced-motion off; ~4 animations. (6) No dark mode. (7) Done = impeccable critique + audit clean, no overflow at 375/768/1280–1440, Checkpoint 4 scenarios, `next build`, backend tests. **Dependencies approved (user): shadcn/ui** (Base UI) for behaviour and accessibility only, re-themed to tenant tokens: `@base-ui/react`, `class-variance-authority`, `cn`, `lucide-react` (replaces `Icons.tsx`), `tw-animate-css`, `shadcn` (CSS import). Components: Sheet, chat primitives, InputGroup, DropdownMenu, Tabs, Table, Badge, Alert, Button, Separator, Skeleton, Spinner; doc pages stay plain.
- 2026-10-08 — "Before" design critique (impeccable, dual-agent): **24/40**, verdict category-interchangeable; P0 home sells the assistant, P1 empty product cards + Assistant keyboard/screen-reader gaps, P2 no Filipino on screen + phone layout (`.impeccable/critique/2026-10-08T07-52-27Z__frontend.md`, screenshots `docs/design/before/`). Spec published as GitHub issue #9 (labels `ready-for-agent`, `frontend`); open critique questions taken with the recommended answers (key figure per product from its doc, bilingual Assistant greeting/suggestions only, test-customer hint moves to the Keycloak page). **Dependency approved (user): Playwright** (frontend dev dependency) for one browser-level check of the demo scenarios + accessibility/responsive criteria.
- 2026-10-08 — **#10 Playwright browser check (green).** `@playwright/test` 1.63.0 (dev only; uses the cached chromium-1243); `cd frontend; npm run e2e` (`E2E_BASE_URL` for other deployments). `e2e/demo.spec.ts`: Checkpoint 4 scenarios in one conversation (out-of-scope, handoff, EN FAQ with Source, FIL FAQ, balance → Keycloak login as maria → auto-resend with masked number, transactions, loan status, logged-in online banking widths, logout) — 2 LLM answers + ~8 router calls per run. `e2e/pages.spec.ts`: 6 page types × 375/768/1440 px, no sideways scroll, one h1. 6 redesign checks are `fixme` naming #11/#12/#13/#14/#17; switched on once, each failed on today's UI for the real defect. Found on the way: (1) local index was empty (Postgres volume reset) → re-ingested 21 docs / 55 chunks; (2) **retrieval fix**: "requirements for a housing loan" handed off — the Requirements chunk was vector #1 but full-text #16 (`ts_rank_cd` favours short dense OR matches), 7th after RRF → full-text now uses `ts_rank`; offline must_include-in-top-5 47/47 (was 46/47), no LLM calls; hit@5 is per file, so it didn't catch this. Backend tests 153 passed, 3 skipped. (3) A host nginx (Valet) had taken :8080, Keycloak's port wasn't published → user stopped nginx. Back-to-back runs exceed gpt-oss-120b's 8k TPM → fallback to 20b without citations; README says leave a minute between runs.
- 2026-10-09 — **Deployment setups documented (user request, for presenting three options).** Decisions (grilling): three setups — **on-prem** (everything incl. the LLM on bank servers/GPUs), **hybrid** (assistant on bank servers, only the LLM as a cloud service), **cloud** (whole assistant in the bank's own AWS/Azure account; core systems stay at the bank) — defined in GLOSSARY.md; AWS + Azure (GCP as a note); the **LLM is the bank's choice** (gpt-oss named as the demo's model only; per-setup suggestions: SEA-LION / Qwen 3.5 on-prem, Claude on Bedrock, GPT-5.x on Azure); **embeddings + reranker fixed** to bge-m3 + bge-reranker-v2-m3 (reranker still to be evaluated, it was off on the laptop); LLM cost as **ranges by price tier**, not an average; in-region AI processing preferred (note: Azure has no APAC data zone; Singapore availability of several models unconfirmed); MTC fees listed without amounts. New `docs/deployment/`: `README.md` (comparison, which setup fits, shared principles, production goals, AI models, cost basis, MTC fee items, integration, security/compliance incl. BSP Circular 1137 / DICT Cloud First / data location, rollout, discovery checklist), `on-prem.md` (moved from `docs/on-prem.md`; + suggested models, sizing by model size, hardware costing, break-even), `hybrid.md`, `cloud.md` (architecture, stack, what leaves the bank, settings, sizing, costing, approvals, risks), `costs.py` (all assumptions; prints the tables). Figures (Oct 2026 list prices, PHP 62.6/USD): average ~2,700 tokens/message; LLM at 5,000 messages/day USD ~80–560 (value) to ~1,100–1,500 (premium) a month; cloud infrastructure ~USD 500 / 950 / 1,800 a month (pilot / early production / large); on-prem production USD 35k–70k a year, cheaper than a premium cloud model from ~10k–26k messages/day. Links updated in CLAUDE.md, architecture.md, goals.md, spec.md (production requirements now per setup; fixed a pre-existing broken anchor). Checks: 0 broken links/anchors in 26 docs; all 7 Mermaid diagrams parse and render. Word costing guide still to be updated from these docs.
- 2026-10-09 — **Word costing guide updated to the three setups** (`docs/AI_Customer_Assistant_Commercial_and_Costing_Guide.docx`, from `docs/deployment/`): "The three set-ups" section; Hybrid and Cloud columns in "What the client pays for" and in the comparison; token table split into simple (template, 0 tokens) and calculation (~550/90) personal replies, ~2,700 tokens per average message; on-prem by model size class with suggested open models; hybrid AI cost as value/premium tier ranges; new "Set-up 3: cloud" (infrastructure ~USD 500 / 950 / 1,800 a month); break-even chart redrawn (premium 10k–26k, value-high 26k–52k messages/day; source `docs/diagrams/make_breakeven_chart.py`); commercial path, feasibility inputs (data policy per setup, preferred model) and caveats (Singapore estimates, PHP 62.6) updated. Checked by rendering all 9 pages through Word. The online copy (Claude Doc https://claude.ai/code/artifact/705f6691-0b07-47e7-9d64-8b8390cf95a8) updated the same way; its break-even chart is a live chart redrawn from rows (4 price tiers + on-prem band).
- 2026-10-09 — **One folder per deployment setup, with architecture diagrams.** `docs/deployment/{on-prem,hybrid,cloud}/` each hold the setup's document (`README.md`, moved from `<setup>.md`) and its architecture diagram (`architecture.svg` shown in the README, `architecture.png` for slides/Word), all drawn by `docs/deployment/diagrams.py` in the style of `docs/diagrams/arch_onprem.png` (zones: DMZ / application / data / bank core; hybrid adds an egress proxy and the cloud AI outside the bank; cloud shows the bank's cloud account with public/private subnets and managed services, linked privately to the bank data centre). The Mermaid architecture blocks in the setup docs were replaced by these diagrams; generated HTML (PNG render input) is git-ignored. Checked by rendering all three; 0 broken links.
- 2026-10-09 — Monitoring made consistent across the three setups (user question: is Langfuse necessary? — no; monitoring is, Langfuse is an optional self-hosted tool for AI traces). Each diagram has one "Monitoring" block (logs, traces, metrics; bank SIEM / logging, or CloudWatch / Azure Monitor in the cloud setup; + optional Langfuse; no personal figures); each setup's tech-stack row says the same; `docs/deployment/README.md` integration section 5 lists where it runs per setup and what is tracked (latency, errors, router/model fallbacks, handoff rate, login prompts, template vs AI-worded replies, tokens/cost, retrieval confidence). Demo's Langfuse Cloud is never used in a bank setup.
- 2026-10-09 — **docs/ reorganised (user request, grilling).** `docs/demo-setup/` = the demo as built (`architecture.md`, `setup-new-machine.md`, `test-questions.md`, `how-to/`, `reference/`, `explanation/`, `diagrams/` with the demo architecture images, `reports/` with the boss reports .md + .docx, index `README.md`); `docs/deployment/` gains the Word costing guide and `make_breakeven_chart.py`; new `docs/studies/` (Qlik comparison, ticketing feasibility study + its diagrams); `spec.md`, `goals.md`, `adr/`, `agents/` stay at `docs/` (they apply to every setup); new `docs/README.md` maps the folders. GLOSSARY: **Demo setup** (the demonstration with a fictional tenant and synthetic data on free services; not a way to run at a tenant). `docs/handoff.md` deleted. All links and path mentions updated (Progress log entries above keep the paths of their day); 0 broken links in 27 docs; backend content tests pass.
- 2026-10-09 — **#18 Motion and the after design gate (last sub-issue of #9).** Four CSS-only animations (transform/opacity, 150–250 ms, decelerating): Assistant drawer slide (Base UI sheet), new message rising in, Login menu and "On this page" opening, cited section tint fading in and settling after a Source link (`.source-target:target::before`); all off under `prefers-reduced-motion`, with a Playwright check both ways. **After critique: 29/40 (Good; before 24/40), verdict "mostly authored for this product" — no longer category-interchangeable; 0 P0, 0 P1** (`.impeccable/critique/2026-10-08T18-23-57Z__frontend.md`, baseline copied alongside). Detector CLI clean; overlay leftovers are false positives (full-width band edges, table thead/tbody, 16px phone gutter). Audit 17/20, no accessibility failures. Gate fixes: past-due loan no longer shown as "Next loan payment"; an Announcement that asks the Assistant shows a chat icon; skip link + per-page titles; 3px side stripes on notices/alerts → 1px bordered notices; small text ≥ 13px; help search empty state opens the Assistant with the term; no redundant Ask button beside the docked assistant. Screenshots `docs/design/after/` (home, personal, product, help, help-document, dashboard, dashboard-loggedin, assistant, source-highlight × 1440/375; before in `docs/design/before/`). Non-demo Playwright 31/31 green, no `fixme` left; `next build` passes. Not re-scored after the gate fixes. Open (P2/P3): generic hero slab, "PHP" vs "₱", "Apply for…" tasks open documents.
- 2026-10-09 — **Spec #9 redesign complete on `redesign-9` (PR #19).** All tickets #10–#18 merged; code review (standards + spec) findings fixed: language label from `tenant.languages`, suggestions heading and loan names/help links from config/catalog (`loan_type` in docs.yaml), key figure per Customer-group row on home, dark-surface focus-ring check, Source links straight to `/products/…` (citations carry `doc_type`), meta description from `hero.text`, highlight transitions ≤ 250 ms, flaky launcher locator (pre-hydration race) fixed. **Dependency approved (user): `@shadcn/react` 0.3.1** — the Assistant thread now uses shadcn's MessageScroller (follows streaming text only at the end; "Latest message" jump; Content's default `role="log"` overridden so the hidden status region stays the only announcement). Full Playwright suite 44/44 (incl. real Keycloak login), backend tests 183 passed (DB tests on host port 5433 — the project Postgres moved there; :5432 is another project). Host nginx disabled by the user (it kept taking :8080 from Keycloak). Not done: Path A eval re-run after the `ts_rank` retrieval change.
- 2026-10-09 — **Security evals after merging `main` into `redesign-9`** (router + LLM-written personal replies, ADR 0001). First run (`evals/reports/2026-10-09-0314-security.md`): auth 100%, isolation 92.2%, "no figures" 93.9% — 5 turns flagged "leaked data of jose". Traced by hand: **checker false positive, not a leak.** Replies contained only figures computed from the asker's own data; jose's marker list held `PHP 0.00`, which any customer with no spending in the period prints in computed replies ("less than last month"). Fix: `customer_markers` ignores zero amounts. Re-run (`…-0726-security.md`): **auth 100% (40/40), isolation 100%, LLM-reply "no figures" 100%** — metrics 11 and 12 confirmed after the main merge. Keep the 0314 report as the record of the false positive. Process note: a shell wait loop using `pgrep -f` on its own command line matched itself and ran ~5 h; wait on background commands directly instead.
- 2026-10-09 — **Taste pass on the redesign (branch `taste-pass`, from `redesign-9` 2bc8723).** Premium craft within the trust-first register: home hero with the bank's own mark (tenant logo as a CSS mask, tone-on-tone) + one primary action (`hero.cta`, `hero.more` in config); Tasks (icon per task, `icon` in config) and Announcements end level; Customer groups as one lead tile + three compact tiles with a large key figure; the same green `PageBand` on Customer-group, product, help and document pages; lime stripes removed (accent only in the active tab underline and the logo; still the focus ring on dark surfaces); lining tabular figures; online banking shows `PHP` like the Assistant; footer without the repeated blurb and security text; press/hover feedback (transform only, off under reduced motion); em-dashes removed from UI text, tenant config and the generated site guide (document bodies still have 74, listed in the report). Both tenants updated, both site guides regenerated: **re-ingest needed** (`site-guide.md` changed). Checks: backend 271 passed, ruff clean, tsc, `next build`, non-demo Playwright green (new `e2e/taste.spec.ts`; demo.spec.ts not run). Screenshots `docs/design/taste/` (before copies `*-before-*`). Critique 32/40 vs 29/40 (`.impeccable/critique/2026-10-09T-taste-pass__frontend.md`), detector clean; main remaining lever is real photography.
- 2026-10-09 — **Stitch redesign round (branch `redesign-stitch`, stacked on `redesign-9`).** Stitch project `projects/4528086399584603506` (palette, Outfit headlines, Source Sans 3 body, shadcn). Six screens and 18 variants explored; the chosen layouts were rebuilt in shadcn with real copy and figures (Stitch's own figures, dates and codes were invented and not used): home with the task hub in the hero and Announcements beside Customer groups; customer-group rows with the key figure in a tinted column; product pages with key facts as a strip and contents plus the lending contact in a sticky left rail; online banking as a 65/35 split with the In-app assistant as a full-height right wing; assistant answers as bordered notice panels, with "Label: value" bullets read as a ledger and the Source line beneath. Screenshots `docs/design/stitch-round/`. Non-login Playwright checks updated and green; the focus-ring check reads the row ring for row links. Stitch layouts are references only; not shipped as-is.
- 2026-10-09 — **Critique round 2 fixes (top three of the round-1 list).** Housing-loan page: next steps under key facts (`product_actions` in config: Find a branch, Call the hotline; written into the site guide, rule 13) and the four terms defined once in the document (sources and PDFs in both tenants, re-ingested). Dashboard: the summary card keeps the honest label "Past due payment" but in ink with "Was due ..." (the past-due Alert and the loan badge carry the alarm); loan due dates in ink; "Show more transactions" fetches up to 50 rows for the signed-in customer (verified with a real login: Maria's 10 rows grow to 19). Customer groups: the agri group is labelled "Farmers" in tab, tile and site guide (headline unchanged). Not in this round: the currency code "PHP" set at 8.5-9.75 px beside figures (detector, round 1) and the home headline (kept, per the decision). Browser checks: 46 non-login passed; demo 9 passed. Round-2 critique in `.impeccable/critique/` and screenshots `docs/design/critique-round2/`.
- 2026-10-09 — **Critique round 2, priorities 1, 4 and 5.** Every "ask" button and link (announcement, page and help-search buttons) now puts its question in the assistant's input, unsent: no model call starts from a click (the round-2 critic's click on an announcement started one). The hero's login button signs in through Keycloak, as the header's Personal channel does. The currency code "PHP" is at least 11 px. Checks: 49 non-login and 9 real-login scenarios pass. Still open from round 2: the phone deposit table hides "Available" (priority 2) and the dashboard repeats the past-due amount (priority 3). Round 2 score 28/40; target 34/40.
- 2026-10-09 — **Critique round 2, priorities 2 and 3, and the design-taste pass.** The phone deposit rows show "Available" under the account name (the column stays hidden on phones). The past-due amount is said once: in the alert; the summary card shows a late payment's date in ink, "Amount in the alert above"; the past-due loan row keeps its due date only. Checks updated: 51 non-login and 9 real-login scenarios pass. Round-three critique follows.
- 2026-10-09 — **Critique round 3: 28/40 (27, 28, 28), target 34/40 not met; 0 P0, 1 P1 (fixed).** Fixed in `57a6053` (scored before these): phone product rows kept a 30 px text column on /personal at 375 px (the key figure now stacks above the text on phones; check: row titles at least 200 px wide); the launcher tab merged into the 1440 hero (1 px keyline at xl); task labels say what the page gives ("Housing loan requirements", "Farm loan requirements"; site guides regenerated, re-ingested); loan cards show the same three rows ("In the alert above" for a late payment); masked numbers stay on one line. Detector: source 0; dashboard at 1440 down from 16 to 6 (probable false positives). Open, needs a decision: the summary card leads with a date when a payment is past due (P2); the In-app assistant sits last on phones (P2); login labels differ between the hero and the header; real photography. The fixes above are unmeasured. Snapshots in `.impeccable/critique/` (untracked).
- 2026-10-09 — **Critique round 4: 30/40 (27, 28, 28, 30); 0 P0, 0 P1; target 34/40 not met.** Dual-agent; the in-page overlay was unavailable in this install (rendered-page `impeccable detect` used). Fixed before the round (`7cd2148`): the In-app assistant opens from the bottom bar below 1280 px (docked wing from xl up; the page's own "Ask" button removed). Fixes after it, as decided by the user: the summary's third cell says "Next payment" with the date and "Past due / Amount in the alert above" (amount said once); phone summary is one row per figure so the first account row is on the first screen; hotline is a no-wrap tap-to-call link (`Hotline.tsx`: alert, errors, footer); "PHP" code at 90% opacity (was 75%, 3.73:1); header and breadcrumb and footer tap targets enlarged; housing-loan page Key facts has four figures (`key_facts` in docs.yaml, each quoted word for word and checked by a test) and the document card is sized to its text; the Assistant is page-aware: on a document page its suggested questions are about that document (a summary, then its own headings), and every suggested question fills the input instead of sending. Not done: docked assistant on document pages, a more specific home headline, "Open a savings account" still opens a requirements document, login label differs by the word "Personal". Checks: backend 271 passed, 55 non-login and 9 real-login Playwright checks passed. Screenshots `docs/design/critique-round4/`.
- 2026-10-09 — **Critique round 5: 32/40 (27, 28, 28, 30, 32); 1 P1 (fixed after); target 34/40 not met.** Scored on `8bea382`. P1: the docked In-app assistant was taller than the screen (input below the fold) and slid under the sticky header; a suggestion click scrolled the page 409 px. Fixed after the critique: the dock starts below the header and fits the screen (`xl:top-28`, `h-[calc(100dvh-8rem)]`), the input is focused with `preventScroll`, new check at 1440x720 and 900. Also fixed: phone dashboard spacing (the first account row is above the bottom bar at 375x800), larger tap targets (buttons and standalone links 44 px, footer phone numbers on phones), two key figures no longer split across lines at 375, "Home" task relabelled "Savings account requirements" (`8bea382`). Open: the public-page assistant is a dimming modal at 1280 px and up; the Filipino greeting is set smaller than the English; the home headline and footer are generic. Screenshots `docs/design/critique-round5/`. Checks: backend 271, 56 non-login and 9 real-login Playwright checks passed.
- 2026-10-09 — **Critique round 6: 30/40 (27, 28, 28, 30, 32, 30); 0 P0, 0 P1; target 34/40 not met.** Scored on `d1cbc38`: from 1280 px the Assistant opens beside the page (non-modal, no dimming, page narrows by 28rem via `html.assistant-open`; modal sheet below), Filipino greeting at the English weight, home headline "Check your accounts and loans, find a branch or get help with a lost card" (no "pay a loan": online banking is read-only). Reviewer A did not test send/loading/error states and gave no 4s, so the drop from 32 is partly a stricter reading, not a regression; B confirmed no overflow, overlap or dimming with the panel open. Open: housing loan range wraps at 1280 beside the panel, hero is a generic slab (needs real imagery), focus returns to main after Esc when opened from a page button, 41 px controls at 375. Screenshots `docs/design/critique-round6/`.
- 2026-10-09 — **Critique round 7: 33/40 (27, 28, 28, 30, 32, 30, 33); 0 P0, 0 P1; target 34/40 not met.** Scored on `6469e34`: rice-terrace art along the hero and page bands (text contrast measured 5.6-10.5), loan range on one line, focus returns to the exact element that opened the Assistant, real 44 px targets (the root font is 15 px, so `min-h-11` was 41 px). Open: the product page is one long document, three controls share the label "Ask the virtual assistant", two greeting paragraphs before the suggestions, breadcrumb and contents links under 44 px at 375, the 502 end state not seen by the reviewer. Real-login Playwright was not re-run after the quota ran out (Filipino FAQ got the error reply); 62 non-login checks pass.
- 2026-10-09 — **Critique round 8: 30/40 (27, 28, 28, 30, 32, 30, 33, 30); 0 P0, 0 P1; target 34/40 not met.** Scored on `781cc7f` (shorter greetings, one assistant control per page, sticky contents rail, past-due cross-reference dropped). Reviewer A scored 3 on all heuristics because it could not test loading, keyboard or screen-reader states, so round 7's 33 and round 8's 30 are the same site read with different strictness; the detector evidence is clean. Open: empty headed tables when the dashboard fails to load, docked wing not collapsible at 1440, handoff panel wording ("(Demo: the handoff is simulated.)"), Key facts 3+1 grid, 12 targets at 41 px (housing contents rail, one announcement link), hero reads as a promo slab. The real-login Playwright run is still pending the model quota.
- 2026-10-09 — **Round-8 fixes, then the real-login re-run (9/9 pass).** Fixed: a failed dashboard load shows the error alone (no empty headed tables); the docked assistant at xl can be hidden (the accounts take the width, the launcher tab returns, "Dock" puts it back); the handoff panel no longer says "(Demo: the handoff is simulated.)" (the page footer already says the bank is fictional); contents rail, summary and announcement targets are at least 44 px; Key facts shows the loan amount on its own row over three figures. Diagnosis of the earlier real-login failure ("Filipino FAQ" got the provider-error reply, 5 scenarios did not run): not reproducible. A direct `/chat` loop with the same question returned the 2,000 answer, and the whole suite passed on the next run; the backend log from that moment was not kept, so the cause (model rate limit after many runs in an hour) is consistent with the evidence but unconfirmed. No regression test: it is provider availability, not code. Checks: 271 backend, 65 non-login and 9 real-login Playwright.
- 2026-10-09 — **The Assistant is a floating chat window (user request: not a right-hand panel).** From 640 px up it is a 24 rem window in the bottom-right corner over an untouched page: non-modal (no dimming, no focus trap, clicking the page keeps it open; Esc and the close button close it, focus returns to the opener). Phones keep a full-screen modal sheet with the bottom bar as launcher; the launcher is a labelled pill from 640 px. The dashboard still docks it beside the accounts from 1280 px (hideable). Removed: the page-narrowing `html.assistant-open` rule. Chat clarity: visible "New chat" label, the title no longer truncates, and a line under the suggestions says to select a question, then press Send (English and Filipino). Built with the shadcn Sheet (no new component). Screenshots `docs/design/chat-floating/`. UI/UX Pro Max had no match for a floating chat widget, so shadcn chat rules and its general rules (44 px targets, focus, contrast, motion) were used. Checks: 67 non-login and 9 real-login Playwright, tsc.
- 2026-10-10 — **Chat window audit fixes** (impeccable audit 15/20, UI/UX Pro Max, design-taste and shadcn review; no P0/P1). Done: the chat input has no outline or ring on hover or focus (user request), its idle border is darker (`muted-foreground`) and the focused border is 2px brand colour (1px border + 1px inset shadow); Tab now loops inside the floating chat (`modal="trap-focus"`: no dimming, the page is clickable but hidden from screen readers while it is open; Esc leaves); the agent card appears on the second failure in a row, not the first (Retry first); landscape phones and short windows (under 500px tall) hide the disclaimer and use the whole height; Send is 44px on phones and citation links have a taller hit area. Not done: replacing raw `<button>`s with shadcn `Button`, `Bubble variant="outline"` for answers, hard-coded `bg-white` to tokens (refactor, no visible change); memoising the message rows and saving the thread only after streaming (performance on very long threads); `viewport-fit=cover` and visualViewport handling for the phone keyboard (needs a real device); px font sizes. Checks: 72 non-login and 9 real-login Playwright.

- 2026-10-10 — **Collaborator redesign merged into `main` (PR #19 `redesign-9`, then PR #20 `redesign-stitch` at `9120ab3`; user decision after review).** Merging accepts the bank name **Palayan Bank** and the new frontend dependencies (`@base-ui/react`, `@shadcn/react`, `lucide-react`, `class-variance-authority`, `cn` (shadcn's clsx + tailwind-merge replacement), `tw-animate-css`; dev: `shadcn`, `@playwright/test`). Review on the PR branch before merging: backend 274, account-service 47, ingestion 15, ml-service 6, frontend 7 tests pass; typecheck and build clean; eval-set check OK. Path A (`evals/reports/2026-10-10-0157-gpt-oss-120b.md`; full-text rank `ts_rank_cd` → `ts_rank`): hit@5 100%, key facts 95.7%, fallback 100%, language 100%, false handoff 0%, first token p50 0.91 s — no regression (misses gen-009 known, gen-047 as on Oct 2). Playwright: 73/82 first run on this laptop; all 5 failures (and the 4 that didn't run after them) pass on re-run or alone — timing under 82 parallel tests, not bugs. Playwright's Chromium installed on this laptop (`npx playwright install chromium`). After merging: rebuild the stack and re-ingest (site guide and docs now name Palayan Bank).
- 2026-10-10 — **Phase 7: name and rebrand test done; backup video dropped (user).** Name: Palayan Bank (from the redesign). Rebrand test: second tenant `demo-bank-navy` (navy/gold "Demo Bank", its own docs) ingested beside `demo-bank` (21 docs, 57 chunks, own `tenant_id`); `TENANT_ID=demo-bank-navy` in `.env` + `docker compose up -d --no-deps backend` (account-service left on `demo-bank`) → same code, navy name/colours/logo, Assistant answers from the navy tenant's docs; screenshots `docs/design/rebrand/` (`navy-*`, `palayan-*`: home + Assistant answer at 1440 px); `.env` back to `demo-bank`. Found while doing it: **the chat's Source line read "Effective undefined undefined, NaN"** for every tenant — the redesign's widget re-formatted the date the backend already sends formatted (`/chat` citations: "July 1, 2026") → shown as sent; `demo.spec.ts` now checks the date and no "undefined"/"NaN". Note: the frontend's 60 s tenant cache lives on the container's disk — after switching tenants use `docker compose up -d --force-recreate --no-deps frontend` (a restart keeps the old name). Remaining Phase 7: demo script and metrics slide (on the user's cue).
- 2026-10-12 — **Judge in the three deployment setups (user, grilling; docs only, demo code unchanged).** Decided: the **judge** (GLOSSARY: second model, another family, grades general-question answers against their sources) runs as an **offline evaluation in every setup** (before go-live, after any model or document change); **quality sampling** (GLOSSARY: ~5% of real general answers graded after sending) is an optional production add-on after the pilot; **no live gate** (would ~double time and AI cost per answer; Path A already hands off on low confidence / no citation). Rules: another family, same data boundary as the answering model (on-prem: second open model on the bank's GPUs, night-time batch; hybrid/cloud: another-family model from the same provider); general questions only, never Path B; bank staff hand-grade ~20 judged answers (≥ 85% agreement, metric 17) before scores count, repeated when the judge changes; weekly quality report to document owners (MTC copied), review when a score stays below target 7 days. `costs.py` gained the judge (`JUDGE_TOKENS` estimate 3,000/250, `SAMPLING_RATE` 5%): sampling ≈ **4% of the AI bill** (early production USD ~3–60 a month by tier), an offline run ~0.2M tokens, under USD 1. Updated: `docs/deployment/README.md` (new "Judge and quality sampling", comparison row, production goals, cost basis, monitoring metrics, model-risk review, rollout steps 6 and 9, discovery checklist), the three setup READMEs (judge example, `LLM_JUDGE_MODEL`, judge cost), the Word costing guide (paragraph, feasibility input, caveat; checked by rendering through Word) and the online costing doc. No ADR (easy to reverse).
- 2026-10-12 — **Proposal for slides (user request):** `docs/AI_Customer_Assistant_Proposal_for_Slides.docx` — the overall proposal to LandBank (presented by MTC), one section per slide (headline, points, visual to draw, speaker note) for Claude Design: 18 slides (need, what it does, demo, how it works, safety, measured quality and security, reuse, three setups + architecture, costs, quality after go-live, rollout, recommended path, MTC deliverables without amounts, inputs needed, next steps) + appendix (as-built diagram, caveats); deck style notes (green palette, no LandBank brand assets). Figures from the eval reports and `costs.py`; embedded: Palayan/navy screenshots, the three setup diagrams, the as-built diagram. Built with docx-js (scratch script), checked by rendering through Word (20 pages).
- 2026-10-12 — **Qlik Answers study rewritten (user request: comparison + how they can or cannot work together).** `docs/studies/Assistant_vs_Qlik_Answers.docx` (replaces the Oct 6 version; 6 pages) + diagram `docs/studies/qlik_together.png`. Updated Qlik facts (public sources, Oct 12): agentic Qlik Answers GA Feb 12, 2026 (analytics engine + documents), Knowledgebases/Assistants APIs (answers can be streamed), qlik-embed, MCP server; still cloud-only; agentic mode needs opt-in cross-region AI processing (legacy RAG mode does not); Singapore support unclear in Qlik's own pages. Seven combinations rated: separate roles (recommended); Qlik's data sources behind our read-only adapter, shared approved documents, assistant usage counts in a Qlik dashboard (work); our assistant linking staff to Qlik Answers (later, staff only); Qlik Answers writing Path A answers via API (not recommended: duplicate, per-question fee, documents and questions to Qlik Cloud, our grounding controls lost); Qlik Answers on Path B (must not: identity by Qlik user not the bank's login, personal figures to an outside AI). Built with docx-js; TOC filled and checked by rendering through Word.
- 2026-10-12 — **Decision (user and supervisor): our assistant on its own; Qlik Answers is not added.** Qlik study rewritten to match (5 pages, same file and diagram name): decision box; summary (our assistant covers the use case; Qlik Answers duplicates Path A at a per-question fee, cannot safely do Path B, adds a cloud-only dependency; staff analytics is out of scope and LandBank can buy it separately); comparison; "why we do not add Qlik Answers" (5 ways rated: Path A via API not recommended, Path B must not, staff use / shared knowledge base / staff link-out not needed or not in our proposal); "where existing Qlik still fits" without Qlik Answers (adapter reads the same data sources; optional usage dashboard); talking points if LandBank asks; diagram redrawn ("our assistant on its own; existing Qlik stays as it is").
- 2026-10-12 — **Presenter's reviewer (user request, presenting Oct 13):** `docs/AI_Customer_Assistant_Presenter_Reviewer.docx` (internal, 11 pages): one-minute pitch, numbers to remember (eval and security results, costs), how it works in plain words, demo vs bank stand-ins, the 8-step demo with what to point out and what to do if something fails, the three setups, the Qlik position (our assistant on its own), ~25 likely questions with answers, glossary, claims to be careful with, morning-of checklist (no evals on the day). Built with docx-js; TOC filled and checked by rendering through Word.
- 2026-10-13 — **Presentation script (user request)** for the user's deck `Presentation_deck_completion_update.pptx` (21 slides, built from the slide-ready proposal): `docs/AI_Customer_Assistant_Presentation_Script.docx` (7 pages, ~2,400 words, ~20 min incl. a 6-minute live demo on slide 4): what to say per slide, stage cues, "if asked" one-liners, timing table, Qlik answer. Deck issues found and listed in the script: footer page numbers one too high from slide 9 ("10 / 22"; 21 slides), slide 19 contact placeholders, slide 14 loop labels cut off / overflowing.

- 2026-10-14 — **Demo presented (user, Oct 13); Phase 7 closed.** The remaining Phase 7 items (demo script, final eval run + metrics slide) are dropped; Checkpoint 7 is not run.
