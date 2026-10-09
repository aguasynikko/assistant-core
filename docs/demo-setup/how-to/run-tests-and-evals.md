# Run the tests and evals

## Set up the Python environment

Do this one time. The tests, the evals and the scripts use this environment.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r scripts/requirements.txt -e "backend[dev]" -e "account-service[dev]"
```

PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r scripts/requirements.txt -e "backend[dev]" -e "account-service[dev]"
```

## Run the tests and the lint

Start the local database and apply the migrations first. See [Manage the data](manage-data.md).

```bash
docker compose up -d postgres
(cd backend && python -m pytest)
(cd account-service && python -m pytest)
(cd ingestion && python -m pytest tests)
python -m pytest ml-service/tests   # input limits; needs no torch
uvx ruff check .
(cd frontend && npm ci && npm test && npm run typecheck && npm run build)
```

The GitHub workflow `.github/workflows/ci.yml` runs the lint, the backend, account-service and ingestion tests, and the frontend typecheck and build on each pull request. It does not run `ml-service/tests` or `npm test` yet.

> **CAUTION:** If the database is not available, some tests are skipped. The skipped tests include the customer isolation tests. Make sure that the test output shows no skipped tests.

## Run the browser check (Playwright)

The check walks the Checkpoint 4 scenarios in a real browser against the running system (frontend on port 3000, Keycloak on port 8080, documents ingested). It also checks every page type at 375, 768 and 1440 px: no sideways scrolling, one h1.

> **CAUTION:** Do not run the full check in the 24 hours before a rehearsal or a demo. Each run makes 3 answer-model calls (2 FAQ answers and 1 LLM-written personal reply) and about 8 router calls, from the same free Groq quota. Wait a minute between runs: back to back, gpt-oss-120b hits its limit of 8,000 tokens per minute, the answer falls back to gpt-oss-20b (often without sources) and the English FAQ check fails.

```bash
cd frontend
npx playwright install chromium                               # one time per computer
npm run e2e                                                   # against http://localhost:3000
E2E_BASE_URL=https://<frontend-url> npm run e2e               # against another deployment
npx playwright test pages.spec.ts online-banking.spec.ts      # page checks only, no LLM calls
```

A failure leaves a trace in `frontend/test-results/` (`npx playwright show-trace <trace.zip>`).

## Run the evals

> **CAUTION:** The evals use the free Groq quota. Each model has approximately 200,000 tokens per day. Live chat uses the same quota. Do not run the evals in the 24 hours before a rehearsal or a demo.

Answer quality (needs `postgres`, `ml-service` and the ingested documents):

```bash
python evals/run_evals.py                                   # first model in LLM_ANSWER_CHAIN
python evals/run_evals.py --ids gen-004,gen-019             # only some items
python evals/run_evals.py --model groq/openai/gpt-oss-20b   # a different model
```

Routing and security (needs the full system):

```bash
python evals/run_security_evals.py
```

The security evals take approximately 15 minutes. Run them after each change to the login, the tools or the router. Metrics 11 and 12 must stay at 100%.

To use less quota:

- The LLM judge is off. Use `--judge` only for a milestone run.
- The runner keeps LLM responses in `evals/.cache/`. A second run of an unchanged item uses no tokens. Use `--no-cache` for a new latency measurement.

The reports go to `evals/reports/`. The runner also sends each run to Langfuse.

## Test a model on Filipino and Taglish questions

```bash
python scripts/lang_test.py
```

The script sends 10 questions to each model in `LANG_TEST_MODELS`. It writes the answers to `scripts/lang_test_results.md`. You then give each answer a score.
