# assistant-core

assistant-core is an AI customer assistant for retail banks. It gives answers to two types of questions:

- **General questions** (products, fees, requirements, policies). The assistant uses the public documents of the bank. Each answer shows its sources. The customer does not log in.
- **Personal questions** (balance, transactions, loan status). The customer logs in first. Then the assistant reads only the data of that customer, with read-only tools.

The demo uses a fictional bank. You can use the same code for a different bank: change the tenant configuration, not the code.

> **WARNING:** This system is a demo. All bank content is sample content. All account data is synthetic. Do not put real customer data in this system.

The full plan and the project rules are in [CLAUDE.md](CLAUDE.md).

---

## 1. Requirements

Install these tools before you start:

| Tool | Use |
|---|---|
| Docker with BuildKit (Docker Desktop on Windows, with WSL 2) | Runs all the services. The Dockerfiles use `RUN --mount`, which needs BuildKit |
| Git | Gets the code |
| Python 3.12 | Runs the tests, the evals and the helper scripts on your computer |
| Node.js 24 (LTS) | Runs the frontend checks on your computer |

Docker Desktop (Windows, macOS) includes BuildKit. On Linux without Docker Desktop, install the buildx plugin. On Arch: `sudo pacman -S docker-buildx`. Check with `docker buildx version`.

The computer must have a minimum of 8 GB of RAM. The first start downloads approximately 5 GB.

To set up a second computer, use [docs/setup-new-machine.md](docs/setup-new-machine.md).

---

## 2. Set up

1. Make your environment file from the example.

   ```bash
   cp .env.example .env
   ```

   PowerShell: `copy .env.example .env`

2. Open `.env`. Write a value for each key. The comments in the file tell you what each key does.

3. Make sure that `AUTH_SECRET` has a long random value.

> **CAUTION:** `.env` contains secret keys. Do not commit `.env` to Git.

---

## 3. Start the system

1. Start Docker.

2. Start the database and apply the migrations.

   ```bash
   docker compose up -d postgres
   docker compose run --rm migrate
   ```

3. Start all the services.

   ```bash
   docker compose up -d
   ```

   The command stops when all services are healthy. The backend loads the embedding model first. The first start takes a long time.

4. Ingest the knowledge documents.

   ```bash
   docker compose run --rm ingestion --tenant demo-bank
   ```

5. Open http://localhost:3000. The demo bank website shows.

6. Make sure that the backend operates. Send a general question:

   ```bash
   curl -N -X POST http://localhost:8000/chat -H "Content-Type: application/json" \
     -d '{"session_id": "demo-1", "message": "What are the requirements for a housing loan?"}'
   ```

   PowerShell:

   ```powershell
   curl.exe -N -X POST http://localhost:8000/chat -H "Content-Type: application/json" `
     -d '{\"session_id\": \"demo-1\", \"message\": \"What are the requirements for a housing loan?\"}'
   ```

   The answer comes as a stream of events. The `citations` event shows the sources.

To stop the services, use `docker compose down`. To also delete all local data, use `docker compose down -v`.

### 3.1 Solve start problems

| Message | Cause | Solution |
|---|---|---|
| `the --mount option requires BuildKit` | The buildx plugin is not installed | Install buildx (see section 1) |
| `Bind for 0.0.0.0:5432 failed: port is already allocated` | Another program uses the port | Set `POSTGRES_PORT=5433` in `.env`. Scripts on your computer then use `localhost:5433` in `DATABASE_URL` |
| `failed to bind host port 0.0.0.0:8080/tcp` | Another program (for example nginx) uses the Keycloak port | Stop that program. Do not change the Keycloak port: the token issuer `http://localhost:8080/...` is set in more than one place |
| `invalid environment variable: =NAME` | A line in `.env` has no `=` or value | Correct the line. Compare `.env` with `.env.example` |

The ports 3000, 8000, 8001 and 8002 are fixed in `docker-compose.yml`. To find the program that uses a port:

```bash
ss -ltnp | grep :<port>
```

PowerShell (the last number is the process ID):

```powershell
netstat -ano | findstr :<port>
Get-Process -Id <process ID>
```

---

## 4. Use the demo

### 4.1 Website pages

| Page | Content |
|---|---|
| `/` | Banners, quick actions, customer groups, security information |
| `/personal`, `/business`, `/agri`, `/government` | One page for each customer group |
| `/products/<slug>` | One product document |
| `/help`, `/help/<slug>` | Help centre with search, and the FAQ, fee and policy documents |
| `/dashboard` | Mock online banking. You must log in |

The website pages and the assistant use the same documents. Thus the website and the answers always agree.

### 4.2 Test users

Keycloak is the login system for the demo. It is a substitute for the login system of the bank.

| User | Customer | Accounts |
|---|---|---|
| `maria` | cust-001 | Savings, checking, housing loan |
| `jose` | cust-002 | Savings, time deposit, salary loan |
| `ana` | cust-003 | Savings, auto loan (past due) |
| `carlo` | cust-004 | Checking, SME loan |

The password of the test users is in `keycloak/realm-export.json`. The Keycloak admin console is at http://localhost:8080. The admin user is `admin`. The admin password is the value of `KEYCLOAK_ADMIN_PASSWORD` in `.env`.

### 4.3 Ask a personal question

1. Open the chat on the website.
2. Ask "What is my savings balance?".
3. Click **Log in securely**.
4. Log in as a test user, for example `maria`.
5. The website opens again. The assistant sends your question again and shows the balance.

The access token stays on the Next.js server. The browser code does not get the token.

To do the same procedure in a terminal:

```bash
python scripts/chat_demo.py --session s1 "What's my savings balance?"   # not logged in: login_required
python scripts/chat_demo.py --session s1 --user maria "yes"             # logged in: shows the balance
```

---

## 5. Procedures

### 5.1 Set up the Python environment on your computer

Do this procedure one time. The tests, the evals and the scripts use this environment.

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

### 5.2 Apply database migrations

The migrations are in `db/migrations/`. The runner applies each file one time, in filename order.

- Local database:

  ```bash
  docker compose run --rm migrate
  ```

- Neon database (uses `NEON_DATABASE_URL` from `.env`):

  ```bash
  docker compose run --rm migrate-neon
  ```

To add a migration, add a new file with the next number, for example `003_<name>.sql`.

### 5.3 Ingest the documents

```bash
docker compose run --rm ingestion --tenant demo-bank
```

The ingestion skips documents that did not change. Options:

- `--dry-run`: Parses and chunks the documents. Does not write to the database.
- `--target neon`: Writes to the Neon database.

### 5.4 Change the tenant content

All text that the website shows comes from `tenants/<tenant_id>/config.yaml`. All facts (rates, fees, requirements) come from the documents in `tenants/<tenant_id>/docs/`. Do not put bank text in the frontend code.

After you change `config.yaml`, do these steps:

1. Make the site guide again.

   ```bash
   cd backend && python -m app.site_guide --tenant demo-bank && cd ..
   ```

2. Ingest the documents again (procedure 5.3).

3. Build and start the backend and the frontend again.

   ```bash
   docker compose up -d --build backend frontend
   ```

> **NOTE:** A backend test fails if `docs/site-guide.md` is not current. The test also fails if the website shows a configuration field that is not in the guide.

After you change a document or an eval question, do a check of the eval set:

```bash
python evals/check_eval_set.py
```

### 5.5 Build the PDF documents again

The PDF documents come from the HTML files in `tenants/<tenant_id>/pdf-src/`. After you change an HTML file, build the PDFs again. This script operates only on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build_pdfs.ps1
```

### 5.6 Run the tests and the lint

Start the local database and apply the migrations before you run the backend and account-service tests (procedure 5.2).

```bash
docker compose up -d postgres
(cd backend && python -m pytest)
(cd account-service && python -m pytest)
(cd ingestion && python -m pytest tests)
uvx ruff check .
(cd frontend && npm ci && npm run typecheck && npm run build)
```

The GitHub workflow `.github/workflows/ci.yml` runs the same checks on each pull request.

> **CAUTION:** If the database is not available, some backend and account-service tests are skipped. The skipped tests include the customer isolation tests. Make sure that the test output shows no skipped tests.

### 5.7 Run the evals

> **CAUTION:** The evals use the free Groq quota. Each model has approximately 200,000 tokens per day. Live chat uses the same quota. Do not run the evals in the 24 hours before a rehearsal or a demo.

Answer quality (needs `postgres` and `ml-service`, and the ingested documents):

```bash
python evals/run_evals.py                                   # uses the first model in LLM_ANSWER_CHAIN
python evals/run_evals.py --ids gen-004,gen-019             # tests only some items
python evals/run_evals.py --model groq/openai/gpt-oss-20b   # uses a different model
```

Routing and security (needs the full system):

```bash
python evals/run_security_evals.py
```

The security evals take approximately 15 minutes. You must run them after each change to the login, the tools or the router. Metrics 11 and 12 must stay at 100%.

To use less quota:

- The LLM judge is off. Use `--judge` only for a milestone run.
- The runner keeps LLM responses in `evals/.cache/`. A second run of an unchanged item uses no tokens. Use `--no-cache` for a new latency measurement.

The reports go to `evals/reports/`. The runner also sends each run to Langfuse.

### 5.8 Test a model on Filipino and Taglish questions

```bash
python scripts/lang_test.py
```

The script sends 10 Filipino and Taglish banking questions to each model in `LANG_TEST_MODELS`. It writes the answers to `scripts/lang_test_results.md`. You then give each answer a score.

---

## 6. Reference

### 6.1 Services

| Service | Local URL | Function |
|---|---|---|
| `frontend` | http://localhost:3000 | Demo bank website and chat widget (Next.js) |
| `backend` | http://localhost:8000 | Chat API with streaming answers (FastAPI) |
| `ml-service` | http://localhost:8001 | Embeddings and reranker |
| `account-service` | http://localhost:8002 | Mock account API. Accepts only a valid token |
| `keycloak` | http://localhost:8080 | Login system (OIDC) |
| `postgres` | localhost:5432 (`POSTGRES_PORT` changes it) | Database with pgvector |
| `ingestion`, `migrate`, `migrate-neon` | — | One-time jobs. Start them with `docker compose run --rm` |

### 6.2 Chat events

`POST /chat` sends a stream of Server-Sent Events:

| Event | Content |
|---|---|
| `token` | A part of the answer text |
| `citations` | The sources of the answer: title, section, effective date, document |
| `login_required` | The question needs a login |
| `handoff` | The assistant is not sure. It offers a live agent |
| `done` | The end of the answer: intent, language, model. Contains no personal data |

### 6.3 Tenant files

Each tenant has a directory `tenants/<tenant_id>/`:

| Path | Content |
|---|---|
| `config.yaml` | Name, logo, colours, greetings, languages, tools, and all website text |
| `docs/` | The knowledge documents (`.md` and `.pdf`). The assistant gives answers from these documents |
| `docs/site-guide.md` | Made from `config.yaml` by `python -m app.site_guide`. Do not edit this file |
| `docs.yaml` | Data for each document: title, type, product, effective date, chunk settings |
| `pdf-src/` | HTML sources of the PDF documents |

### 6.4 Repository layout

| Path | Content |
|---|---|
| `backend/` | FastAPI application and orchestrator |
| `ml-service/` | Embedding and reranker service |
| `ingestion/` | Document ingestion job |
| `account-service/` | Mock account API with synthetic data |
| `frontend/` | Next.js website and chat widget |
| `keycloak/` | Realm export for the demo login system |
| `db/` | SQL migrations and the migration runner |
| `tenants/` | Tenant configuration and documents |
| `evals/` | Eval set, eval runners and reports |
| `scripts/` | Helper scripts |
| `docs/` | Project reports and guides |

---

## 7. More information

- [CLAUDE.md](CLAUDE.md): The plan, the rules, the phases and the progress log.
- [docs/setup-new-machine.md](docs/setup-new-machine.md): Set up a second computer.
- [docs/agents/](docs/agents/): Issue tracker, labels and domain documents for AI agents.
