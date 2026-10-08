---
status: accepted
---

# The LLM writes personal replies, but never sees a figure

Personal questions were answered with fixed English/Filipino templates (decision of 2026-09-30) so that figures were exact and never reached an LLM or a trace. On 2026-10-07 we decided to let the answer model write personal replies, so the assistant can answer flexible questions about the customer's own records ("Did I spend more this month than last?", "When is my next loan payment?"), and to build it before deployment (Phase 6). The LLM still never sees a figure: code calls the tool chosen by the router, computes the facts, and gives the LLM only placeholders and direction words ("more", "past due"); the LLM writes the sentence and code fills in the exact values. When the LLM is unavailable, the existing template answers.

## Considered Options

- **LLM sees the real figures** (rejected): no effect on customer isolation, because only the logged-in customer's own data is ever in the prompt, but figures would leave our code for the AI provider and the traces, and the model could misquote or miscalculate a number.
- **Placeholders only, no computed facts** (rejected): safe, but cannot answer comparison or "how much in total" questions, which is the reason for the change.
- **LLM chooses the tools through tool calling** (deferred): the router's `requested_info` already picks the tool with 100% intent accuracy; revisit only if questions need several tools at once.

## Consequences

- Security is unchanged from the templates: tools take no customer parameter, the token decides whose data is read, and no figure reaches the LLM or Langfuse.
- Each personal question now spends answer-model tokens; the template fallback keeps personal questions working when the Groq quota runs out.
- Metrics 11 and 12 are re-run after the change (Path B and the router change).
