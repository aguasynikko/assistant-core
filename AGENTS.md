# AGENTS.md — assistant-core

Reusable AI customer assistant for retail banking, demoed as a fictional bank: Path A answers general questions from the tenant's documents with citations; Path B answers personal questions (balance, transactions, loan status) only after Keycloak login, through read-only, token-scoped tools.

## Sources of truth

- **`CLAUDE.md`**: the plan. Read it fully at the start of every session: non-negotiable rules (Section 2), architecture, tech stack, current phase, and the Progress log. Work one phase task at a time; tick its checkbox and add a Progress log line when it is done.
- **`README.md`**: quick start and a map of the docs. Procedures are in `docs/demo-setup/how-to/`, reference in `docs/demo-setup/reference/`. Commands are in bash; PowerShell variants are given where they differ.
- **`docs/agents/`**: issue tracker (GitHub Issues, `gh`), triage labels, domain docs.

## Rules that bite

Section 2 of `CLAUDE.md` is binding. The ones most often broken by an innocent-looking change:

- Every LLM call goes through `backend/app/llm.py` (LiteLLM).
- Path B tools take no customer ID; the customer comes only from the validated token.
- Personal figures and full account numbers stay out of logs, traces and eval reports.
- Bank-specific text lives in `tenants/<id>/config.yaml` and `tenants/<id>/docs/`, never in code. After a config change, regenerate the site guide (`python -m app.site_guide --tenant demo-bank`) and re-ingest.
- New dependencies, services or tiers: ask the user first, and only free, no-card options.

## Engineering principles

- **Think before coding.** State assumptions. When a request has several readings or conflicts with `CLAUDE.md` Section 2, name the conflict and ask.
- **Simplicity first.** The minimum code that solves the task: no speculative features, single-use abstractions or configurability nobody asked for.
- **Surgical changes.** Every changed line traces to the task. Match the surrounding style. Mention unrelated dead code instead of deleting it; remove only the orphans your change created.
- **Goal-driven.** Turn the task into a verifiable goal (a failing test, an eval item, a browser check) and loop until it passes. Write tests first for backend logic with a clear contract: retrieval, router parsing, auth, tools.

## Verification

Run the checks for the area you touched (commands in `docs/demo-setup/how-to/run-tests-and-evals.md`):

| Touched | Check |
|---|---|
| backend | `python -m pytest` in `backend/` (tenant tests need local Postgres) |
| account-service, auth, tools, router | its pytest suite, then `evals/run_security_evals.py`: metrics 11 and 12 must stay 100% |
| ingestion | `python -m pytest tests` in `ingestion/` |
| frontend | `npm run typecheck` and `npm run build` in `frontend/`, then a browser check at http://localhost:3000 |
| tenant docs or eval set | `python evals/check_eval_set.py` |
| any Python | `uvx ruff check .` (rules in `ruff.toml`) |

GitHub Actions (`.github/workflows/ci.yml`) runs all of these except the evals on every pull request. When writing a PR body with the `pr` skill, cite the CI run (`gh pr checks`) under Evidence.

**LLM quota is scarce.** Groq's free tier allows ~200k tokens per model per day, shared by live chat and evals. Run evals only on the items you changed (`--ids`), never with `--judge` or `--no-cache` unless the user asks, and never in the 24 h before a rehearsal or demo.

## graphify

A knowledge graph of this repo lives in `graphify-out/` (git-ignored, local only).

- For codebase questions, first run `graphify query "<question>"` when `graphify-out/graph.json` exists; use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for one concept.
- If `graphify-out/wiki/index.md` exists, navigate with it before browsing raw source; read `graphify-out/GRAPH_REPORT.md` only for broad architecture review.
- After modifying code, run `graphify update .` (AST only, no API cost).
