# Hybrid setup

The assistant runs on the bank's own servers; only the AI model is used as a cloud service (AWS
Bedrock or Azure AI Foundry). The bank buys no GPUs. Shared parts (integration, security, rollout,
discovery checklist, cost basis) are in the [overview](README.md); the comparison with the other
setups is [there too](README.md#comparison).

## Summary

- **What runs where:** everything as in the [on-prem setup](on-prem.md) except the GPU model
  server: website/widget, assistant backend, embeddings and reranker (`ml-service`), database,
  account adapter and monitoring stay on bank servers. The backend calls a cloud AI service over an
  approved, encrypted route.
- **Cost shape:** low upfront (application servers only, often existing VMs), then a monthly AI
  bill that grows with every message.
- **Time to start:** days to weeks, once the bank approves the AI service.

## Strengths and limitations

Strengths:
- **No GPU purchase or GPU operations**: the cheapest and fastest way to start.
- **Any model the provider offers**, including the most capable ones; upgrades come from the
  provider (followed by a re-run of the evals).
- **Most data stays in the bank**: account data, the document index, logs and login never leave;
  the AI model never receives account figures.
- **Scales with traffic** without buying hardware; a good pilot setup before choosing production.
- **Keeps working when the AI service is down** for the most common personal questions (see
  [risks](#risks)).

Limitations:
- **Customer questions and public document passages go to the cloud provider**; this needs the
  bank's cloud and outsourcing approval and a data-location decision (no full PH region yet).
- **The monthly bill grows with every message**; at high traffic with a premium model, on-prem
  becomes cheaper ([break-even](on-prem.md#break-even)).
- **Depends on the internet route and the provider**: rate limits, outages, model retirements.

## When to choose it

The bank allows a cloud AI service for questions about its public products, wants to start without
buying GPUs, or wants to pilot first and decide production with real traffic.

## Architecture

```mermaid
flowchart LR
    subgraph Internet["Internet / customer devices"]
        C["Customers<br/>browser or mobile app"]
    end
    subgraph BANK["Bank data centre"]
        subgraph DMZ["DMZ"]
            WAF["Load balancer / WAF"]
            FE["Website + chat widget"]
        end
        subgraph APP["Application zone"]
            BE["Assistant backend"]
            ML["ml-service<br/>bge-m3 + reranker"]
            AD["Account-data adapter<br/>(read-only)"]
            OBS["Observability"]
            PX["Egress proxy / firewall<br/>allowlist: AI endpoint only"]
        end
        subgraph DATA["Data zone"]
            PG[("PostgreSQL + pgvector")]
        end
        subgraph CORE["Bank core systems"]
            IDP["Identity provider"]
            GW["API gateway / core banking"]
        end
    end
    subgraph CLOUD["Cloud provider (Singapore / Asia-Pacific region)"]
        AI["AI service<br/>AWS Bedrock or Azure AI Foundry"]
    end

    C -->|HTTPS| WAF --> FE --> BE
    C -->|login| IDP
    BE --> ML
    BE --> PG
    BE -->|"customer token"| AD --> GW
    BE -.->|"verify token"| IDP
    BE -.-> OBS
    BE -->|"prompts: question, public passages,<br/>placeholders — never figures"| PX
    PX -->|"TLS over internet, or private link<br/>(Direct Connect / ExpressRoute / VPN)"| AI
```

- The only new network path compared with on-prem is **backend → AI service**, outbound only,
  through the bank's egress proxy or firewall with an allowlist of the provider's endpoint.
- Two ways to reach it: **TLS over the internet** (simplest), or a **private connection**: AWS
  PrivateLink endpoint for Bedrock over Direct Connect or a site-to-site VPN; Azure Private Endpoint
  over ExpressRoute or a VPN.
- Nothing in the cloud can call into the bank.

## Tech stack

| Part | Hybrid | Same as on-prem? |
|---|---|---|
| AI models (router + answers) | Cloud AI service: **AWS Bedrock** or **Azure AI Foundry** (Azure OpenAI), model of the bank's choice, called through LiteLLM | No |
| Embeddings / reranker | `ml-service` container on a CPU server (bge-m3 + bge-reranker-v2-m3, reranker on) | Yes |
| Knowledge index | Bank PostgreSQL with `pgvector` or the container on a VM | Yes |
| Login | The bank's identity provider | Yes |
| Account data | Read-only adapter to the bank's systems | Yes |
| Website / app | Widget embedded in the bank's channels | Yes |
| Observability | Self-hosted Langfuse or the bank's SIEM | Yes |
| Hosting | Containers on VMs (no GPU server) or the bank's Kubernetes | Yes, without GPUs |
| New | Egress allowlist; optional private link; provider account and contract | — |

## What leaves the bank

Only what the AI model is sent, per message:

| Call | Sent to the AI service | Never sent |
|---|---|---|
| Router | The customer's message and their recent messages in the session (typed account or card numbers already replaced by `[number removed]`) | Login token, identity, account data |
| Answer writer (general questions) | The question and up to 5 passages from the bank's **public** documents | Anything personal beyond what the customer typed |
| Personal-reply writer (calculation questions) | The question, placeholder names (such as `{money_out}`) with their meaning, and direction words ("more money out than in") | Any amount, date, account number or transaction (code fills them in after the reply comes back) |

Customers can still type personal details in a question (a name, an address); the bank's privacy
review should treat questions as possibly personal. The provider's no-training and data-retention
terms go into the contract review.

## AI models

The LLM is the bank's choice ([why](README.md#ai-models)). Suggestions (October 2026), to be
confirmed with the evaluation suite and the Filipino test on the bank's documents, and checked for
**in-region availability in Singapore** (several are only confirmed for other regions or "global"
routing):

| Provider | Premium | Value | Router |
|---|---|---|---|
| AWS Bedrock | **Claude Sonnet 5.5** (launched Sep 28, 2026; ~USD 2 / 10 per million tokens) | Claude Haiku (latest on Bedrock); open models served by Bedrock | Claude Haiku |
| Azure AI Foundry | **GPT-5.6** (Terra tier; Luna as a cheaper tier) | GPT-5.4-mini (listed by Microsoft in Southeast Asia) | GPT-5.4-nano |

Google Cloud (Vertex AI, Gemini models) works the same way through LiteLLM if the bank uses Google.

Embeddings and reranker stay on bge-m3 + bge-reranker-v2-m3 on the bank's servers, so the document
index never leaves the bank and changing the LLM never means re-indexing.

**Assistant settings** (LiteLLM providers, no code change; credentials from the bank's vault):

```
# AWS Bedrock (IAM role or access keys)
LLM_ROUTER_MODEL=bedrock/<router-model-id>
LLM_ANSWER_CHAIN=bedrock/<answer-model-id>,bedrock/<fallback-model-id>
AWS_REGION_NAME=ap-southeast-1

# or Azure (Azure OpenAI deployments)
LLM_ROUTER_MODEL=azure/<router-deployment>
LLM_ANSWER_CHAIN=azure/<answer-deployment>,azure/<fallback-deployment>
AZURE_API_BASE=https://<resource>.openai.azure.com
AZURE_API_KEY=<from the bank's vault>
AZURE_API_VERSION=<current version>

USE_RERANKER=true
```

Pick the provider's **in-region** processing option (AWS In-Region inference, an Azure regional
deployment) over "global" routing if the bank's data-location rules require it; it costs slightly
more per token.

## Sizing

Application servers only, as in the on-prem setup without the GPU server:

| Tier | Application | Database |
|---|---|---|
| Pilot | 1–2 VMs (8 vCPU, 16–32 GB RAM): backend, ml-service, website, adapter | Existing PostgreSQL or 1 VM (4 vCPU, 16 GB, SSD) |
| Production | 2–3 VMs or a cluster with ≥ 2 replicas per service | Bank-managed PostgreSQL with replication and backups |

The AI capacity comes from the provider; check the account's rate limits (tokens and requests per
minute) against the busiest hour (about 7,500 messages an hour at 50,000 a day).

## Costing

Planning ranges, October 2026, before MTC fees ([fee items](README.md#cost-basis-shared-by-all-three)).

**One-time**: application servers. Usually existing virtualisation capacity in the bank (no new
cost); if new hardware is needed, roughly USD 10k–30k for 2–3 application servers (estimate; needs
vendor quotes). No GPUs.

**Monthly AI usage**, USD (PHP), by the [price tier](README.md#cost-basis-shared-by-all-three) of the
model the bank picks:

| Messages a day | Value, low | Value, high | Premium, low | Premium, high |
|---|---:|---:|---:|---:|
| Pilot (500) | 8 (487) | 56 (3,479) | 111 (6,958) | 148 (9,280) |
| Early production (5,000) | 78 (4,869) | 556 (34,790) | 1,112 (69,580) | 1,482 (92,797) |
| Large rollout (50,000) | 778 (48,692) | 5,558 (347,900) | 11,115 (695,799) | 14,824 (927,967) |

In-region processing adds roughly 5–10%. Using a value-tier model for the router alone lowers the
premium figures somewhat.

**Connectivity** (monthly): nothing extra over the bank's existing internet egress; a site-to-site
VPN to the provider is about USD 40–50 (PHP ~2,500–3,100); Direct Connect / ExpressRoute through a
telco partner needs a quote.

**5-year view at 5,000 messages a day**: AI usage about USD 5k (value, low) to 90k (premium, high),
plus application servers (USD 0–30k) and any private connection.

## Approvals and compliance

- **Cloud and outsourcing review** for the AI service (BSP Circular 1137): likely a *material*
  arrangement; due diligence on the provider; BSP approval depending on the bank's rating.
- **Data location**: questions and public passages processed in Singapore / Asia-Pacific; in-region
  option if required.
- **Provider contract**: no training on the bank's data, retention, incident notification.
- Plus the shared reviews: [security and compliance](README.md#security-and-compliance).

The scope to approve is narrower than the full cloud setup: no account data, no document index and
no logs in the cloud.

## Effort and timeline

MTC's implementation is typically 3–6 months with a small team; hybrid removes GPU procurement and
installation, so a pilot can start as soon as the AI service is approved and the egress route is
open. Integration with the bank's login and core systems is still the largest unknown.

## Risks

| Risk | Mitigation |
|---|---|
| AI service down or rate-limited | Built in: a second model in the chain; if no model answers, the keyword guard routes messages, balance / transaction / loan replies still work (code templates, no AI), calculation replies fall back to templates, and general questions get an apology with an agent handoff |
| Approval takes long | Start the approval in discovery; scope it to public-document questions |
| Cost grows faster than expected | Monthly usage alerts; a value-tier model for the router; re-check the [break-even](on-prem.md#break-even) with real traffic |
| Model retired or changed by the provider | Pin model versions; re-run the evals before switching (settings only) |
| Customers type personal details in questions | Masking of typed numbers; privacy review treats questions as possibly personal; provider terms |
