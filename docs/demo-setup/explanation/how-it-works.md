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
    B -->|someone else's data| N[Refusal: only your own data]
    B -->|valid token| R2[Answer from the customer's own records]
    B -->|account system unreachable| E[Sorry message and agent offer]
```

## Path A: general questions

1. The assistant searches the knowledge documents of the tenant. It uses vector search and full-text search together.
2. It keeps the 5 best passages.
3. If the best passage has a low score, the assistant does not guess. It offers a live agent (`handoff` event).
4. Otherwise the language model answers only from the passages. It cites the title, section and effective date.

## Path B: personal questions

1. The router finds the requested information: balance, transactions, loan status, or a computed fact (money in and out, largest transactions, this month vs last month, next loan payment, total balance).
2. If the customer asks about someone else's data, the assistant refuses. It reads nothing.
3. If the customer is not logged in, the assistant asks the customer to log in (`login_required` event). It keeps the question until the customer comes back.
4. The customer logs in on the Keycloak page. The frontend sends the question again with the access token. If the login fails halfway (for example after the back button), the site starts a fresh login once.
5. The backend checks the token. It then calls a read-only tool. The account service checks the same token.
6. Balance, transactions and loan status use a fixed template in English or Filipino. It shows the exact figure, the account number with the last 4 digits only, and an "as of" time.
7. For a computed fact, code calculates the figures. The language model writes the sentence with placeholders such as `{money_out}` and never sees a figure. Code then puts the exact figures in. If the model writes a number itself, or is not available, the fixed template answers ([ADR 0001](../../adr/0001-llm-writes-personal-replies-without-figures.md)).
8. If the login system or the account system does not answer, the assistant says it can't reach the account system right now and offers an agent. It shows no data, and it does not ask a logged-in customer to log in again.

## Security rules

- **The language model never chooses whose data to read.** The tools have no customer ID parameter. The customer ID comes only from the `customer_id` claim in the validated token.
- **The tools are read-only.** No transfer or payment endpoint exists.
- **The chat never asks for a password, OTP or card number.** The customer logs in only on the Keycloak page.
- **The access token stays on the server.** The Next.js server keeps it in an encrypted, httpOnly cookie and adds it to each request. Browser code cannot read it.
- **Personal figures are not sent to the language model, and they are not logged.** The model sees only placeholders. Traces show "[personal data: not logged]".
- **Every row that belongs to a client has a `tenant_id`.** Bank name, texts and documents come from `tenants/<tenant_id>/`.

## Language models

All model calls go through one module, `backend/app/llm.py` (LiteLLM). A small fast model classifies the question. An answer chain of models writes the answers. If a model hits a rate limit, the next model in the chain answers. Model names are in `.env`, not in the code.

For the full design, see [architecture.md](../architecture.md) and [spec.md](../../spec.md).
