# Deployment setups

How the assistant runs at a bank: three setups, from "nothing leaves the bank" to "the whole
assistant in the bank's cloud account". The software, the security rules and the behaviour
([spec.md](../spec.md)) are the same in all three; what changes is **where each part runs** and
**what the bank pays for**. The demo as built is in [architecture.md](../demo-setup/architecture.md); terms
follow [GLOSSARY.md](../../GLOSSARY.md).

| Setup | In one sentence | Details |
|---|---|---|
| **On-prem setup** | Every part, including the AI models, runs on the bank's own servers; nothing leaves its data centre. | [on-prem/](on-prem/README.md) |
| **Hybrid setup** | The assistant runs on the bank's servers; only the AI model is used as a cloud service (AWS or Azure). | [hybrid/](hybrid/README.md) |
| **Cloud setup** | The whole assistant runs in the bank's own cloud account; the bank's core systems stay where they are. | [cloud/](cloud/README.md) |

```mermaid
flowchart LR
    OP["<b>On-prem</b><br/>everything on bank servers<br/>incl. AI models on bank GPUs"]
    HY["<b>Hybrid</b><br/>assistant on bank servers<br/>AI model as a cloud service"]
    CL["<b>Cloud</b><br/>assistant in the bank's<br/>cloud account"]
    OP -->|"move the AI model out"| HY -->|"move the assistant out"| CL
```

Read left to right: each step moves one more part into the cloud. Login and core banking stay with
the bank in every setup.

## Contents

- [Comparison](#comparison) · [Which setup fits which bank](#which-setup-fits-which-bank)
- [What stays the same in every setup](#what-stays-the-same-in-every-setup) · [Production goals](#production-goals)
- [AI models](#ai-models) ([judge and quality sampling](#judge-and-quality-sampling)) · [Cost basis](#cost-basis-shared-by-all-three)
- [Integration](#integration) · [Security and compliance](#security-and-compliance)
- [Rollout](#rollout) · [Discovery checklist](#discovery-checklist) · [Sources](#sources)

## Comparison

The single place for factor-by-factor detail; each setup doc lists its strengths and limitations
and links here. Costs are planning ranges at early-production traffic (5,000 messages a day),
October 2026 list prices, before MTC fees ([cost basis](#cost-basis-shared-by-all-three)).

| Factor | On-prem | Hybrid | Cloud |
|---|---|---|---|
| Where the assistant runs | Bank servers | Bank servers | Bank's cloud account (AWS / Azure) |
| Where the AI model runs | Bank GPU servers | Cloud provider's AI service | Cloud provider's AI service |
| What leaves the bank | Nothing | What the AI model is sent: customer questions (typed account numbers masked), retrieved passages of public documents, placeholder names and direction words — never account figures | Everything the assistant handles sits in the bank's cloud account, including account figures while a reply is built (in memory, never logged) |
| Upfront cost | High: GPU servers, about USD 100k–200k for production | Low: app servers only (often existing VMs) | None |
| Monthly cost | Almost none (power, cooling, hardware support) | AI usage: about USD 80–1,500 | Infrastructure about USD 800–1,200 + AI usage about USD 80–1,500 |
| Cost as usage grows | Flat until the GPUs are full | Grows with every message | Grows with every message |
| Time to start | Weeks to months (GPU procurement, install) | Days to weeks | Days to weeks (if the bank already has a cloud account) |
| Approvals | Standard internal review | Cloud and outsourcing review for the AI service; data location | Full cloud and outsourcing review (BSP Circular 1137); data location; provider contract |
| AI model choice | Open-weight models only | Any model the provider offers, including the most capable | Same as hybrid |
| Model upgrades | Bank downloads, checks and installs (MTC supports) | Provider releases; bank re-runs the evals | Same as hybrid |
| Judge (grades answers) | A second open model, another family, on the same GPUs (offline runs off-hours) | Another-family model from the same provider, through the same route | Same as hybrid, inside the bank's account |
| Capacity at peak | Fixed by the GPUs; sized for the busiest hour | Scales with the provider; rate limits apply | Scales; rate limits apply |
| Who maintains it | Bank IT + MTC, including GPU servers | Bank IT + MTC; provider runs the AI | Bank cloud team + MTC; provider runs the AI and managed services |
| Lock-in | None: open models and stack | Low: switching provider is a setting + re-test | Medium: managed services and networking are provider-specific; the containers are not |
| Fits best | Strict data rules, large customer base, existing data centre | Fast start without GPUs; bank allows cloud AI for public-document questions | Bank already runs on AWS or Azure; wants managed operations |

## Which setup fits which bank

- **Data must never leave the bank** (or the cloud review would take too long) → **on-prem**.
- **Wants to start fast and cheap, has servers but no GPUs, and may use a cloud AI service**
  → **hybrid**. Common path: pilot on hybrid, decide production with real traffic.
- **Already runs core workloads on AWS or Azure** (as UnionBank does on AWS) → **cloud**.
- **High traffic with a premium model**: on-prem becomes cheaper from roughly 10,000–26,000
  messages a day; against value-tier models it stays more expensive at any realistic volume, so
  there the case for on-prem is data policy, not price ([break-even](on-prem/README.md#break-even)).

LandBank's platform is not known yet; the [discovery checklist](#discovery-checklist) settles it.

## What stays the same in every setup

- **Same software, different settings.** Every component is a container, every AI call goes through
  one module (LiteLLM), and bank-specific content lives in a tenant folder.
- **The security rules carry over unchanged:** identity only from a validated login token,
  read-only account access, no personal figures in logs, answers only from approved documents, and
  the AI model never sees personal figures (it writes with placeholders; code fills in the figures,
  [ADR 0001](../adr/0001-llm-writes-personal-replies-without-figures.md)).
- **The bank's systems stay in charge:** login is the bank's identity provider; account data comes
  through the bank's approved interfaces, read-only; logs go where the bank's policy says.
- **The behaviour is the same:** [spec.md](../spec.md), plus its
  [production requirements](../spec.md#production-requirements-at-a-bank).

## Production goals

The same stages in every setup:

| Stage | Goal | Done when |
|---|---|---|
| Discovery | Agree the setup, platform, integrations, scope and channels with the bank | The [discovery checklist](#discovery-checklist) is answered and signed off |
| Pilot | Internal staff (then a small customer group) use it in the chosen setup | Eval suite passes on the bank's model and documents; security review passed; go/no-go |
| Production | All customers on the chosen channels | High availability, monitoring and alerts, support handover with an SLA, runbooks |
| Operation | Content and models stay current | Document owners and review cycle in place; model and document changes re-run the eval suite with the judge; optional quality sampling reviewed weekly |

## AI models

**The large language model (LLM) is the bank's choice.** It is set in configuration (`LLM_*`
settings), and any choice is followed by a re-run of the evaluation suite and the Filipino test on
the bank's documents. The demo runs gpt-oss on Groq only because those were the models Groq offered
for free; it is not a recommendation for production. Each setup doc lists **suggested** models for
that setup.

The assistant uses an LLM for three jobs:

| Job | What it needs |
|---|---|
| Router: sorts each message (general, personal, off-topic, trick attempt) | Fast, reliable structured output; a small model is enough |
| Answer writer: general answers from the bank's documents, with sources | Quality, faithfulness to the passages, English and Filipino |
| Personal-reply writer: worded replies to calculation questions, from placeholders | Same model as the answer writer |

**Embeddings and reranker are fixed in every setup**: `BAAI/bge-m3` (embeddings, MIT licence) and
`BAAI/bge-reranker-v2-m3` (reranker, Apache 2.0), served by the assistant's own `ml-service`
container. The embeddings are tested in the demo (finds the right document 100%, English and
Filipino). The reranker is built in but was **off** on the demo laptop (not enough memory); it is
switched on in every bank setup and must pass the evaluation before go-live. Keeping both in our
container means no per-use embedding fee, no re-indexing when the LLM changes, and the document
index never depends on an outside service.

### Judge and quality sampling

The **judge** is a second AI model that grades general-question answers against the passages they
came from: faithful to the sources, correct, relevant, citing the right document. The demo already
has one (`evals/run_evals.py --judge`, metrics 4–7 in [spec.md](../spec.md#acceptance-criteria-metrics));
in a bank setup it is used in two ways and never a third:

| Use | When | In every setup? |
|---|---|---|
| **Offline evaluation** | Before go-live, and again after any change of model or documents, on the eval set | Yes |
| **Quality sampling** | In production, after the pilot: about 5% of real general-question answers graded after they were sent; the customer never waits for it | Optional |
| Live gate (grade every answer before the customer sees it) | — | **No**: it would roughly double the time and AI cost per answer, and Path A already hands off to an agent when retrieval confidence is low or an answer cites nothing |

Rules in every setup:

- **Another family, same boundary.** The judge comes from a different model family than the model
  that answers (a model grades its own family too kindly), and it runs inside the same data
  boundary: on-prem on the bank's GPUs, hybrid through the same provider and route, cloud inside
  the bank's account. The bank picks it; each setup doc gives examples.
- **General questions only.** The judge never sees personal questions or replies: their figures
  stay out of every AI model ([ADR 0001](../adr/0001-llm-writes-personal-replies-without-figures.md)),
  and a templated reply has nothing to judge. Sampled questions are already masked (typed account
  numbers removed).
- **Checked against people first.** Before the judge's scores count, bank staff (product or
  compliance owners) hand-grade about 20 judged answers; agreement must be at least 85% (metric 17;
  the demo's judge agreed 100%). Repeat when the judge model changes.
- **Someone acts on it.** Quality sampling feeds a weekly report to the bank's document owners, with
  MTC support copied; a score below target over 7 days, or one document recurring in failed answers,
  triggers a review. It runs in the existing [Monitoring](#5-monitoring-logs-traces-metrics) block.

Cost: an offline run is about 0.2M tokens (under USD 1 at any tier); quality sampling at 5% adds
about **4% to the AI bill** ([cost basis](#cost-basis-shared-by-all-three)).

## Cost basis (shared by all three)

**Tokens per message**, measured on the demo (they change by roughly ±20% with another model):

| Message | Tokens (input + output) | Steps |
|---|---|---|
| General question | ~3,400 | router ~850 + answer ~2,600 |
| Personal question, simple (balance, transactions, loan status) | ~850 | router only; a code template writes the reply |
| Personal question, calculation (money in/out, next payment…) | ~1,500 | router + personal-reply writer ~650 |
| **Average message** (70% general, 20% simple, 10% calculation) | **~2,700** | |

**Traffic scenarios** (the bank's real volume is the key input; the busiest hour carries about 15%
of a day's messages, and sets the GPU size on-prem):

| Scenario | Messages a day | Busiest hour |
|---|---|---|
| Pilot (internal staff) | 500 | ~75 messages (about 1 every 50 s) |
| Early production | 5,000 | ~750 messages (about 1 every 5 s) |
| Large rollout | 50,000 | ~7,500 messages (about 2 a second) |

**LLM price tiers** (cloud AI services, USD per million tokens, input / output, October 2026 list
prices). Ranges, not an average: the tier the bank picks moves the bill by up to 20×.

| Tier | Input / output | Examples (suggestions only) |
|---|---|---|
| Value, low | 0.15 / 0.60 | Open models served by the provider |
| Value, high | 1.00 / 5.00 | Small proprietary models (Claude Haiku, GPT-5.x mini class) |
| Premium, low | 2.00 / 10.00 | Claude Sonnet 5.5 class |
| Premium, high | 2.50 / 15.00 | GPT-5.6 Terra class |

**Judge**: quality sampling at 5% of general answers adds about 4% to the AI bill (early
production: about USD 3–60 a month, by tier); an offline evaluation run costs under USD 1. On-prem
it uses spare GPU time.

**Exchange rate**: PHP 62.6 per USD (BSP reference rate, Sep 8, 2026); refresh before presenting.

All figures come from [`costs.py`](costs.py) (`python docs/deployment/costs.py`), which holds every
assumption; change it when the bank's traffic, model and prices are known. **Planning ranges, not
quotes**: cloud prices need the provider's calculator for the bank's region and contract; hardware
needs vendor quotes. The same figures, written for management, are in the
[costing guide](AI_Customer_Assistant_Commercial_and_Costing_Guide.docx) (Word; its break-even chart
is drawn by [`make_breakeven_chart.py`](make_breakeven_chart.py)).

**MTC's fees apply to all three setups** and are set by MTC management (no amounts here):

| # | Item | Type | On-prem | Hybrid | Cloud |
|---|---|---|---|---|---|
| 1 | Discovery and design | One-time | ✓ | ✓ | ✓ |
| 2 | Implementation and integration (login, account adapter, branding, languages, channels) | One-time | ✓ | ✓ | ✓ |
| 3 | Knowledge base setup | One-time | ✓ | ✓ | ✓ |
| 4 | Installation | One-time | In the data centre, incl. GPU servers | On bank VMs, no GPUs | In the cloud account (infrastructure as code) |
| 5 | Testing and security support (evals, VAPT support, UAT) | One-time | ✓ | ✓ + cloud review support | ✓ + cloud review support |
| 6 | Training, handover, go-live support | One-time | ✓ | ✓ | ✓ |
| 7 | Software licence | Yearly | ✓ | ✓ | ✓ |
| 8 | Support and maintenance with SLA | Yearly | ✓ | ✓ | ✓ |
| 9 | Managed service (MTC operates and monitors) | Monthly, optional | Optional | Optional | Optional |
| 10 | Change requests | Per request | Optional | Optional | Optional |

The bank also pays its own staff time (IT, security, content approvers) and any external audits in
every setup. No per-question fee is paid to MTC, and the open-source stack has no licence fees.

## Integration

The same five pieces of work in every setup; only the network path differs (see each setup doc).

### 1. Identity provider

- Register the assistant (website/widget) as an OIDC client: Authorization Code + PKCE, redirect
  URIs, web origins.
- Put the **customer identifier as the core systems know it** into the access token as a claim
  (the demo calls it `customer_id`; the claim name is configurable). Only the IdP may set it.
- Set the audience the backend and adapter check, and the token lifetime.
- The backend already validates signature (JWKS), issuer, audience and expiry, caches the signing
  keys and fetches them at startup; only the URLs and names change: `KEYCLOAK_ISSUER`,
  `KEYCLOAK_JWKS_URL`, `KEYCLOAK_AUDIENCE`.
- **Inside online banking or the mobile app** the customer is already logged in: the widget reuses
  that session's token, so there is no second login. On the public website, "Log in securely" sends
  the customer to the bank's normal login page.

### 2. Account-data adapter

Replace `account-service` with a thin read-only adapter that keeps the
[account-system contract](../spec.md#account-system-mock-account-service-on-prem-the-adapter)
(`/me/balances`, `/me/transactions` with `since` and `kind`, `/me/loans`), so nothing else changes.
Two patterns:

1. **Token pass-through (preferred):** the bank's API gateway accepts the customer's access token;
   the bank's own systems decide what the customer may see.
2. **Technical account:** the adapter validates the token, takes the customer ID **only** from
   it, and calls the core systems with a read-only technical account limited to that customer.

Map the bank's transaction codes to `kind` (`own_transfer` vs `regular`); masking (last 4 digits)
happens in the adapter. The adapter's data source can be core banking, the data warehouse or
existing reporting views (for example Qlik), as long as it is read-only. Re-run metrics 11 and 12
against the adapter before any pilot user.

### 3. Front-end embedding

Embed the chat widget in the bank's website and/or online banking and app. All text comes from
the tenant config; the widget keeps the token on the server side, as in the demo.

### 4. Knowledge content

Collect the bank's approved public documents (product sheets, fee schedules, FAQs, policies), set
their metadata in `docs.yaml` (title, type, product, effective date), ingest them, and name an owner
and review cycle per document. Ingestion supersedes old versions safely.

### 5. Monitoring (logs, traces, metrics)

Every setup has one **Monitoring** block, the same in all three diagrams. What changes is only
where it runs:

| Setup | Where monitoring runs |
|---|---|
| On-prem | The bank's SIEM / logging; optional self-hosted Langfuse for AI traces |
| Hybrid | Same as on-prem: on the bank's servers (only the AI model is in the cloud) |
| Cloud | CloudWatch / Azure Monitor or the bank's SIEM; optional self-hosted Langfuse in the cloud account |

What it covers:

| Kind | What | Why |
|---|---|---|
| Logs | Service logs, errors, rejected logins, refused requests | Operations, security monitoring, the bank's retention rules |
| Traces | Per message: how it was routed, which documents were found, which model answered, tokens, time per step | Investigating a wrong or slow answer; tuning quality |
| Metrics | Time to first words and full answer; error rate; router and model fallbacks; agent handoff rate; login prompts; template vs AI-worded personal replies; tokens and cost per day; retrieval confidence; judge scores from quality sampling (if on) | Service levels, capacity, cost control, answer quality over time |

**Langfuse is optional.** It is an open-source tool built for AI conversations (it shows each step
of a trace), useful for the pilot and for tuning answers; the bank's SIEM alone meets the logging
rules. In a bank setup it is always **self-hosted**: the demo's Langfuse Cloud would send data
outside the bank. Customer feedback (thumbs up/down) is planned after the demo.

**The same rule everywhere:** no personal figures in logs, traces or metrics; typed account numbers
are masked; personal replies are traced as placeholder drafts only. Verify it with
`evals/check_traces.py` adapted to the bank's log store before any pilot user.

## Security and compliance

In every setup:

- Vulnerability assessment / penetration test of the deployed stack.
- Data-privacy review (Data Privacy Act): personal data flows (identity provider → adapter →
  reply; never to the model or logs), retention.
- Model-risk review: model cards, evaluation results on the bank's data (judge scores and the
  human agreement check), the grounding and fallback rules.
- Secrets in a vault (the bank's, AWS Secrets Manager or Azure Key Vault); TLS everywhere the
  policy requires; images scanned in a private registry.
- Disable the demo-only parts: the password-grant client, test users, sample documents.

Additionally for **hybrid and cloud**:

- **BSP outsourcing rules** (Circular 1137): the bank classifies the arrangement (likely
  *material*), does due diligence on the provider, and may need BSP approval depending on its
  supervisory rating. The assistant is not a core banking function, so outsourcing it is allowed.
- **Data location**: there is no full AWS, Azure or Google Cloud region in the Philippines yet (AWS
  has a Manila Local Zone and a proposed region); the nearest regions are Singapore and others in
  Asia-Pacific. The bank's compliance team decides what may be processed where. AI services offer
  in-region processing at a small premium over "global" routing; confirm that the chosen model is
  offered in-region in Singapore.
- **Government-owned banks**: the DICT Cloud First Policy covers GOCCs; data stays under Philippine
  law wherever it is hosted.

## Rollout

| Step | What happens | Output |
|---|---|---|
| 1. Discovery | Answer the checklist below with IT, security and business owners; choose the setup | Agreed setup, platform, integrations and scope |
| 2. Environment | On-prem: servers, GPUs, registry, zones. Hybrid: VMs + approved route to the AI service. Cloud: account, network, private link to the bank | An environment that passes the bank's hardening checks |
| 3. Install | Deploy the containers; connect or load the models; health checks | Assistant running with sample content |
| 4. Integrate | Identity provider and account adapter; widget in a test site | End-to-end flow in the test environment |
| 5. Content | Ingest the bank's documents; tenant config (name, branding, messages) | Answers from the bank's content |
| 6. Evaluate | Full eval suite with the judge on the chosen model and the bank's documents; bank staff hand-grade ~20 judged answers (≥ 85% agreement); Filipino test; reranker on; load test | Quality, security and latency report |
| 7. Security review | Penetration test, privacy and model-risk reviews (+ cloud and outsourcing review for hybrid and cloud) | Findings fixed and signed off |
| 8. Pilot | Internal staff, then a limited customer group; watch handoffs and feedback | Go/no-go |
| 9. Production | High availability, runbooks, alerts, support handover; optional quality sampling | Live service |

## Discovery checklist

**Setup and hosting**
- Does the bank have an approved cloud provider and account (AWS, Azure, Google, GovCloud)? Is a
  customer-facing AI service allowed there, and for which data?
- Data location rules: may questions and public documents be processed in Singapore / Asia-Pacific?
- Containers allowed? Kubernetes/OpenShift, VMs, or both? Internal registry?
- GPU servers available or to be bought (on-prem)? Preferred vendor?
- Network zones, outbound internet policy, private links to the cloud (Direct Connect / ExpressRoute),
  TLS and certificate process?
- Preferred LLM (or provider), if any? And a judge model from another family, in the same boundary?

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
- Who hand-grades the ~20 answers for the judge check, and who receives the quality report?

**Operations and compliance**
- Expected chat volume (messages per day, busiest hour)?
- Logging, monitoring and retention requirements; SIEM in use?
- Required reviews and approvals (security, privacy, model risk, outsourcing, regulators)?
- Support hours and SLA expected from MTC?

## Sources

Checked October 9, 2026; confirm before quoting to a client.

- BSP outsourcing and IT risk rules: [BusinessWorld on Circular 1137](https://www.bworldonline.com/?p=431041),
  [Manila Bulletin](https://mb.com.ph/2021/6/4/bsp-sets-new-outsourcing-it-risk-rules-for-banks)
- Philippine bank on the cloud: [UnionBank fully on AWS (iTnews Asia)](https://www.itnews.asia/news/unionbank-first-bank-in-philippines-to-go-fully-on-the-cloud-565036)
- Government cloud policy: [DICT Cloud First amendment (Newsbytes)](https://newsbytes.ph/2020/06/12/dict-amends-cloud-first-policy-for-govt-transition-to-new-normal/)
- Cloud regions: [AWS Philippine region proposal (Newsbytes)](https://newsbytes.ph/2026/07/08/marcos-jr-meets-aws-execs-over-proposed-5-b-cloud-investment-in-ph/)
- Exchange rate: [PayMongo converter, BSP reference rate](https://www.paymongo.com/tools/currency-converter)
- Model and price sources are listed in each setup doc.
