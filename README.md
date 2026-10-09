# assistant-core

assistant-core is an AI customer assistant for retail banks. It answers two types of questions:

- **General questions** (products, fees, requirements). The assistant uses the public documents of the bank and shows its sources. The customer does not log in.
- **Personal questions** (balance, transactions, loan status). The customer logs in first. The assistant then reads only the data of that customer, with read-only tools.

The demo uses a fictional bank. For a different bank, change the tenant configuration, not the code.

> **WARNING:** This system is a demo. All bank content is sample content. All account data is synthetic. Do not put real customer data in this system.

## Quick start

1. Install these tools:

   | Tool | Note |
   |---|---|
   | Docker with BuildKit | Docker Desktop includes BuildKit. On Linux without Docker Desktop, install buildx (Arch: `sudo pacman -S docker-buildx`). |
   | Git | |
   | Python 3.12 | For tests, evals and scripts |
   | Node.js 24 (LTS) | For the frontend checks |

   The computer needs 8 GB of RAM. The first start downloads approximately 5 GB.

2. Make your environment file:

   ```bash
   cp .env.example .env
   ```

   PowerShell: `copy .env.example .env`

3. Open `.env`. Write a value for each key. Make sure that `AUTH_SECRET` has a long random value.

   > **CAUTION:** `.env` contains secret keys. Do not commit `.env` to Git.

4. Start the database and apply the migrations:

   ```bash
   docker compose up -d postgres
   docker compose run --rm migrate
   ```

   The synthetic account data has fixed dates. Before a demo, move them up to today, so that questions about "this month" and loan due dates make sense. The command is safe to run more than once:

   ```bash
   docker compose run --rm refresh-demo-dates
   ```

5. Start all the services:

   ```bash
   docker compose up -d
   ```

   The command stops when all services are healthy. The first start takes a long time, because the backend loads the embedding model.

6. Ingest the knowledge documents:

   ```bash
   docker compose run --rm ingestion --tenant demo-bank
   ```

7. Open http://localhost:3000. The demo bank website shows.

**Check:** Send a general question to the backend.

```bash
curl -N -X POST http://localhost:8000/chat -H "Content-Type: application/json" \
  -d '{"session_id": "demo-1", "message": "What are the requirements for a housing loan?"}'
```

The answer comes as a stream of events. The `citations` event shows the sources.

If a step fails, see [Solve start problems](docs/demo-setup/how-to/troubleshoot-start.md).

To stop the services, use `docker compose down`. To also delete all local data, use `docker compose down -v`.

## Try the demo

Keycloak is the login system for the demo. It is a substitute for the login system of the bank.

| User | Customer | Accounts |
|---|---|---|
| `maria` | cust-001 | Savings, checking, housing loan |
| `jose` | cust-002 | Savings, time deposit, salary loan |
| `ana` | cust-003 | Savings, auto loan (past due) |
| `carlo` | cust-004 | Checking, SME loan |

The password of each test user is in `keycloak/realm-export.json`.

1. Open the chat on the website. Ask "What is my savings balance?".
2. Click **Log in securely**. Log in as `maria`.
3. The website opens again. The assistant sends your question again and shows the balance.

For the mock online banking page, open http://localhost:3000/dashboard.

## Documentation

| Document | Content |
|---|---|
| [How it works](docs/demo-setup/explanation/how-it-works.md) | The two paths and the security rules |
| [Solve start problems](docs/demo-setup/how-to/troubleshoot-start.md) | BuildKit, port and `.env` errors |
| [Manage the data](docs/demo-setup/how-to/manage-data.md) | Migrations and ingestion |
| [Change the tenant content](docs/demo-setup/how-to/change-tenant-content.md) | Website text, documents, site guide, PDFs |
| [Run the tests and evals](docs/demo-setup/how-to/run-tests-and-evals.md) | Python setup, tests, lint, evals |
| [Services and API](docs/demo-setup/reference/services-and-api.md) | Services, ports, chat events, files, layout |
| [Set up a second computer](docs/demo-setup/setup-new-machine.md) | Full setup on Windows |
| [CLAUDE.md](CLAUDE.md) | The plan, the rules and the progress log |
