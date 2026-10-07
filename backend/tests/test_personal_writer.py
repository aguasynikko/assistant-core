"""The LLM writes personal replies from placeholders only (ADR 0001):
- the prompt never contains a figure
- a draft with a digit, an unknown placeholder or no placeholder is rejected → template
- a timeout or model failure → template
- templates (EN/FIL) are complete for every fact kind
"""

from __future__ import annotations

import asyncio

import pytest

from app.graph.account_facts import FACT_KINDS
from app.graph.personal_writer import (Rejected, check_and_fill, personal_messages, template_reply,
                                       write_reply)
from test_account_facts import TENANT, facts


class FakeWriter:
    def __init__(self, draft: str | None = None, error: Exception | None = None):
        self.draft_text, self.error, self.seen = draft, error, None

    async def draft(self, messages, stats):
        self.seen = messages
        if self.error:
            raise self.error
        stats.model_used = "fake-model"
        return self.draft_text


def write(writer, f, language="en", question="Did I spend more this month?"):
    return asyncio.run(write_reply(writer, TENANT, question, f, language))


# ---------------------------------------------------------------- check_and_fill

def test_valid_draft_is_filled_with_exact_values():
    f = facts("money_in_out")
    text = check_and_fill("So far this month, money in was **{money_in}** and money out {money_out}.", f)
    assert text == "So far this month, money in was **PHP 35,000.00** and money out PHP 3,420.00."


@pytest.mark.parametrize("draft,reason", [
    ("Money in was PHP 35,000 ({money_in}).", "figure_written"),
    ("Money in was {money_in} on the 5th.", "figure_written"),
    ("Your balance is {balance}.", "unknown_placeholder"),
    ("You had more money in than out this month.", "no_placeholder"),
    ("Money in was {money_in} and {Money_out}.", "malformed_placeholder"),
])
def test_bad_drafts_are_rejected(draft, reason):
    with pytest.raises(Rejected) as exc:
        check_and_fill(draft, facts("money_in_out"))
    assert exc.value.args[0] == reason


# ---------------------------------------------------------------- write_reply

def test_llm_draft_is_used_when_it_passes():
    w = write(FakeWriter("Money out so far this month: {money_out}."), facts("money_in_out"))
    assert (w.writer, w.text, w.model) == ("llm", "Money out so far this month: PHP 3,420.00.", "fake-model")
    assert w.draft == "Money out so far this month: {money_out}." and w.fallback_reason is None


def test_draft_with_a_figure_falls_back_to_the_template():
    w = write(FakeWriter("You spent PHP 3,420 this month."), facts("money_in_out"))
    assert w.writer == "template" and w.fallback_reason == "figure_written"
    assert "PHP 3,420.00" in w.text and "Money out" in w.text


@pytest.mark.parametrize("error,reason", [(asyncio.TimeoutError(), "timeout"),
                                          (RuntimeError("quota"), "llm_error:RuntimeError")])
def test_model_failure_falls_back_to_the_template(error, reason):
    w = write(FakeWriter(error=error), facts("next_payment"))
    assert w.writer == "template" and w.fallback_reason == reason
    assert "PHP 28,750.00" in w.text and "past due" in w.text


def test_no_writer_configured_uses_the_template():
    assert write(None, facts("total_balance")).writer == "template"


@pytest.mark.parametrize("info", sorted(FACT_KINDS))
def test_the_prompt_never_contains_a_figure(info):
    f = facts(info)
    writer = FakeWriter("{x}")
    write(writer, f)
    prompt = " ".join(m["content"] for m in writer.seen)
    for value in f.values.values():
        assert value not in prompt, value
    assert "<customer_question>" in prompt


def test_filipino_reply_language_is_stated():
    prompt = personal_messages(TENANT, "Magkano ang lumabas na pera ko?", facts("money_in_out"), "fil")
    assert "Reply in Filipino" in prompt[-1]["content"]


# ---------------------------------------------------------------- templates

@pytest.mark.parametrize("info", sorted(FACT_KINDS))
@pytest.mark.parametrize("language", ["en", "fil"])
def test_templates_are_filled_for_every_kind(info, language):
    f = facts(info)
    text = template_reply(f, language)
    assert "{" not in text and "}" not in text
    assert any(v in text for v in f.values.values())


def test_template_with_no_transactions_says_so():
    f = facts("money_in_out", data={"accounts": [], "transactions": [], "loans": []})
    assert template_reply(f, "en") == "I couldn't find any transactions so far this month."
