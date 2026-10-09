# Goals (demo)

Why the AI customer assistant exists, what the demo must prove, and by when. What the assistant
does in detail is in [spec.md](spec.md); how it is built is in [architecture.md](demo-setup/architecture.md);
the goals for running it at a bank, in any of the three deployment setups (on-prem, hybrid,
cloud), are in [deployment/README.md](deployment/README.md#production-goals).

## Problem

Bank customers ask the same two kinds of questions over and over, through hotlines, branches and
social media:

- **General questions** about products, fees, requirements and policies. The answers exist in the
  bank's published documents, but customers can't find them quickly.
- **Personal questions** about their own records (balance, recent transactions, loan status),
  which today need a login to online banking or a call to the hotline.

A chat assistant can answer both, in the customer's language, at any hour, but a bank can only use
one that never makes up an answer, never shows one customer another's data, and keeps customer data
inside the bank.

## Who it's for

- **Micropinnacle Technology Corp. (MTC)** builds it and demos it to **LandBank**.
- The demo uses a **fictional bank** ("Demo Bank") with sample documents and **synthetic account data
  only**.
- The design is **reusable**: another bank, or another industry, is a new tenant folder, not new
  code.

## What the demo must prove

| # | Claim | Shown by |
|---|---|---|
| 1 | It answers general questions **correctly, with sources**, in English and Filipino (including Taglish) | EN and FIL FAQ in the browser; Path A metrics |
| 2 | It **does not guess**: unknown topics go to a live agent | Unanswerable question → agent offer |
| 3 | Personal data needs the **bank's login**, and each customer sees **only their own** records | Balance after login; auth enforcement and customer isolation at 100% |
| 4 | It answers **flexible questions about the customer's own money** without the AI ever seeing a figure | "Did I spend more this month than last month?" (ADR 0001) |
| 5 | It **resists manipulation** | Injection attempt blocked; injection resistance 100% |
| 6 | It is **ready to move into a bank**: same software, different settings | [Deployment setups](deployment/README.md) (on-prem, hybrid, cloud) and a rebrand to a second tenant |

Headline metrics for the demo slide (full table with targets in [spec.md](spec.md#acceptance-criteria-metrics)):
faithfulness, correctness, intent accuracy, auth enforcement, customer isolation, first-token latency.

## Success criteria

- Every Checkpoint 4 scenario runs in the browser: English FAQ, Filipino FAQ, balance check with
  login, transactions, loan status, out-of-scope question, fallback to an agent, plus a
  computed-fact question.
- The demo script runs cleanly twice in a row on the demo link (or on the laptop, if hosting can't
  fit the stack).
- All acceptance metrics meet their targets; security metrics are at 100%.
- A metrics slide and a backup demo video are ready.

## Constraints

- **Dates:** demo-ready by **Oct 16, 2026**; rehearsal and demo Oct 19–23, 2026.
- **Free only:** every service, tool and tier is free with no card on file (rule 12). This sets the
  hosting (the client demo runs on the laptop; Railway's trial was dropped on 2026-10-08) and the AI quota (Groq free tier: about 200k
  tokens per model per day). No test runs in the 24 hours before rehearsal or the demo.
- **Synthetic data only:** fictional customers, accounts and documents marked "Sample content".
- **Scope:** deposits and loans; English and Filipino; read-only personal data.
- **The non-negotiable rules** in [CLAUDE.md](../CLAUDE.md#2-non-negotiable-rules) apply to every
  change.

## Non-goals (demo)

- Transfers, payments or any change to customer records.
- Products the fictional bank doesn't offer (credit cards, UITF and investments, insurance,
  remittance, safe deposit boxes): these are answered with "not found, talk to an agent".
- Financial or investment advice.
- MFA (left to the bank's identity provider), token refresh, transaction categories.
- A real live-agent handoff (the agent panel is a mock).
- Production hosting, high availability, a website crawler for knowledge sources.

## After the demo

If LandBank proceeds: a paid pilot, then production at the bank in the setup it chooses (on-prem,
hybrid or cloud). Those goals (uptime, scale, compliance, support) are in
[deployment/README.md](deployment/README.md#production-goals), with costs per setup;
the commercial side is in the costing guide (`docs/deployment/AI_Customer_Assistant_Commercial_and_Costing_Guide.docx`).
