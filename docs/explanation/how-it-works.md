# How it works

The assistant has two paths. A router decides which path a question uses.

```mermaid
flowchart LR
    Q[Customer question] --> G[Guard and router]
    G -->|general| A[Path A: search the documents]
    G -->|personal| B[Path B: read the account data]
    G -->|out of scope| O[Polite refusal]
    A --> R1[Answer with sources]
    B -->|no login| L[login_required]
    B -->|valid token| R2[Fixed-template answer]
```

## Path A: general questions

1. The assistant searches the knowledge documents of the tenant. It uses vector search and full-text search together.
2. It keeps the 5 best passages.
3. If the best passage has a low score, the assistant does not guess. It offers a live agent (`handoff` event).
4. Otherwise the language model answers only from the passages. It cites the title, section and effective date.

## Path B: personal questions

1. The router finds the requested information: balance, transactions or loan status.
2. If the customer is not logged in, the assistant asks the customer to log in (`login_required` event). It keeps the question until the customer comes back.
3. The customer logs in on the Keycloak page. The frontend sends the question again with the access token.
4. The backend checks the token. It then calls a read-only tool. The account service checks the same token.
5. The reply is a fixed template in English or Filipino. It shows the exact figure, the account number with the last 4 digits only, and an "as of" time.

## Security rules

- **The language model never chooses whose data to read.** The tools have no customer ID parameter. The customer ID comes only from the `customer_id` claim in the validated token.
- **The tools are read-only.** No transfer or payment endpoint exists.
- **The chat never asks for a password, OTP or card number.** The customer logs in only on the Keycloak page.
- **The access token stays on the server.** The Next.js server keeps it in an encrypted, httpOnly cookie and adds it to each request. Browser code cannot read it.
- **Personal figures are not sent to the language model, and they are not logged.** Path B replies do not use the model. Traces show "[personal data: not logged]".
- **Every row that belongs to a client has a `tenant_id`.** Bank name, texts and documents come from `tenants/<tenant_id>/`.

## Language models

All model calls go through one module, `backend/app/llm.py` (LiteLLM). A small fast model classifies the question. An answer chain of models writes the answers. If a model hits a rate limit, the next model in the chain answers. Model names are in `.env`, not in the code.

For the full design, see [CLAUDE.md](../../CLAUDE.md).
