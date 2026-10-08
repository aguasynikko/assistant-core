"""Writes the reply to a personal question from computed facts (ADR 0001).

The answer model gets the customer's question, placeholder names with their meanings and direction
words — never a figure. Its draft must use only known placeholders and contain no digit outside
them; code then fills the placeholders with the exact values. A draft that breaks those rules, a
timeout or a model failure falls back to a fixed template, filled the same way.
"""

from __future__ import annotations

import asyncio
import re
from dataclasses import dataclass, field

from app.graph.account_facts import Facts
from app.llm import LLM, StreamStats
from app.prompts import _template
from app.tenants import Tenant

PLACEHOLDER = re.compile(r"\{([a-z][a-z0-9_]*)\}")

_REPLY_LANGUAGE = {"en": "Reply in English.",
                   "fil": "Reply in Filipino (natural Taglish if the customer mixes English and Filipino)."}


class Rejected(Exception):
    """The draft broke a rule; `args[0]` is the reason code (no personal data)."""


def _fil(language: str) -> bool:
    return language in ("fil", "taglish")


def check_and_fill(draft: str, facts: Facts) -> str:
    names = PLACEHOLDER.findall(draft)
    if unknown := sorted(set(names) - set(facts.values)):
        raise Rejected("unknown_placeholder")
    outside = PLACEHOLDER.sub("", draft)
    if re.search(r"\d", outside):
        raise Rejected("figure_written")             # the model wrote a number itself
    if "{" in outside or "}" in outside:
        raise Rejected("malformed_placeholder")
    if facts.values and not names:
        raise Rejected("no_placeholder")
    if not outside.strip():
        raise Rejected("empty")
    return PLACEHOLDER.sub(lambda m: facts.values[m.group(1)], draft)


def personal_messages(tenant: Tenant, question: str, facts: Facts, language: str) -> list[dict]:
    system = _template("answer_personal").format(bank_name=tenant.name)
    placeholders = "\n".join(f"- {{{k}}}: {meaning}" for k, meaning in facts.placeholders.items()) or "- (none)"
    signals = "\n".join(f"- {k}: {v}" for k, v in facts.signals.items()) or "- (none)"
    user = (f"<customer_question>\n{question}\n</customer_question>\n\n"
            f"Fact type: {facts.kind}\n\nPlaceholders you may use:\n{placeholders}\n\nWhat the facts say:\n{signals}")
    if language in _REPLY_LANGUAGE or _fil(language):
        user += f"\n\n{_REPLY_LANGUAGE['fil' if _fil(language) else 'en']}"
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


@dataclass
class Written:
    text: str
    writer: str                      # "llm" | "template"
    draft: str | None = None         # the model's placeholder text (safe to trace: no figures)
    fallback_reason: str | None = None
    model: str | None = None
    usage: dict = field(default_factory=dict)


class PersonalWriter:
    def __init__(self, llm: LLM, timeout_seconds: float = 15.0):
        self.llm = llm
        self.timeout = timeout_seconds

    async def draft(self, messages: list[dict], stats: StreamStats) -> str:
        async def collect() -> str:
            return "".join([d async for d in self.llm.stream_answer(messages, stats)])
        return await asyncio.wait_for(collect(), timeout=self.timeout)


async def write_reply(writer: PersonalWriter | None, tenant: Tenant, question: str, facts: Facts,
                      language: str, messages: list[dict] | None = None) -> Written:
    """LLM draft when a writer is configured and the draft passes the checks; otherwise the template."""
    if writer is None:
        return Written(template_reply(facts, language), "template", fallback_reason="no_writer")
    stats = StreamStats()
    draft = None
    try:
        draft = (await writer.draft(messages or personal_messages(tenant, question, facts, language), stats)).strip()
        return Written(check_and_fill(draft, facts), "llm", draft=draft, model=stats.model_used, usage=stats.usage)
    except Rejected as exc:
        reason = exc.args[0]
    except asyncio.TimeoutError:
        reason = "timeout"
    except Exception as exc:                      # every model in the chain failed (e.g. quota)
        reason = f"llm_error:{type(exc).__name__}"
    return Written(template_reply(facts, language), "template", draft=draft, fallback_reason=reason,
                   model=stats.model_used)


# ---------------------------------------------------------------- templates (fallback)

_PERIOD_FIL = {"so far this month": "ngayong buwan (hanggang ngayon)", "last month": "noong nakaraang buwan",
               "in the last thirty days": "sa nakaraang 30 araw"}


def _numbered(facts: Facts, prefix: str, suffix: str) -> list[int]:
    return sorted(int(k.split("_")[1]) for k in facts.values if k.startswith(prefix) and k.endswith(suffix))


def template_reply(facts: Facts, language: str) -> str:
    fil = _fil(language)
    s = facts.signals
    period = s.get("period", "")
    label = _PERIOD_FIL.get(period, period) if fil else period
    if facts.kind == "money_in_out":
        if s.get("has_transactions") == "no":
            text = (f"Wala po akong nakitang transaksyon {label}." if fil else f"I couldn't find any transactions {label}.")
        elif fil:
            text = (f"Narito po ang pumasok at lumabas na pera {label}:\n- Pumasok: {{money_in}}\n- Lumabas: {{money_out}}\n"
                    "Hindi kasama ang paglipat ng pera sa pagitan ng sarili ninyong mga account.")
        else:
            text = (f"Here is your money in and money out {label}:\n- Money in: {{money_in}}\n- Money out: {{money_out}}\n"
                    "Transfers between your own accounts are not counted.")
    elif facts.kind == "month_comparison":
        text = ("Ngayong buwan (hanggang ngayon): pumasok {this_month_in}, lumabas {this_month_out}.\n"
                "Buong nakaraang buwan: pumasok {last_month_in}, lumabas {last_month_out}.\n"
                "Hindi pa tapos ang buwang ito." if fil else
                "So far this month: money in {this_month_in}, money out {this_month_out}.\n"
                "All of last month: money in {last_month_in}, money out {last_month_out}.\n"
                "This month is still in progress.")
    elif facts.kind == "largest_transactions":
        rows = _numbered(facts, "tx_", "_amount")
        if not rows:
            text = (f"Wala po akong nakitang lumabas na pera {label}." if fil
                    else f"I couldn't find any money-out transactions {label}.")
        else:
            head = (f"Narito po ang pinakamalalaking lumabas na pera {label}:" if fil
                    else f"Here are your largest money-out transactions {label}:")
            text = head + "\n" + "\n".join(
                f"- {{tx_{i}_date}}: {{tx_{i}_description}} — {{tx_{i}_amount}} ({{tx_{i}_account}})" for i in rows)
    elif facts.kind == "next_payment":
        rows = _numbered(facts, "loan_", "_name")
        if not rows:
            text = ("Wala po akong nakitang loan na may susunod na bayad." if fil
                    else "I couldn't find any loan with a payment due.")
        else:
            lines = []
            for i in rows:
                if fil:
                    line = f"- {{loan_{i}_name}}: susunod na bayad {{loan_{i}_amount}} sa {{loan_{i}_due_date}}"
                    if s.get(f"loan_{i}_status") == "past due":
                        line += ". **Lampas na po ito sa due date** — mangyaring magbayad agad"
                else:
                    line = f"- {{loan_{i}_name}}: next payment {{loan_{i}_amount}} due {{loan_{i}_due_date}}"
                    if s.get(f"loan_{i}_status") == "past due":
                        line += ". **This payment is past due** — please pay as soon as possible"
                lines.append(line + ".")
            text = ("Narito po ang susunod ninyong bayad sa loan:" if fil else "Here is your next loan payment:") \
                + "\n" + "\n".join(lines)
    elif facts.kind == "total_balance":
        if s.get("available_differs") == "yes":
            text = ("Ang kabuuang balance ng lahat ng inyong account ay {total_balance} (magagamit: {total_available}), "
                    "as of {as_of}." if fil else
                    "Your total balance across all your accounts is {total_balance} (available: {total_available}), "
                    "as of {as_of}.")
        else:
            text = ("Ang kabuuang balance ng lahat ng inyong account ay {total_balance}, as of {as_of}." if fil else
                    "Your total balance across all your accounts is {total_balance}, as of {as_of}.")
        if "as_of" not in facts.values:
            text = ("Wala po akong nakitang deposit account sa inyong profile." if fil
                    else "I couldn't find any deposit accounts under your profile.")
    else:
        raise ValueError(f"no template for {facts.kind}")
    return PLACEHOLDER.sub(lambda m: facts.values[m.group(1)], text)
