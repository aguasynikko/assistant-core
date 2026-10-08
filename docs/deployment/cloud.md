# Cloud setup

The whole assistant runs in the bank's own cloud account (AWS or Azure), using the provider's
managed services and AI service. The bank's login and core banking systems stay where they are,
reached over a private connection. Shared parts (integration, security, rollout, discovery
checklist, cost basis) are in the [overview](README.md); the comparison with the other setups is
[there too](README.md#comparison).

## Summary

- **What runs where:** website/widget, assistant backend, embeddings and reranker (`ml-service`),
  account adapter and monitoring as containers in the bank's cloud account; a managed PostgreSQL for
  the document index; the provider's AI service for the LLM. Login and account data come from the
  bank's data centre over a private link.
- **Cost shape:** no hardware; a monthly infrastructure bill (about USD 500–1,800 by traffic) plus
  a monthly AI bill that grows with every message.
- **Time to start:** days to weeks if the bank already has an approved cloud account; longer if the
  account, network and approvals start from zero.

## Strengths and limitations

Strengths:
- **No hardware at all**, and managed operations: database backups, patching, scaling and
  multi-zone availability come from the provider.
- **Fastest path for a bank already on AWS or Azure** (as UnionBank is on AWS): reuses its
  account, network, security tooling and approvals.
- **Any model the provider offers**, as in the hybrid setup.
- **No account data is stored in the cloud**: the adapter reads it from the bank in real time; the
  cloud database holds only the public-document index.

Limitations:
- **The broadest approval**: the whole assistant, including account figures in memory while a
  reply is built, runs in the cloud (BSP outsourcing review, data location, provider contract).
- **Two monthly bills** (infrastructure and AI) that grow with traffic.
- **Medium lock-in**: the containers move anywhere, but networking, managed services and
  infrastructure code are provider-specific.
- **Personal answers depend on the private link** to the bank's systems.

## When to choose it

The bank already runs workloads on AWS or Azure, has an approved landing zone and a cloud team,
and prefers managed operations over running servers.

## Architecture

```mermaid
flowchart LR
    subgraph Internet["Internet / customer devices"]
        C["Customers<br/>browser or mobile app"]
    end
    subgraph ACCOUNT["Bank's cloud account (Singapore / Asia-Pacific region)"]
        subgraph PUB["Public subnet"]
            LB["Load balancer + WAF"]
        end
        subgraph PRIV["Private subnets (no inbound from the internet)"]
            FE["Website + chat widget"]
            BE["Assistant backend"]
            ML["ml-service<br/>bge-m3 + reranker"]
            AD["Account-data adapter<br/>(read-only)"]
            OBS["Monitoring<br/>(self-hosted Langfuse or provider)"]
        end
        PG[("Managed PostgreSQL<br/>+ pgvector, multi-zone")]
        AI["AI service<br/>Bedrock / AI Foundry<br/>via private endpoint"]
        KV["Secrets vault"]
    end
    subgraph BANK["Bank data centre"]
        IDP["Identity provider"]
        GW["API gateway / core banking"]
    end

    C -->|HTTPS| LB --> FE --> BE
    C -->|login| IDP
    BE --> ML
    BE --> PG
    BE -->|"prompts, never figures"| AI
    BE -->|"customer token"| AD
    AD -->|"private link<br/>(VPN / Direct Connect / ExpressRoute)"| GW
    BE -.->|"verify token (private link)"| IDP
    BE -.-> OBS
    BE -.-> KV
```

- Only the load balancer is public; every service runs in private subnets.
- The AI service is reached through a **private endpoint** (AWS PrivateLink, Azure Private
  Endpoint), not over the internet.
- The **private link to the bank** (site-to-site VPN for a pilot; Direct Connect or ExpressRoute for
  production) carries only the adapter's read-only calls and the token-key lookups.
- The customer still logs in on the bank's own login page; the widget never handles passwords.

## Tech stack

| Part | AWS | Azure |
|---|---|---|
| Containers (website, backend, ml-service, adapter) | ECS on Fargate; EKS for production at scale | Azure Container Apps; AKS for production at scale |
| AI models | Amazon Bedrock | Azure AI Foundry (Azure OpenAI) |
| Knowledge index | Amazon RDS for PostgreSQL (or Aurora) with `pgvector` | Azure Database for PostgreSQL – Flexible Server with `pgvector` |
| Edge | Application Load Balancer + AWS WAF | Application Gateway with WAF, or Front Door |
| Private link to the bank | Site-to-site VPN; AWS Direct Connect | VPN Gateway; ExpressRoute |
| Private AI endpoint | VPC interface endpoint (PrivateLink) | Private Endpoint |
| Secrets | AWS Secrets Manager | Azure Key Vault |
| Monitoring | Self-hosted Langfuse container, or CloudWatch | Self-hosted Langfuse container, or Azure Monitor |
| Container images | Amazon ECR | Azure Container Registry |
| Infrastructure as code | CloudFormation or Terraform | Bicep or Terraform |

Google Cloud maps the same way (Cloud Run / GKE, Vertex AI, Cloud SQL for PostgreSQL with
`pgvector`, Cloud VPN / Interconnect) if the bank uses Google.

The application code does not change: the same container images run here, on-prem and on a laptop;
only settings and the infrastructure around them differ.

## What leaves the bank

- **To the AI service**: the same as in the hybrid setup ([details](hybrid.md#what-leaves-the-bank)):
  questions, public passages, placeholders, never account figures.
- **Into the bank's cloud account**: the whole assistant. Account figures pass through the adapter
  and backend **in memory** while a reply is built; they are not stored in the database or written
  to logs (the trace audit checks this). The database holds the public-document index only.
- Login stays at the bank's identity provider; the cloud account only checks token signatures.

## AI models

Same choice and suggestions as the [hybrid setup](hybrid.md#ai-models): the bank picks the LLM
(premium: Claude Sonnet 5.5 on Bedrock or GPT-5.6 on Azure; value: Claude Haiku or GPT-5.4-mini;
router: Haiku or GPT-5.4-nano), confirmed by the evaluation suite, the Filipino test and in-region
availability in Singapore. Embeddings and reranker stay on bge-m3 + bge-reranker-v2-m3 in the
`ml-service` container (CPU), so the document index does not depend on an outside model.

**Variant — rented GPU servers** in the cloud account running an open-weight model with vLLM (as in
the [on-prem setup](on-prem.md#ai-models)): flat cost, the bank controls the model, nothing goes to
the provider's AI service. It is expensive unless traffic is high: one H100 GPU server in Azure
Southeast Asia is about USD 9.07 an hour, **about USD 6,600 a month** (PHP ~415k) running 24/7,
roughly the price of an on-prem pilot server every year.

## Sizing

| Tier | Containers | Database | Network |
|---|---|---|---|
| Pilot | 1 replica each (about 4 vCPU and 8 GB in total) | 2 vCPU / 8 GB, one zone | 1 NAT gateway, site-to-site VPN |
| Early production | 2 replicas each, across two zones | 2 vCPU / 8 GB, two zones (standby) | 2 NAT gateways, VPN or Direct Connect / ExpressRoute |
| Large rollout | 3 replicas, larger backend | 4 vCPU / 16 GB, two zones | as above |

`ml-service` needs about 1.5–4 GB of memory per replica (both models); the backend scales with
concurrent conversations. AI capacity comes from the provider's rate limits (tokens and requests per
minute), checked against the busiest hour.

## Costing

Planning ranges, October 2026, before MTC fees ([fee items](README.md#cost-basis-shared-by-all-three)).
No one-time hardware cost.

**Monthly infrastructure**, AWS Singapore on-demand (US list price ×1.25 where no Singapore price was
found); Azure is of the same order — quote with its calculator:

| Item | Pilot | Early production | Large rollout |
|---|---:|---:|---:|
| Containers | 169 | 338 | 676 |
| Managed PostgreSQL + storage | 153 | 320 | 639 |
| Load balancer | 28 | 39 | 96 |
| Web application firewall | 20 | 30 | 60 |
| NAT gateway(s) | 48 | 101 | 146 |
| Site-to-site VPN to the bank | 46 | 46 | 46 |
| Monitoring, secrets, backups | 40 | 80 | 150 |
| **Total, USD a month** | **~500** | **~950** | **~1,800** |
| PHP a month (at 62.6) | ~31,500 | ~59,700 | ~113,400 |

Direct Connect / ExpressRoute for production comes from a telco partner and needs a quote.
Reserved capacity (1–3 years) lowers the container and database lines by roughly 30–60%.

**Monthly AI usage**, USD (PHP), by the [price tier](README.md#cost-basis-shared-by-all-three) of the
model the bank picks (same as hybrid):

| Messages a day | Value, low | Value, high | Premium, low | Premium, high |
|---|---:|---:|---:|---:|
| Pilot (500) | 8 (487) | 56 (3,479) | 111 (6,958) | 148 (9,280) |
| Early production (5,000) | 78 (4,869) | 556 (34,790) | 1,112 (69,580) | 1,482 (92,797) |
| Large rollout (50,000) | 778 (48,692) | 5,558 (347,900) | 11,115 (695,799) | 14,824 (927,967) |

**5-year view at 5,000 messages a day**: infrastructure about USD 48k–72k plus AI usage about USD
5k–90k, so roughly **USD 55k–160k** (PHP ~3.4M–10M), before MTC fees and private-link charges.

## Approvals and compliance

- **Full cloud and outsourcing review** (BSP Circular 1137): the whole assistant is hosted by the
  provider; likely *material*; due diligence; BSP approval depending on the bank's rating.
- **Data location**: the assistant and its database in Singapore / Asia-Pacific (no full PH region
  yet; AWS has a Manila Local Zone); account figures processed there in memory.
- **Provider contract** for both the cloud account and the AI service.
- **Government-owned banks**: the DICT Cloud First Policy covers GOCCs.
- Plus the shared reviews: [security and compliance](README.md#security-and-compliance).

## Effort and timeline

MTC's implementation is typically 3–6 months with a small team. The cloud setup replaces hardware
installation with infrastructure as code (network, private link, managed database, containers,
secrets, monitoring), usually built with the bank's cloud team inside its landing zone. If the bank
has no cloud account yet, the account, network and approvals come first and dominate the timeline.

## Risks

| Risk | Mitigation |
|---|---|
| Private link to the bank down | Built in: general questions keep working; personal questions get "can't reach the account system right now" with an agent offer, never a wrong login prompt; redundant links for production |
| AI service down or rate-limited | Same as hybrid: fallback model, keyword guard, template replies for balance / transactions / loans, agent handoff for general questions |
| Approval scope is large | Start in discovery; show that account data is never stored or logged in the cloud |
| Cloud bill grows | Budgets and alerts; reserved capacity; value-tier router model |
| Provider-specific infrastructure | Keep everything in containers and infrastructure as code; the same images run on-prem |
