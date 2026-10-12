# AI Customer Assistant

A reusable assistant that answers a financial-services client's customers: general questions from the client's published documents, and personal questions from the customer's own records after login.

## Parties

**Tenant**:
One client organisation using the assistant (a bank, a pawnshop and remittance company, or similar), with its own branding, documents and settings.
_Avoid_: Bank (when the client may not be one), client (in code), customer (that is the tenant's end user)

**Customer**:
A person who uses the tenant's services and talks to the assistant.
_Avoid_: User, client

**Staff**:
The tenant's employees who serve customers (service agents, branch staff, disputes team).
_Avoid_: Agent (when not specifically a live-chat agent)

## Surfaces

**Assistant**:
The chat product MTC sells: the panel a customer types into, its answers, sources, login and agent-handoff steps.
_Avoid_: chatbot, bot, widget (in prose)

**Host site**:
The bank's own pages the assistant is placed on: the public website and online banking. In the demo it is a stand-in that the client's real site replaces.
_Avoid_: landing page, demo site, website (when the assistant is meant too)

**Public site**:
The part of the host site anyone can open without logging in: home, customer-group pages, product and help pages.
_Avoid_: marketing site, landing page

**Online banking**:
The logged-in part of the host site where a customer sees their own accounts, transactions and loans.
_Avoid_: dashboard (in prose), portal, app

**In-app assistant**:
The assistant as it appears inside online banking, where the customer is already logged in and can ask about their own accounts without a login step.
_Avoid_: logged-in chat, embedded mode

## Content

**Source**:
The document section an assistant answer was taken from, shown with the answer by title, section and effective date, and linking to that section on the public site.
_Avoid_: citation chip, reference

**Customer group**:
A set of customers the bank serves with its own products: Personal, Business, Agri, Government.
_Avoid_: segment (in prose), tab, audience

**Announcement**:
A short, dated notice from the bank on the public site's home page, linking to a page or opening the assistant with a question.
_Avoid_: banner, promo, slide

## Questions

**General question**:
A question about the tenant's products, fees, policies or services, answered for anyone from the tenant's published documents with sources.
_Avoid_: FAQ, public question

**Personal question**:
A question about the customer's own records (balance, transactions, loans), answered only after login and only from that customer's data.
_Avoid_: Account question, private question

## Records

**Money in**:
The total credited to a customer's accounts over a period, whatever the source (salary, deposits, transfers received).
_Avoid_: Income, earnings

**Money out**:
The total debited from a customer's accounts over a period, whatever the purpose (withdrawals, bills, loan payments, transfers sent).
_Avoid_: Spending, expenses

**Own-account transfer**:
A movement between two accounts of the same customer; it appears in each account's list but is left out of the customer's combined money in and money out.
_Avoid_: Internal transfer

## Service

**Handoff**:
The assistant offering to pass the customer to a human member of staff when it cannot answer.
_Avoid_: Escalation, fallback

**Ticket**:
A service request a customer raises (a complaint, a lost card, a remittance that did not arrive) that staff work on until it is resolved, identified by a reference number and a status.
_Avoid_: Case, report, issue, pawn ticket

**Pawn ticket**:
The receipt for a pawned item, with its loan amount and due date; a customer record like a loan, not a ticket.
_Avoid_: Ticket

**Helpdesk**:
The system where staff receive and work tickets (for example Freshdesk).
_Avoid_: ITSM (that is for employees' IT requests), ticketing tool

## Deployment

**Demo setup**:
The demonstration of the assistant: a fictional tenant with synthetic customer data, on free services; not a way to run the assistant for a real tenant.
_Avoid_: Demo deployment, prototype

**On-prem setup**:
The way of running the assistant where every part, including the AI models, runs on the tenant's own servers, so nothing leaves its data centre.
_Avoid_: Local, self-hosted

**Hybrid setup**:
The way of running the assistant where it runs on the tenant's own servers and only the AI model is used as a cloud service.
_Avoid_: Hybrid cloud (when the whole assistant is in the cloud), cloud AI

**Cloud setup**:
The way of running the assistant where the whole assistant runs in the tenant's own cloud account, while the tenant's core systems stay where they are.
_Avoid_: SaaS, hosted (the tenant owns the cloud account, not MTC)

## Quality

**Judge**:
A second AI model, from a different family than the one that answers, that grades general-question answers against their sources.
_Avoid_: grader, evaluator model, LLM-as-judge (in prose)

**Quality sampling**:
Grading a small share of real general-question answers by the judge after they have been sent, to watch quality in production.
_Avoid_: live judging, online eval, answer gate
