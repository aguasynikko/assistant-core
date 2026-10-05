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
