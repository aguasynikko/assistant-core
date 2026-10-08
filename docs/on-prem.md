# On-premises deployment

How the assistant moves into a bank's own data centre. It is written for any bank: the target
platform, identity provider and core-banking interfaces are not known yet, so this document gives
the target design, the integration patterns and the questions to settle first. An install runbook
follows once the bank's platform is chosen. Readers: MTC engineers and the bank's IT, security
and architecture teams.

Behaviour does not change on-prem: [spec.md](spec.md) applies as is, plus its
[production requirements](spec.md#production-requirements-on-prem). The demo build is in
[architecture.md](architecture.md); costs are in the costing guide
(`docs/AI_Customer_Assistant_Commercial_and_Costing_Guide.docx`).

## Principles

- **No customer data leaves the bank.** Questions, documents, account data, logs and the AI models
  all run inside the bank's network. No public AI service is called.
- **Same software, different settings.** Every component is a container, every AI call goes
  through one module (LiteLLM), and bank-specific content lives in a tenant folder. Moving on-prem
  is mostly configuration.
- **The bank's systems stay in charge.** Login is the bank's identity provider; account data comes
  through the bank's approved interfaces; logs go where the bank's policy says.
- **The security rules carry over unchanged:** identity only from a validated token, read-only
  account access, no personal figures in logs, answers only from approved documents, and the AI
  never sees personal figures (ADR 0001).

## Production goals

| Stage | Goal | Done when |
|---|---|---|
| Discovery | Agree platform, integrations, scope and channels with the bank | The [discovery checklist](#discovery-checklist) is answered and signed off |
| Pilot | Internal staff (then a small customer group) use it on the bank's hardware | Eval suite passes on the bank's model and documents; security review passed; go/no-go |
| Production | All customers on the chosen channels | High availability, monitoring and alerts, support handover with an SLA, runbooks |
| Operation | Content and models stay current | Document owners and review cycle in place; model upgrades re-run the eval suite |

## What changes and what stays

| Component | Demo | On-prem | Effort |
|---|---|---|---|
| AI models (router + answers) | Groq cloud, free tier | Open-weight models on the bank's GPU server, served by **vLLM** (OpenAI-compatible) | Configuration; re-run evals |
| Embeddings / reranker | `ml-service` on CPU, reranker off | Same container on a GPU or larger CPU; **reranker on**. Option: serve both from vLLM | Configuration |
| Knowledge index | Postgres + pgvector container / Neon | Bank-managed PostgreSQL with `pgvector`, or the same container on a bank VM | Configuration (another vector store needs an adapter) |
| Knowledge documents | Fictional sample documents | The bank's approved public documents | Content work + ingestion; owners sign off |
| Login | Keycloak (stand-in) | **The bank's identity provider** (OIDC; SAML through a bridge if needed), with its MFA | Configuration + one claim mapping |
| Account data | Mock `account-service` | **Read-only adapter** to core banking / API gateway / ESB / data warehouse | Integration work |
| Website / app | Demo Next.js site | Chat widget embedded in the bank's website, online banking and/or mobile app | Integration work |
| Observability | Langfuse Cloud | Self-hosted Langfuse (open source) or the bank's logging and monitoring | Configuration |
| Hosting | Docker Compose on a laptop | One of the [platform options](#platform-options) | Platform work |

## Target architecture

```mermaid
flowchart LR
    subgraph Internet["Internet / customer devices"]
        C["Customers<br/>browser or mobile app"]
    end
    subgraph DMZ["DMZ"]
        WAF["Load balancer / WAF<br/>TLS termination"]
        FE["Website + chat widget<br/>(or bank's existing site)"]
    end
    subgraph APP["Application zone"]
        BE["Assistant backend<br/>orchestrator, router,<br/>guardrails"]
        ML["Embeddings + reranker"]
        LLM["vLLM inference server<br/>(GPU, OpenAI-compatible)"]
        OBS["Observability<br/>(self-hosted or bank SIEM)"]
    end
    subgraph DATA["Data zone"]
        PG[("PostgreSQL + pgvector<br/>knowledge index")]
    end
    subgraph CORE["Bank core systems"]
        IDP["Bank identity provider<br/>(OIDC, MFA)"]
        GW["API gateway / ESB"]
        CBS["Core banking / loans / DWH"]
    end

    C -->|HTTPS| WAF --> FE
    C -->|login| IDP
    FE -->|chat API| BE
    BE --> ML
    BE --> LLM
    BE --> PG
    BE -->|"read-only, customer token"| GW --> CBS
    BE -.->|"verify token"| IDP
    BE -.->|"traces, no personal data"| OBS
```

- Only the DMZ is reachable from the internet; the backend, model server and database are not.
- The backend is the only component that talks to the model server, the database and the bank's
  APIs. Traffic is TLS inside the bank too, if its policy requires it.
- No outbound internet access at runtime. Container images come from the bank's internal registry
  (mirrored once); model weights are copied in once and verified by checksum.

## Platform options

| Option | What it is | Good for | Notes |
|---|---|---|---|
| A. Containers on VMs | The same `docker-compose.yml` (or Podman) on 2–3 VMs plus a GPU server | Pilot; fastest path | Simple; scaling and failover are manual |
| B. Kubernetes / OpenShift | Each service as a deployment; GPU node for vLLM (vLLM's Production Stack Helm charts add routing between GPU servers and monitoring) | Production; high availability | Needs the bank's platform team |
| C. VMs without containers | Python, Node and PostgreSQL installed directly | Banks that forbid containers | Possible, but more install and patch work |

## AI models

The demo's models are open-weight and can run inside the bank, so its eval results carry over.

| Role | Model | Source | Licence |
|---|---|---|---|
| Answers | `openai/gpt-oss-120b` | Hugging Face | Apache 2.0 |
| Router, answer fallback | `openai/gpt-oss-20b` | Hugging Face | Apache 2.0 |
| Embeddings | `BAAI/bge-m3` | Hugging Face (already used) | MIT |
| Reranker | `BAAI/bge-reranker-v2-m3` | Hugging Face (already in the code) | Apache 2.0 |

Install path: download on a connected machine (`huggingface-cli download …`), check checksums and
licences with the bank's security team, transfer through the bank's approved channel, serve with
vLLM.

**vLLM** (official image `vllm/vllm-openai`, run with `--ipc=host`) exposes an OpenAI-compatible
API (`/v1/chat/completions`, `/v1/embeddings`). gpt-oss models support tool calling with
`--tool-call-parser openai`; `--api-key` restricts the server to the backend.

**Assistant settings** (LiteLLM's `hosted_vllm/` provider, no code change):

```
LLM_ROUTER_MODEL=hosted_vllm/openai/gpt-oss-20b
LLM_ANSWER_CHAIN=hosted_vllm/openai/gpt-oss-120b,hosted_vllm/openai/gpt-oss-20b
HOSTED_VLLM_API_BASE=http://<gpu-server>:8000/v1
HOSTED_VLLM_API_KEY=<from the bank's secrets vault>
USE_RERANKER=true
```

Verify on the bank's hardware during the install ([rollout](#rollout) step 3) that LiteLLM picks up the
API base for both router and answer calls.

**Other model choices** go through the same setting: a bank that prefers a cloud AI (Azure
OpenAI, which serves Microsoft Copilot's models; AWS Bedrock; Google Vertex AI) changes `LLM_*`
and re-runs the evals. Personal figures still never reach the model (ADR 0001); general questions
and public documents would leave the bank, which needs the bank's cloud approval.

## Sizing (indicative; confirm with a load test)

Measured on the demo: a general question uses about 3,400 tokens (router ~850, answer ~2,600); a
personal question uses the router only (template) or about 650 more tokens (computed fact).
GPU size is set by the **busiest hour**, about 15% of a day's messages.

| Tier | Model server | Application | Database |
|---|---|---|---|
| Pilot | 1 server, 1 GPU with ≥ 80 GB (H100 80 GB, or RTX PRO 6000 96 GB) running gpt-oss-120b + 20b | 1–2 VMs (8 vCPU, 16–32 GB RAM): backend, embeddings, website | Existing PostgreSQL or 1 VM (4 vCPU, 16 GB, SSD) |
| Production | 2 GPU servers, each able to carry the full load (H100, or H200 for heavy traffic) | 2–3 VMs or a cluster with ≥ 2 replicas per service | Bank-managed PostgreSQL with replication and backups |
| Budget pilot | 1 GPU of 24–48 GB running gpt-oss-20b only (lower quality) | as Pilot | as Pilot |

gpt-oss-120b needs about 61 GB for weights plus room for concurrent conversations. The pilot load
test (2–5 questions per second with the eval questions) turns these estimates into measured
capacity before production hardware is ordered.

## Integration

### 1. Identity provider

- Register the assistant (website/widget) as an OIDC client: Authorization Code + PKCE, redirect
  URIs, web origins.
- Put the **customer identifier as the core systems know it** into the access token as a claim
  (the demo calls it `customer_id`; the claim name is configurable). Only the IdP may set it.
- Set the audience the backend and adapter check, and the token lifetime.
- The backend already validates signature (JWKS), issuer, audience and expiry; only the URLs and
  names change: `KEYCLOAK_ISSUER`, `KEYCLOAK_JWKS_URL`, `KEYCLOAK_AUDIENCE`.
- **Inside online banking or the mobile app** the customer is already logged in: the widget reuses
  that session's token, so there is no second login. On the public website, "Log in securely" sends
  the customer to the bank's normal login page.

### 2. Account-data adapter

Replace `account-service` with a thin read-only adapter that keeps the
[account-system contract](spec.md#account-system-mock-account-service-on-prem-the-adapter)
(`/me/balances`, `/me/transactions` with `since` and `kind`, `/me/loans`), so nothing else changes.
Two patterns:

1. **Token pass-through (preferred):** the bank's API gateway accepts the customer's access token;
   the bank's own systems decide what the customer may see.
2. **Technical account:** the adapter validates the token, takes the customer ID **only** from
   it, and calls the core systems with a read-only technical account limited to that customer.

Map the bank's transaction codes to `kind` (`own_transfer` vs `regular`); masking (last 4 digits)
happens in the adapter. Re-run metrics 11 and 12 against the adapter before any pilot user.

### 3. Front-end embedding

Embed the chat widget in the bank's website and/or online banking and app. All text comes from
the tenant config (CLAUDE.md rule 13); the widget keeps the token on the server side, as in the demo.

### 4. Knowledge content

Collect the bank's approved public documents (product sheets, fee schedules, FAQs, policies), set
their metadata in `docs.yaml` (title, type, product, effective date), ingest them, and name an owner
and review cycle per document. Ingestion supersedes old versions safely.

### 5. Logging and monitoring

Point traces and logs to the bank's tools (self-hosted Langfuse or the SIEM). Keep the rule that
no personal figures are logged, and verify it with `evals/check_traces.py` adapted to the bank's
log store.

## Security and compliance

- Vulnerability assessment / penetration test of the deployed stack.
- Data-privacy review: personal data flows (identity provider → adapter → reply; never to the
  model or logs), retention.
- Model-risk review: model cards, eval results on the bank's data, the grounding and fallback rules.
- Secrets in the bank's vault; TLS everywhere the policy requires; images scanned in the internal
  registry.
- Disable the demo-only parts: the password-grant client, test users, sample documents.

## Rollout

| Step | What happens | Output |
|---|---|---|
| 1. Discovery | Answer the checklist below with IT, security and business owners | Agreed platform, integrations and scope |
| 2. Environment | Servers and GPU, internal registry, database, network zones, secrets vault, TLS | An environment that passes the bank's hardening checks |
| 3. Install | Deploy the containers; load the models; health checks | Assistant running with sample content |
| 4. Integrate | Identity provider and account adapter; widget in a test site | End-to-end flow in the test environment |
| 5. Content | Ingest the bank's documents; tenant config (name, branding, messages) | Answers from the bank's content |
| 6. Evaluate | Full eval suite on the bank's model, hardware and documents; bank-specific questions; load test | Quality, security and latency report |
| 7. Security review | Penetration test, privacy and model-risk reviews | Findings fixed and signed off |
| 8. Pilot | Internal staff, then a limited customer group; watch handoffs and feedback | Go/no-go |
| 9. Production | High availability, runbooks, alerts, support handover | Live service |

## Discovery checklist

**Platform and hosting**
- Containers allowed? Kubernetes/OpenShift, VMs, or both? Internal registry?
- GPU servers available or to be bought? Preferred vendor and models?
- Network zones, outbound internet policy, TLS and certificate process?

**Identity**
- Which identity provider (product, version)? OIDC or SAML only?
- Can the access token carry the customer identifier? What is it called and where does it come from?
- MFA policy, token lifetime, session reuse inside online banking and the app?

**Account data**
- Which systems hold balances, transactions and loans? API gateway or ESB available?
- Can the gateway accept the customer's token, or is a technical account needed?
- Transaction codes for own-account transfers? Data freshness ("as of")?

**Channels and content**
- Public website, online banking, mobile app, staff tools: which ones, in which order?
- Who owns and approves the knowledge documents? Languages needed beyond English and Filipino?

**Operations and compliance**
- Expected chat volume (messages per day, busiest hour)?
- Logging, monitoring and retention requirements; SIEM in use?
- Required reviews and approvals (security, privacy, model risk, regulators)?
- Support hours and SLA expected from MTC?
