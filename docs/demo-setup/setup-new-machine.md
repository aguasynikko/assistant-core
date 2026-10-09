# Setting up assistant-core on another laptop

Step-by-step setup on a second Windows machine (e.g. a personal laptop), ending in the same state as
the main one: the stack running, docs ingested, evals working, and Claude Code ready to continue.

Takes about 1–2 hours, mostly downloads (~5 GB). Use a good connection.

---

## 1. Install the tools

| Tool | Notes |
|---|---|
| **Git** | https://git-scm.com/download/win — defaults are fine |
| **Docker Desktop** | https://www.docker.com/products/docker-desktop — needs **WSL 2**. If `wsl --install` keeps failing to download, install the WSL MSI manually from https://github.com/microsoft/WSL/releases |
| **Python 3.12** | https://www.python.org/downloads/ — tick "Add python.exe to PATH". `py -3.12 --version` should work |
| **Node LTS** | https://nodejs.org — needed from Phase 4 (frontend) |
| **VS Code** | https://code.visualstudio.com |
| **Claude Code** | https://claude.com/claude-code — sign in with the same account |

Check how much RAM the laptop has (Settings → System → About):

- **8 GB:** keep the reranker off (`USE_RERANKER=false`), same as the work laptop.
- **16 GB or more:** the reranker can be turned on later (see step 8).

Start Docker Desktop and wait until it says **Engine running**.

---

## 2. Get the code

```powershell
cd $HOME
git clone https://github.com/aguasynikko/assistant-core.git
cd assistant-core
```

Set your git identity **for this repo only** (not global — same as the work laptop):

```powershell
git config user.name "aguasynikko"
git config user.email "<your GitHub email>"
```

---

## 3. Create `.env`

`.env` holds the keys and is **never committed**. Either copy it from the work laptop
(USB or a password manager — not email or chat), or build it:

```powershell
copy .env.example .env
```

Then fill in:

| Variable | Where to get it |
|---|---|
| `GROQ_API_KEY` | console.groq.com → API Keys |
| `NEON_DATABASE_URL` | console.neon.tech → project → Connection string (keep `?sslmode=require`) |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | cloud.langfuse.com → project → Settings → API Keys |

And set the model choices (these are not secret, they're the current decisions from CLAUDE.md):

```
LLM_ROUTER_MODEL=groq/qwen/qwen3.8-27b
LLM_ANSWER_CHAIN=groq/openai/gpt-oss-120b,groq/openai/gpt-oss-20b
LLM_JUDGE_MODEL=groq/qwen/qwen3.8-27b,groq/openai/gpt-oss-120b
```

And the login/website secrets (local values, not shared with anyone):

```
AUTH_SECRET=<any long random string>
KEYCLOAK_ADMIN_PASSWORD=<any password for the Keycloak admin console>
```

Make a random `AUTH_SECRET` with:

```powershell
py -3.12 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Everything else can stay as in `.env.example` (reranker off, `VECTOR_MIN_SCORE=0.5`, int8 models).
If you copied `.env` from the work laptop, all of this is already in it.

> The Groq quota is per account, not per laptop: both laptops share the same daily limits
> (gpt-oss-120b: 200k tokens/day, refilling ~8k tokens/hour).

---

## 4. Start the stack and load the documents

```powershell
docker compose up -d postgres
docker compose run --rm migrate                         # knowledge index + synthetic accounts
docker compose up -d --build                            # everything: ml-service, backend, keycloak, account-service, frontend
docker compose run --rm ingestion --tenant demo-bank    # load the 20 knowledge documents
```

The first build downloads PyTorch, Node packages and the models (~5 GB in total), so it can take
a while; `docker compose up -d --build` returns when every service is healthy. Watch progress with
`docker compose logs -f ml-service` (model download) or `docker compose ps`.

The full stack uses about 3 GB of RAM in Docker (ml-service ~1.5 GB, Keycloak ~0.6 GB).

---

## 5. Host-side Python (tests and evals)

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r scripts/requirements.txt
```

If PowerShell blocks `Activate.ps1`, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

---

## 6. Check that everything works

**In the browser:** open http://localhost:3000 — the demo bank site. Try a product page, the Help
centre, and the chat. **Login → Personal online banking** and sign in as test user `maria`
(the test password is in `keycloak/realm-export.json`) → the online-banking dashboard.
Full test list: `docs/demo-setup/test-questions.md`.

**Health:**

```powershell
curl.exe http://localhost:8000/health
```

Expect `{"status":"ok","tenant":"demo-bank"}`.

**One real question (uses ~2k Groq tokens):**

```powershell
curl.exe -N -X POST http://localhost:8000/chat -H "Content-Type: application/json" `
  -d '{\"session_id\": \"setup-1\", \"message\": \"What are the requirements for a housing loan?\"}'
```

Expect a streamed answer with all four requirement groups, a `citations` event and a `done` event.

**Tests (no LLM calls):**

```powershell
cd backend;   python -m pytest; cd ..
cd ingestion; python -m pytest tests; cd ..
```

**One eval item (1 LLM call):**

```powershell
python evals/run_evals.py --ids gen-001
```

Expect `hit` and a report in `evals/reports/`.

---

## 7. Continue with Claude Code

Open the folder in VS Code, start Claude Code and say something like:

> Read CLAUDE.md and the Progress log. Where are we and what's next?

CLAUDE.md is the handoff: every decision and result is in its Progress log. What does **not**
carry over from the work laptop: the chat history, the eval cache (`evals/.cache/`, so the first
re-runs cost tokens again) and local database contents (rebuilt by step 4).

This also completes the deferred Phase 0 check "Postgres + migration on the second laptop" —
tell Claude so it can be logged.

---

## 8. Optional: turn the reranker on (16 GB+ RAM only)

1. Docker Desktop → Settings → Resources: give Docker at least **8 GB** memory.
2. In `.env`: `USE_RERANKER=true`.
3. `docker compose up -d --build ml-service backend`
4. Ask Claude to run the evals with the reranker and compare with the reranker-off results
   (the confidence threshold then becomes `RERANK_MIN_SCORE`, which needs tuning).

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Docker Desktop won't start | WSL 2 is missing or outdated: `wsl --update`, or install the WSL MSI manually (step 1) |
| Port 5432 already in use | Another Postgres is running. Set `POSTGRES_PORT=5433` in `.env`, and for evals set `EVAL_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/assistant` |
| Downloads break midway (pip, PyTorch, models) | Re-run the same command; downloads resume. Model downloads already use plain HTTP (`HF_HUB_DISABLE_XET=1`) |
| `ml-service` restarts or Docker freezes | Out of memory: close other apps, give Docker more memory, keep `ML_QUANTIZE=int8` and the reranker off |
| Groq `RateLimitError` / "tokens per day" | Daily quota used up (shared with the work laptop). Wait — it refills ~8k tokens/hour — or use `--ids` for small runs |
| `/chat` answers "I don't have that information" to everything | Docs not ingested: re-run step 4's ingestion command |
