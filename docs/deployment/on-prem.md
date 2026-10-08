# On-prem setup

Every part of the assistant, including the AI models, runs on the bank's own servers in its own
data centre. Nothing leaves the bank. Shared parts (integration, security, rollout, discovery
checklist, cost basis) are in the [overview](README.md); the comparison with the other setups is
[there too](README.md#comparison).

Readers: MTC engineers and the bank's IT, security and architecture teams. The target platform,
identity provider and core-banking interfaces are not known yet, so this is the target design; an
install runbook follows once the bank's platform is chosen.

## Summary

- **What runs where:** website/widget in the bank's DMZ; assistant, AI model server (GPU),
  embeddings and database in the bank's internal zones; login and account data from the bank's own
  systems.
- **Cost shape:** high one-time hardware cost (GPU servers), then almost nothing per message.
- **Time to start:** weeks to months, mostly GPU procurement and installation.

## Strengths and limitations

Strengths:
- **No customer data leaves the bank**, not even questions about public products; the easiest
  setup to approve for strict data rules.
- **Flat cost**: no per-message fee; cheaper than a premium cloud model from roughly
  10,000–26,000 messages a day ([break-even](#break-even)).
- **No lock-in**: open-weight models and an open-source stack; the bank pins the model version.
- **No outside dependency** at runtime: works without internet access.

Limitations:
- **High upfront cost and lead time** for GPU servers.
- **Open-weight models only**; the most capable proprietary models are not available on-prem.
- **Fixed capacity**: sized for the busiest hour; more traffic means more GPUs.
- **The bank runs GPU servers** (with MTC support): drivers, monitoring, model upgrades.

## When to choose it

The bank's data rules do not allow customer questions to leave its network, it has (or wants) its
own data centre capacity, or it expects high traffic with a high-quality model.

## Architecture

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
        ML["ml-service<br/>bge-m3 + reranker"]
        LLM["vLLM inference server<br/>(GPU, OpenAI-compatible)"]
        OBS["Observability<br/>(self-hosted or bank SIEM)"]
        AD["Account-data adapter<br/>(read-only)"]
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
    BE -->|"customer token"| AD --> GW --> CBS
    BE -.->|"verify token"| IDP
    BE -.->|"traces, no personal data"| OBS
```

- Only the DMZ is reachable from the internet; the backend, model server and database are not.
- The backend is the only component that talks to the model server, the database and the adapter.
  Traffic is TLS inside the bank too, if its policy requires it.
- No outbound internet access at runtime. Container images come from the bank's internal registry
  (mirrored once); model weights are copied in once and verified by checksum.

## Tech stack

| Part | Demo | On-prem | Effort |
|---|---|---|---|
| AI models (router + answers) | Groq cloud, gpt-oss (demo only) | Open-weight model of the bank's choice on its GPU servers, served by **vLLM** (OpenAI-compatible) | Configuration; re-run evals |
| Embeddings / reranker | `ml-service` on CPU, reranker off | Same container (bge-m3 + bge-reranker-v2-m3) on a GPU or a larger CPU server; **reranker on** | Configuration; evaluate the reranker |
| Knowledge index | Postgres + pgvector container | Bank-managed PostgreSQL with `pgvector`, or the same container on a bank VM | Configuration |
| Knowledge documents | Fictional sample documents | The bank's approved public documents | Content work + ingestion; owners sign off |
| Login | Keycloak (stand-in) | **The bank's identity provider** (OIDC; SAML through a bridge if needed), with its MFA | Configuration + one claim mapping |
| Account data | Mock `account-service` | **Read-only adapter** to core banking / API gateway / ESB / data warehouse | Integration work |
| Website / app | Demo Next.js site | Chat widget embedded in the bank's website, online banking and/or app | Integration work |
| Observability | Langfuse Cloud | Self-hosted Langfuse (open source) or the bank's logging and SIEM | Configuration |
| Edge | — | The bank's load balancer / WAF in the DMZ | Configuration |
| Hosting | Docker Compose on a laptop | One of the [platform options](#platform-options) | Platform work |

### Platform options

| Option | What it is | Good for | Notes |
|---|---|---|---|
| A. Containers on VMs | The same `docker-compose.yml` (or Podman) on 2–3 VMs plus a GPU server | Pilot; fastest path | Simple; scaling and failover are manual |
| B. Kubernetes / OpenShift | Each service as a deployment; GPU node for vLLM (vLLM's Production Stack Helm charts add routing between GPU servers and monitoring) | Production; high availability | Needs the bank's platform team |
| C. VMs without containers | Python, Node and PostgreSQL installed directly | Banks that forbid containers | Possible, but more install and patch work |

## What leaves the bank

Nothing. Questions, documents, account data, logs and the AI models all stay inside the bank's
network; no public AI service is called.

## AI models

The LLM is the bank's choice ([why](README.md#ai-models)); on-prem it must be an **open-weight**
model the bank can download, check and run. Suggestions (October 2026), to be confirmed with the
evaluation suite and the Filipino test on the bank's documents:

| Suggestion | Why | Size class |
|---|---|---|
| **SEA-LION** (AI Singapore): Nemotron-SEA-LION v4.8 (30B or 120B, Sep 2026) or Gemma-SEA-LION v4.5 | Trained for Southeast Asian languages, Filipino included; the earlier v4 ranked first for Filipino on the SEA-HELM leaderboard | Mid-size or large |
| **Qwen 3.5**, about 27B | Strong open multilingual family, Apache 2.0, well supported by vLLM | Mid-size |
| **gpt-oss-120b / 20b** | Measured in the demo (faithfulness 97.6%, intent 100%), so a known baseline | Large / small |

Router: a small model from the same family. Embeddings and reranker are fixed: bge-m3 +
bge-reranker-v2-m3 in our `ml-service` container.

Install path: download on a connected machine (`huggingface-cli download …`), check checksums and
licences with the bank's security team, transfer through the bank's approved channel, serve with
vLLM. **vLLM** (official image `vllm/vllm-openai`, run with `--ipc=host`) exposes an
OpenAI-compatible API (`/v1/chat/completions`); `--api-key` restricts the server to the backend.

**Assistant settings** (LiteLLM's `hosted_vllm/` provider, no code change):

```
LLM_ROUTER_MODEL=hosted_vllm/<router-model>
LLM_ANSWER_CHAIN=hosted_vllm/<answer-model>,hosted_vllm/<fallback-model>
HOSTED_VLLM_API_BASE=http://<gpu-server>:8000/v1
HOSTED_VLLM_API_KEY=<from the bank's secrets vault>
USE_RERANKER=true
```

Verify on the bank's hardware during the install ([rollout](README.md#rollout) step 3) that LiteLLM
picks up the API base for both router and answer calls.

## Sizing

GPU size is set by the **model size** and the **busiest hour** (about 15% of a day's messages), not
by the model's brand. Indicative; confirm with a load test.

| Tier | Model server | Application | Database |
|---|---|---|---|
| Budget pilot | 1 server, 1 GPU with 24–48 GB (L4, L40S): a small or mid-size model (up to ~35B, quantized) | 1–2 VMs (8 vCPU, 16–32 GB RAM): backend, embeddings, website, adapter | Existing PostgreSQL or 1 VM (4 vCPU, 16 GB, SSD) |
| Pilot | 1 server, 1 GPU with 80–96 GB (H100 80 GB, RTX PRO 6000 96 GB): a large model (~100B+ MoE) or a mid-size model with room for many conversations | as above | as above |
| Production | 2 GPU servers, each able to carry the full load (H100, or H200 for heavy traffic) | 2–3 VMs or a cluster with ≥ 2 replicas per service | Bank-managed PostgreSQL with replication and backups |

The pilot load test (2–5 questions per second with the evaluation questions) turns these estimates
into measured capacity before production hardware is ordered.

## Costing

Planning ranges, October 2026, before MTC fees ([fee items](README.md#cost-basis-shared-by-all-three)).
On-prem has **no per-message cost**: the bank pays for hardware once and for running it.

**One-time hardware** (approximate list-level; needs vendor quotes):

| Tier | Hardware | USD | PHP (at 62.6) |
|---|---|---|---|
| Budget pilot | 1 server, 1 GPU of 24–48 GB | ~10k–25k | ~0.6M–1.6M |
| Pilot | 1 server, 1 GPU of 80–96 GB | ~40k–80k | ~2.5M–5.0M |
| Production | 2 GPU servers (one can fail) + app servers | ~100k–200k | ~6.3M–12.5M |

GPU choice, by memory:

| GPU | Memory | Fits | Notes |
|---|---|---|---|
| NVIDIA H100 | 80 GB | Large models (~100B+ MoE, quantized) on one card | Standard in data centres |
| NVIDIA H200 | 141 GB | Large models with lots of room | Large rollouts; pricier |
| NVIDIA RTX PRO 6000 (Blackwell, server) | 96 GB | Large models on one card | Best value for pilot and early production |
| NVIDIA L40S | 48 GB | Mid-size models; large ones need two cards | Workable |
| L4 / A10 | 24 GB | Small models only | Budget pilot |

**Running cost**: power, cooling and hardware support, roughly 10–20% of the hardware price a year,
plus MTC's yearly licence and support. Over a 5-year life, production works out to about
**USD 35k–70k a year** (PHP ~2.2M–4.4M) before MTC fees, whatever the traffic up to the GPUs'
capacity.

**5-year view (production)**: about USD 175k–350k (PHP ~11M–22M) for hardware and running costs.

### Break-even

Against the cloud AI tiers in the [cost basis](README.md#cost-basis-shared-by-all-three), on-prem
production (USD 35k–70k a year) becomes cheaper above these volumes:

| Cloud AI tier it replaces | On-prem is cheaper from |
|---|---|
| Premium, high (GPT-5.6 Terra class) | ~10,000–19,000 messages a day |
| Premium, low (Claude Sonnet class) | ~13,000–26,000 messages a day |
| Value, high (Haiku / mini class) | ~26,000–52,000 messages a day |
| Value, low (open models served in the cloud) | ~185,000–370,000 messages a day (practically never) |

So against a premium model on-prem pays for itself at moderate traffic; against a value-tier model
the case for on-prem is data policy, not price.

## Approvals and compliance

Standard internal review: security (VAPT), data privacy, model risk; no outsourcing review for the
AI. Shared items: [security and compliance](README.md#security-and-compliance).

## Effort and timeline

MTC's implementation is typically 3–6 months with a small team (project lead, 2–3 developers,
QA/security). On-prem adds GPU procurement (weeks to months of lead time), data-centre installation
and model transfer. Integration with the bank's login and core systems is the largest unknown.

## Risks

| Risk | Mitigation |
|---|---|
| GPU lead time delays the pilot | Start the pilot on the hybrid setup, or on a budget-pilot GPU |
| Open models trail the best proprietary ones | Evaluate on the bank's documents; pick the best-scoring open model; upgrade by settings |
| Capacity sized wrong | Pilot load test before ordering production GPUs |
| GPU operations are new to the bank's IT | MTC support and runbooks; Kubernetes GPU operators where available |
