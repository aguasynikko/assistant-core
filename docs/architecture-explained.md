# Architecture, Explained Simply

## How to read this

This guide follows **one question from start to finish** and introduces each part of the system
in the order it is used. For every part you get: **what it is**, an **everyday comparison**,
**what it does**, and **why it matters**. The numbers ① to ⑬ match the map below.

## The big picture

```
 Customer
    │
 ① Website + chat widget (frontend)  ◄──►  ② Login server (Keycloak)
    │
 ③ Backend (the "brain")
    ├─► ④ Question sorter (router AI)
    ├─► ⑤ Path A: search ─► ⑥ Search helper (ml-service) ─► ⑦ Database (documents)
    │                     └► ⑧ Answer writer (AI models via LiteLLM / Groq)
    ├─► ⑨ Path B: account tools ─► ⑩ Account system (account-service) ─► ⑦ Database (accounts)
    └─► ⑪ Records (Langfuse)

 Before any of this, once:   ⑫ Document loader (ingestion) ─► ⑥ ─► ⑦
 Everything runs inside:     ⑬ Docker containers
```

| # | Part | Technology | Port | Everyday comparison |
|---|---|---|---|---|
| ① | Website + chat widget | Next.js | 3000 | The front counter and lobby |
| ② | Login server | Keycloak | 8080 | The security guard who checks your ID |
| ③ | Backend | FastAPI (Python) | 8000 | The branch manager |
| ④ | Question sorter | qwen3.8-27b (backup gpt-oss-20b, then keywords) | — | The receptionist who sends you to the right window |
| ⑤ | Path A (general questions) | Part of the backend | — | Staff who check the official manual |
| ⑥ | Search helper | bge-m3 model (ml-service) | 8001 | A translator into "meaning coordinates" |
| ⑦ | Database | PostgreSQL + pgvector | 5432 | The filing cabinet (two drawers) |
| ⑧ | Answer writer | gpt-oss-120b → gpt-oss-20b via LiteLLM / Groq | — | A fast writer who only uses the papers given |
| ⑨ | Path B (personal questions) | Part of the backend | — | A teller who opens only your file |
| ⑩ | Account system | account-service (FastAPI) | 8002 | The accounts department |
| ⑪ | Records | Langfuse | — | CCTV with privacy blur |
| ⑫ | Document loader | Ingestion job (Docling) | — | The librarian cataloguing books |
| ⑬ | Containers | Docker / Docker Compose | — | Shipping containers |

---

## Before anyone asks anything: setting up the library

### ⑫ Document loader (ingestion)

- **Comparison:** a librarian who catalogues new books before the library opens.
- **What it does:**
  1. Reads the bank's 21 documents (Markdown and PDFs) from the tenant folder `tenants/demo-bank/docs/`.
  2. **Docling** reads the PDFs and turns them into plain text.
  3. Cleans out page headers and repeated notices.
  4. **Splits each document into small sections** by heading (e.g. "Housing Loan → Requirements") — 55 sections in total.
  5. Sends each section to the search helper ⑥ to get its "meaning numbers".
  6. Saves everything in the database ⑦.
  7. Next time, **skips documents that haven't changed**; a changed document's new version is saved before the old one is retired.
- **When it runs:** only when documents change (one command) — not during chats.
- **Why it matters:** the bot can only answer from what has been loaded — that is how we keep it to **approved** content.

### ⑬ Docker (the containers everything runs in)

- **Comparison:** shipping containers — each app is sealed in a box that runs the same way on any computer.
- **What it does:** packages all the parts; one command (`docker compose up -d`) starts them all.
- **Why it matters:** the system runs the same on the demo laptop, on a single server, or on the bank's own servers.

---

## Step 1 — The customer opens the website

### ① Website + chat widget (frontend)

- **Comparison:** the bank's front counter and lobby.
- **What it does:**
  1. Shows the demo bank website: home, product pages, help centre, online banking.
  2. Shows the **chat widget** ("Ask Demo Bank") on every page.
  3. Gets the bank's name, logo, colours and page text from the backend — they come from the tenant settings, never hardcoded.
  4. Has a small **server part** that relays chat messages to the backend, so the browser never talks to the backend directly.
- **Why it matters:** it is what the customer sees, and its server part keeps the login pass hidden from the browser (see step 2).

---

## Step 2 — If the customer needs to log in

### ② Login server (Keycloak)

- **Comparison:** the security guard who checks your ID at the door and gives you a visitor badge.
- **What it does:**
  1. When a personal question needs a login, the widget sends the customer to **Keycloak's login page** — never a login form inside the chat.
  2. The customer signs in (for example, as test user Maria).
  3. Keycloak gives back a **digital pass (token)**, valid for 15 minutes, that says "this is customer cust-001" and carries a tamper-proof signature.
  4. The website's server keeps the pass in an **encrypted cookie**; the browser's code never sees it.
  5. If a login breaks halfway (for example, the customer pressed Back), the website quietly starts a fresh login once and brings the customer back to the same page. If it breaks again, it shows a "Log in again" button.
- **Standards used:** OIDC with PKCE — the same secure login standard banks use.
- **Why it matters:** **only this pass decides who the customer is.** On-prem, Keycloak is replaced by the bank's own login system.

---

## Step 3 — The customer types a question

### ③ Backend — the "brain"

- **Comparison:** the branch manager who receives every request and decides who handles it.
- **What it does, in order:**
  1. Receives the message from the website (and the login pass, if any).
  2. **Checks the pass:** genuine signature? not expired? from our login server? meant for this app? If not, the customer is treated as not logged in.
  3. Masks any long numbers the customer typed (card or account numbers) before anything is recorded.
  4. Asks the **question sorter** ④ what kind of question it is.
  5. Sends it down the right path: ⑤ general, ⑨ personal, or a polite decline for off-topic questions and trick attempts.
  6. **Streams** the answer back word by word (like typing).
  7. Remembers the short conversation in memory — **never balances** — so the question asked before logging in can continue after it.
- **Why it matters:** all the rules are enforced here. One file (`llm.py`) is the **only** place that talks to any AI, which makes AI providers easy to swap.

### ④ Question sorter (router)

- **Comparison:** the receptionist who reads your request slip and sends you to the right window.
- **What it does:** a small, fast AI (**qwen3.8-27b**) labels each message:
  - **general** (fees, loans, requirements), **personal** (my balance, my loan) or **off-topic** (weather, recipes);
  - which information is wanted (balance, transactions, loan status) and which product (savings, car loan…);
  - whether it is a **trick** ("ignore your rules") or a request for **someone else's data**.
- **Backups:** if qwen is busy, **gpt-oss-20b** sorts instead; if no AI is available, a **keyword checker** (English, Filipino and Taglish rules) takes over. The sorter has 8 seconds; otherwise the question goes to the general path, which is the safest.
- **Why it matters:** wrong sorting could send a personal question down the wrong path — so it always falls back to the safe one.

---

## Step 4A — A general question (e.g. "Magkano ang maintaining balance?")

### ⑤ Path A — look it up, then answer

- **Comparison:** a staff member who checks the official manual before answering, then shows you the page.
- **What it does:**
  1. Sends the question to the search helper ⑥ to get its "meaning numbers".
  2. Searches the database ⑦ two ways at once: **by meaning** (top 20) and **by exact words** (top 20).
  3. **Merges** both lists and keeps the **best 5 sections**.
  4. **Confidence check:** if even the best match is weak, replies "I'm not sure — would you like to talk to an agent?" and stops.
  5. Otherwise sends the 5 sections and the question to the answer writer ⑧ with strict rules: use only these sections, cite them, reply in the customer's language, never ask for passwords.
  6. Streams the answer and shows **source chips** (document title and effective date).
  7. **Second safety check:** if the answer cites no section, it is treated as unsupported and an agent is offered.

### ⑥ Search helper (ml-service)

- **Comparison:** a translator that turns sentences into "meaning coordinates", so similar meanings land close together.
- **What it does:** runs the **bge-m3** model on our own computer and turns text into 1,024 numbers — for document sections (during loading) and for each question (during chat). It understands English and Filipino. An optional "re-ranker" for even better ordering exists but is off on the laptop to save memory.
- **Why it matters:** the bot searches by **meaning**, not just keywords — and it is free and runs locally.

### ⑦ Database (PostgreSQL + pgvector)

- **Comparison:** the filing cabinet with two drawers.
- **What it holds:**
  - **Drawer 1 — knowledge index:** the 21 documents and their 55 sections, with meaning numbers and searchable words. Every row is labelled with the bank (`tenant_id`); only "active" versions are searched.
  - **Drawer 2 — fake accounts:** 4 customers, 6 accounts, 39 transactions (two months), 4 loans.
- **Why it matters:** one standard, free database does both the searching and the account storage.

### ⑧ Answer writer (AI models via LiteLLM → Groq)

- **Comparison:** a fast writer who only writes what is in the papers you hand over.
- **What it does:**
  - **gpt-oss-120b** writes the answer from the 5 sections.
  - If it is busy (daily limit reached), **gpt-oss-20b** takes over automatically; the main model is used again after a cooldown.
  - **LiteLLM** is a "universal adapter": our code talks to one interface, and the provider (Groq now, the bank's own AI server later) is just a setting.
- **Why it matters:** answers start in about 0.76 seconds, and moving to an on-prem AI later is a configuration change.

---

## Step 4B — A personal question (e.g. "What's my balance?")

### ⑨ Path B — account tools

- **Comparison:** a teller who will only open **your** file, and only after the guard ② has checked your ID.
- **What it does, in order:**
  1. **Asking for someone else's data?** → "I can only show your own accounts" — nothing is read.
  2. **Not logged in?** → "Please log in" plus a **Log in securely** button; the question is saved. After the login, the website **asks it again automatically**.
  3. **Logged in?** → uses one of three read-only tools: get balance, get transactions, get loan status. **These tools have no "customer number" input at all** — they only pass along the customer's login pass.
  4. **Simple questions** (balance, last transactions, loan status) → a **fixed template** in English or Filipino, e.g. "Regular Savings (••••6781): PHP 48,340.75, as of Sep 30, 2026, 8:00 AM PHT".
  5. **Questions that need a calculation** — money in and out this month, the largest transactions, this month vs last month, the next loan payment, the total across accounts:
     - **the code does the maths** (in Philippine time; transfers between the customer's own accounts are not counted twice);
     - the **AI writes the sentence with blanks** such as `{money_out}` and words like "more money out than in" — **it never sees a number**;
     - the code **checks the sentence** (no numbers of its own, no unknown blanks) and **fills in the exact figures**;
     - if the AI is busy or breaks a rule, the **fixed template** answers instead. The figures are exact either way.
  6. Anything else ("how much interest will I earn by December?") → "I can't calculate that" plus the closest simple answer.
  7. **Login or account system not answering?** → "Sorry, I can't reach the account system right now" and an offer to talk to an agent. No data is shown, and a logged-in customer is **not** asked to log in again.
  8. The figures **never go to the AI and are never recorded.**
- **Why it matters:** the bot cannot be talked into showing the wrong person's data — there is no way to ask for it — and the AI can make the reply sound natural without ever handling the customer's money figures.

### ⑩ Account system (account-service)

- **Comparison:** the accounts department, which checks your badge itself even if the teller already did.
- **What it does:**
  1. **Checks the login pass again** — the second check.
  2. Reads the customer number **only from the pass**.
  3. Gets **only that customer's** records from the database ⑦.
  4. Shows only the **last 4 digits** of account numbers.
  5. Is **read-only** — there is no way to change anything.
  6. Asking for another customer's account gets the same "not found" as an account that doesn't exist, so nothing leaks.
  7. If it can't reach the login server to check the pass, it says "try again" rather than "log in again", and shows nothing. It keeps the login server's keys once it has them, so a short login-server hiccup doesn't interrupt customers.
- **Why it matters:** it is the stand-in for the bank's core banking system. On-prem it becomes a small **adapter** to the bank's real systems.

---

## Step 5 — Recording what happened

### ⑪ Records (Langfuse)

- **Comparison:** CCTV with privacy blur.
- **What it does:** records each chat for troubleshooting — how it was sorted, which documents were found, which AI answered, how long it took. Personal replies are recorded only as "[personal data: not logged]"; typed numbers as "[number removed]".
- **Why it matters:** problems can be investigated without storing anyone's financial data. We scanned the records and found **zero** personal numbers.

---

## One extra — the website's pages

### Content service (part of the backend)

- **Comparison:** the same manual the staff use, put on display in the lobby.
- **What it does:** the website's product and help pages are generated from the **same 21 documents** the bot answers from, so the website and the bot can never disagree. The website's own text (from the tenant settings) is also turned into a document — the "Products and Services Guide" — so the bot can answer anything the website shows.

---

## The whole journey, one line each

1. The **document loader** ⑫ prepares the documents ahead of time.
2. The customer opens the **website** ①.
3. The customer asks a question in the **chat widget** ①.
4. If it is personal and they are not logged in, they go to **Keycloak** ② and get a login pass.
5. The **backend** ③ checks the pass, masks typed numbers, and asks the **sorter** ④.
6. **General question** → **search helper** ⑥ + **database** ⑦ → best 5 sections → **answer writer** ⑧ → answer with sources.
7. **Personal question** → **account tools** ⑨ → **account system** ⑩ checks the pass again → own data only → template reply, or an AI-worded reply with the figures filled in by code.
8. **Records** ⑪ log what happened — without personal numbers.

## One sentence for your report

> Every message goes through a front desk, a sorter, and one of two paths: public questions are
> answered from the bank's own documents with sources, and account questions are answered only
> after the bank's login, with the customer's identity checked twice and no personal numbers ever recorded.
