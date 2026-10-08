# Assistant Core

A reusable customer assistant that a bank (the tenant) places on its own website and online banking. The demo pairs it with a stand-in bank so the assistant can be shown in place.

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

## Branding

**Tenant**:
The bank (or other client) the whole stack is configured for; its name, colours, text and documents come from its tenant config.
_Avoid_: client (in code), customer (that is the bank's end user)
