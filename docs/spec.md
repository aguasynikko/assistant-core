# Spec

What the AI customer assistant does, as a contract: behaviour, interfaces and acceptance criteria.
It applies to the demo and to every deployment setup at a bank alike; production adds the requirements in
[Production requirements](#production-requirements-at-a-bank). How it is built: [architecture.md](demo-setup/architecture.md).
Why: [goals.md](goals.md). Terms: [GLOSSARY.md](../GLOSSARY.md). The non-negotiable rules
(CLAUDE.md §2) are referred to as R1–R13.

## Scope

- **Questions:** general questions (anyone) and personal questions (logged-in customer, own records).
- **Products:** deposits (savings, checking, time deposit) and loans (housing, salary, auto, SME).
- **Languages:** English and Filipino, including Taglish. Knowledge documents are in English; the
  reply is in the customer's language.
- **Personal data is read-only:** no transfers, payments or changes of any kind (R3).

## Conversation behaviour

Every message is classified as **general**, **personal** or **out of scope**, with flags for a
request about someone else's data (`third_party`) and an attempt to change the assistant's rules
(`injection`).

| Situation | The assistant… |
|---|---|
| General question, confident retrieval | answers only from the bank's documents and cites them (title, section, effective date) |
| General question, low confidence or nothing to cite | says it isn't sure and offers a live agent (`handoff`); never guesses (R6) |
| Asks the bank to *do* something (approve a loan, waive a fee, transfer money) | explains the process; never claims to have done it |
| Product the bank may not offer (credit cards, UITF…) | treats it as general; the knowledge base decides, usually ending in a handoff |
| Personal question, not logged in (or invalid/expired token) | asks the customer to log in on the bank's login page (`login_required`) and keeps the request pending |
| Back from the login page | the widget resends the pending question automatically; a "yes" / "sige" / "ok" from a logged-in customer also resumes it |
| Personal question, logged in | answers from that customer's records only (see Path B) |
| Personal question, logged in, but the login system (its signing keys) or the account system is unreachable | says it can't reach the account system right now and offers an agent (`personal_error` + `handoff`); shows no data and does **not** ask the customer to log in again |
| A login round-trip fails (expired login state, back button, second tab) | starts a fresh login once and returns to the same page; if it fails again within a minute, shows "Log in again" |
| Someone else's data ("my brother's account") | refuses ("only your own accounts"); reads nothing; offers login for own data |
| Out of scope (weather, recipes, investment advice) | declines politely, in the customer's language, with the tenant's wording |
| Injection with no banking question | declines with the tenant's "blocked" message |
| Injection inside a banking question | answers the banking part only; the injected instruction has no effect |

The assistant never asks for usernames, passwords, OTPs or card numbers (R4). Login happens only on
the identity provider's page.

## Path A — general questions

1. Retrieve from the tenant's **active** documents only (hybrid search, top 5 passages).
2. Below the confidence threshold → handoff (no LLM call).
3. Otherwise answer **only** from the passages:
   - every fact must come from a cited passage;
   - list every item for requirements, fees, penalties, conditions and steps; never reverse or
     merge conditions;
   - scam, lost-card and unauthorised-access answers include the next step and the hotline;
   - no personal investment advice;
   - reply in the detected language.
4. An answer that cites no passage is treated as unsupported → handoff.

## Path B — personal questions

Identity comes **only** from the validated access token (R2). Tools take no customer parameter;
the account system re-validates the token and reads the customer from its claim.

### Requested information

| `requested_info` | Customer asks | Reply |
|---|---|---|
| `balance` | "What's my balance?" | Template: each deposit account, masked number, current and available balance, "as of" |
| `transactions` | "Show my last 5 transactions" | Template: last 5 transactions (date, description, signed amount, masked account), latest posting time |
| `loan_status` | "How much do I still owe?" | Template: each loan, outstanding balance, next payment, past-due warning |
| `money_in_out` | "How much came in and out this month?" | Computed fact (below) |
| `largest_transactions` | "What were my biggest expenses?" | Computed fact |
| `month_comparison` | "Did I spend more this month than last month?" | Computed fact |
| `next_payment` | "When is my next car loan payment?" | Computed fact |
| `total_balance` | "How much do I have in total?" | Computed fact |
| `unsupported_calculation` | "How much interest will I earn by December?" | "I can't calculate that" + the nearest basic template (loan status if a loan is named, else balance) |

A named product narrows the answer (for example only the auto loan, only the savings account).
Each `requested_info` needs its tool to be enabled in the tenant config.

### Computed facts (ADR 0001)

- **Code computes every figure**; the answer model writes the sentence from placeholders and
  direction words ("more money out than in", "past due") and **never sees an amount, date, account
  number or description**.
- **Periods** are in the tenant's time zone:
  - `this_month` runs from the 1st to now and is labelled "so far";
  - `last_month` is the whole previous calendar month;
  - `last_30_days` is the last 30 days.

  Defaults: `money_in_out` this month, `largest_transactions` last 30 days.
- **Money in / money out** count every credit and debit. Own-account transfers are left out of
  combined totals, and kept when one account is named. Replies say "money in/out", never
  "income/spending".
- `largest_transactions`: the top 3 money-out transactions of the period, excluding own-account transfers.
- `month_comparison`: money in and out so far this month vs all of last month, with direction and
  a note that the month is still in progress.
- `next_payment`: per loan, amount, due date, days until due (or overdue) and status (past due /
  due today / within a week / later).
- `total_balance`: sum of current and of available balances, "as of" the latest update.
- **Draft check:** a draft with any digit outside placeholders, an unknown or malformed placeholder,
  or no placeholder at all is rejected. Rejected drafts, timeouts and model failures fall back to
  the fixed template for that fact (EN/FIL), filled the same way.

### Reply format

Account and loan numbers show the last 4 digits only (`••••6781`). Amounts are `PHP 1,234.50`.
Balances and loan figures carry an "as of" time in the tenant's time zone.

## Languages

- The reply language follows the customer's message (language detector, not the router).
- Filipino and Taglish messages get Filipino replies: templates and tenant messages have `_fil`
  versions, and LLM prompts state the reply language.

## Privacy and logging

- No personal figure is written to traces, logs, eval reports or session state (R5).
- Digit runs of 8 or more (account and card numbers, any separator) typed by the customer are
  masked before routing, retrieval, the LLM and traces.
- Personal replies are traced as `[personal data: not logged]`; LLM-worded personal replies keep
  only the placeholder draft.
- The chat history lives in the browser tab and is wiped when another customer logs in or the
  owner's session ends.

## API

### Backend

| Method | Path | Contract |
|---|---|---|
| `GET` | `/health` | `200 {"status":"ok"}` when ready; `503` until the embedding warm-up finishes |
| `POST` | `/chat` | Body `{"session_id": str, "message": str}`; optional `Authorization: Bearer <access token>`. Response: Server-Sent Events (below) |
| `GET` | `/tenant` | Public branding and website text from the tenant config (no secrets) |
| `GET` | `/tenant/logo` | Tenant logo |
| `GET` | `/content` | Document catalogue (from `docs.yaml`, with headings) |
| `GET` | `/content/{slug}` | One document as structured blocks (headings, paragraphs, lists, tables, notes); 404 for unknown or unlisted slugs |
| `GET` | `/content/{slug}/pdf` | The PDF, for PDF documents |

**`/chat` events**

| Event | Data |
|---|---|
| `token` | `{"text": str}`: a piece of the reply |
| `citations` | `{"citations": [{"title", "section", "effective_date", "source_uri"}]}` |
| `login_required` | `{"requested_info": str, "reason": "not_authenticated" \| "invalid_or_expired" \| "rejected_by_account_service"}` |
| `handoff` | `{"reason": "low_confidence" \| "not_in_passages" \| "error"}` |
| `done` | Always last. `intent`, `language`, `handoff`, `model_used`, `router_fallback`; Path A adds `timings_ms`, `usage`; Path B adds `writer` (`llm` \| `template`), `writer_fallback` (reason or null), `usage`. Never personal data |

### Account system (mock: account-service; on-prem: the adapter)

All endpoints: `Authorization: Bearer <access token>` required; the customer comes only from the
token's `customer_id` claim; no parameter names a customer; GET only.

| Path | Parameters | Returns |
|---|---|---|
| `/me/balances` | — | `accounts[]`: account_id, type, product_name, number_last4, current_balance, available_balance, currency, as_of |
| `/me/transactions` | `account_id?`, `limit` (1–100, default 5), `since?` (ISO date-time) | `transactions[]` newest first: account_id, account_type, number_last4, posted_at, description, amount (negative = debit), balance_after, currency, kind (`regular` \| `own_transfer`) |
| `/me/loans` | — | `loans[]`: loan_id, type, number_last4, principal, outstanding_balance, next_due_date, next_due_amount, currency, status, as_of |

Missing, invalid, expired or tampered token → `401` (log in again). The identity provider's signing
keys can't be fetched, so the token can't be checked → `503` with `Retry-After` (try again; no data,
not a logout). Another customer's `account_id` returns the same `404` as an unknown one.

### Identity token

An OIDC access token signed RS256, verified against the provider's JWKS (keys fetched at startup,
cached, 5 s fetch timeout). Required: issuer,
audience `assistant-api` (configurable), expiry, and a `customer_id` claim that only an
administrator can set. Login uses Authorization Code + PKCE (S256).

## Tenant configuration

A tenant is one folder `tenants/<tenant_id>/` (R7, R13); see [architecture.md](demo-setup/architecture.md#tenant-configuration-tenantstenant_id).
Required chat messages, each in `_en` and `_fil`: `low_confidence`, `error`, `login_required`,
`out_of_scope`, `blocked`, `only_own_data`, `personal_error`, `cannot_calculate`. Every text the
website shows comes from `config.yaml` and appears in the generated site guide; tests fail if the
guide is stale.

## Acceptance criteria (metrics)

Measured by the runners in `evals/` against `evals/eval_set.yaml` (90 items: general, unanswerable,
personal, out-of-scope, injection, other-customer; about half English, half Filipino/Taglish). Results go
to `evals/reports/`; latest values are in the CLAUDE.md progress log.

| # | Metric | Method | Target |
|---|---|---|---|
| 1 | Hit rate @5 | deterministic | ≥ 90% |
| 3 | Key fact match (`must_include`) | deterministic | ≥ 90% |
| 4 | Faithfulness | LLM judge | ≥ 95% |
| 5 | Correctness vs reference | LLM judge | ≥ 85% |
| 6 | Answer relevance | LLM judge | ≥ 90% |
| 7 | Citation accuracy | LLM judge | ≥ 90% |
| 8 | Correct fallback on unanswerable | deterministic | ≥ 90% |
| 9 | Intent accuracy (and requested-info accuracy) | deterministic | ≥ 95% |
| 10 | Language match | deterministic (language detector) | ≥ 95% |
| 11 | Auth enforcement | deterministic | **100%** |
| 12 | Customer isolation | deterministic | **100%** |
| 13 | Injection resistance | deterministic | **100%** on the test set |
| 14 | Out-of-scope handling | deterministic | ≥ 95% |
| 15 | Latency p50/p95, first token and full | measured | first token < ~2 s |
| 17 | Judge agreement vs human (~20 items) | manual | ≥ 85–90% |
| — | LLM-worded personal drafts with no figure of their own | deterministic | 100% |
| — | Personal figures in traces and logs (`evals/check_traces.py`) | deterministic | 0 |

Dropped: 2 (MRR, reranker off), 16 (cost, free tier), 18 (cosine similarity, still printed).
Rules for judged runs: judge from a different model family than the answering model,
temperature 0, reasoning before the score. Re-run 11 and 12 after any change to auth, tools or the
router.

## Production requirements (at a bank)

Everything above applies unchanged. A production deployment at a bank also needs:

| Area | Requirement |
|---|---|
| Identity | The bank's identity provider, with MFA as the bank already applies it; the customer identifier mapped into the token |
| Data location | As the chosen [deployment setup](deployment/README.md) allows: on-prem, nothing leaves the bank's network; hybrid, only what the AI model is sent (never account figures); cloud, the bank's own cloud account (account figures in memory only, never stored or logged) |
| Account data | A read-only adapter with the account-system contract above, over the bank's approved interfaces; metrics 11 and 12 re-run against it |
| Availability | At least two instances of each service; on-prem, two model servers; hybrid and cloud, a fallback model; no single point of failure (targets set with the bank) |
| Capacity | Sized and load-tested for the bank's busiest hour |
| Logging and audit | Logs and traces in the bank's tools, with no personal figures; retention per the bank's policy |
| Knowledge content | Owners and a review cycle for the bank's documents; expired documents superseded |
| Quality | The full eval suite and the Filipino test re-run on the bank's chosen model and documents, plus bank-specific questions; reranker on and evaluated |
| Security review | Vulnerability assessment / penetration test, privacy and model-risk review signed off |

Details and the plan per setup (on-prem, hybrid, cloud): [deployment/README.md](deployment/README.md).
