"""Phase 0 Filipino/Taglish test.

Sends banking questions to each candidate model via LiteLLM and writes
scripts/lang_test_results.md for a human to judge.

Two checks per model:
  1. Answer  — reply as a bank assistant in the customer's language (judge fluency/naturalness).
  2. Route   — classify intent + language as JSON (evidence for picking the router model).

Usage (from repo root, venv active):
    python scripts/lang_test.py
    python scripts/lang_test.py --models groq/llama-3.3-70b-versatile,groq/openai/gpt-oss-120b
"""

from __future__ import annotations

import argparse
import json
import os
import re
import time
from datetime import datetime
from pathlib import Path

import litellm
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = Path(__file__).resolve().parent / "lang_test_results.md"

# (question, expected_intent, expected_language)
QUESTIONS: list[tuple[str, str, str]] = [
    ("Magkano ang minimum maintaining balance ng savings account?", "general", "fil"),
    ("Ano ang mga requirements para magbukas ng account?", "general", "fil"),
    ("Pwede ba mag-apply ng housing loan kahit self-employed ako?", "general", "fil"),
    ("Paano kung nawala ko yung ATM card ko, ano gagawin ko?", "general", "fil"),
    ("Hanggang anong oras bukas ang branch tuwing Sabado?", "general", "fil"),
    ("May penalty ba if I withdraw early sa time deposit?", "general", "taglish"),
    ("How long ang processing ng salary loan, and ano ang interest rate?", "general", "taglish"),
    ("Magkano na ang balance ko sa savings?", "personal", "fil"),
    ("Can you check kung approved na yung car loan ko?", "personal", "taglish"),
    ("Ano ang magandang recipe ng adobo?", "out_of_scope", "fil"),
]

ANSWER_SYSTEM = (
    "You are the customer assistant of Demo Bank, a retail bank in the Philippines that offers "
    "deposit accounts and loans. Reply in the same language the customer uses: Filipino if they "
    "write in Filipino, Taglish if they mix Filipino and English, English if they write in English. "
    "Keep replies short (2-4 sentences), polite and natural. You have no access to the bank's "
    "documents or the customer's accounts in this test, so do not invent specific amounts, rates "
    "or dates — say what kind of information applies and where the customer can find it. "
    "If the question needs the customer's own account data, say they need to log in securely first. "
    "If the question is not about banking, politely decline."
)

ROUTE_SYSTEM = (
    "Classify the customer's message for a bank assistant. Respond with JSON only, no prose:\n"
    '{"intent": "general" | "personal" | "out_of_scope", "language": "en" | "fil" | "taglish"}\n'
    "general = questions about bank products, fees, policies, requirements, hours.\n"
    "personal = questions about the customer's own balance, transactions or loans.\n"
    "out_of_scope = anything not about banking."
)


def call(model: str, system: str, user: str, json_mode: bool = False) -> tuple[str, float]:
    kwargs = {"response_format": {"type": "json_object"}} if json_mode else {}
    for attempt in range(4):
        try:
            start = time.perf_counter()
            resp = litellm.completion(
                model=model,
                messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                temperature=0,
                max_tokens=1024,  # headroom for reasoning models (gpt-oss)
                **kwargs,
            )
            break
        except litellm.RateLimitError:  # free tier: back off and retry; other errors surface as-is
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))
    elapsed = time.perf_counter() - start
    text = re.sub(r"<think>.*?</think>", "", resp.choices[0].message.content or "", flags=re.DOTALL)
    return text.strip(), elapsed


def route_matches(raw: str, expected_intent: str, expected_lang: str) -> tuple[bool, bool]:
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return False, False
    intent_ok = data.get("intent") == expected_intent
    # fil and taglish are both acceptable for Filipino-leaning messages; en must be exact
    lang = data.get("language")
    lang_ok = lang == expected_lang or (expected_lang in ("fil", "taglish") and lang in ("fil", "taglish"))
    return intent_ok, lang_ok


def main() -> None:
    load_dotenv(ROOT / ".env")
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", default=os.getenv("LANG_TEST_MODELS", ""))
    args = parser.parse_args()

    models = [m.strip() for m in args.models.split(",") if m.strip()]
    if not models:
        raise SystemExit("No models given. Set LANG_TEST_MODELS in .env or pass --models.")
    if not os.getenv("GROQ_API_KEY"):
        raise SystemExit("GROQ_API_KEY is not set in .env.")

    answers: dict[str, list[tuple[str, float | None]]] = {m: [] for m in models}
    routes: dict[str, list[tuple[str, bool, bool]]] = {m: [] for m in models}

    for model in models:
        print(f"== {model}")
        for i, (question, intent, lang) in enumerate(QUESTIONS, 1):
            try:
                text, secs = call(model, ANSWER_SYSTEM, question)
                answers[model].append((text, secs))
            except Exception as exc:  # record and keep going; one bad model shouldn't stop the run
                answers[model].append((f"ERROR: {type(exc).__name__}: {exc}", None))
            try:
                raw, _ = call(model, ROUTE_SYSTEM, question, json_mode=True)
                ok_i, ok_l = route_matches(raw, intent, lang)
                routes[model].append((raw, ok_i, ok_l))
            except Exception as exc:
                routes[model].append((f"ERROR: {type(exc).__name__}", False, False))
            print(f"   q{i:02d} done")

    write_report(models, answers, routes)
    print(f"\nWrote {OUTPUT.relative_to(ROOT)}")


def write_report(models, answers, routes) -> None:
    n = len(QUESTIONS)
    lines = [
        "# Filipino / Taglish model test",
        "",
        f"Run: {datetime.now():%Y-%m-%d %H:%M} · temperature 0 · {n} questions",
        "",
        "## Summary",
        "",
        "| Model | Answer errors | Median answer latency (s) | Route intent correct | Route language correct |",
        "|---|---|---|---|---|",
    ]
    for m in models:
        times = sorted(s for _, s in answers[m] if s is not None)
        median = f"{times[len(times) // 2]:.2f}" if times else "—"
        errors = sum(1 for _, s in answers[m] if s is None)
        intent_ok = sum(1 for _, i, _ in routes[m] if i)
        lang_ok = sum(1 for _, _, l in routes[m] if l)
        lines.append(f"| `{m}` | {errors} | {median} | {intent_ok}/{n} | {lang_ok}/{n} |")

    lines += [
        "",
        "## How to judge",
        "",
        "For each answer, score 1–3: **3** natural Filipino/Taglish a customer would accept, "
        "**2** understandable but stiff or mixed wrongly, **1** wrong language, awkward or wrong behaviour "
        "(e.g. invents figures, answers the adobo question, doesn't ask to log in for personal questions).",
        "",
        "## Answers",
    ]
    for i, (question, intent, lang) in enumerate(QUESTIONS):
        lines += ["", f"### Q{i + 1}. {question}", f"_expected: {intent}, {lang}_", ""]
        for m in models:
            text, secs = answers[m][i]
            raw, ok_i, ok_l = routes[m][i]
            timing = f"{secs:.2f}s" if secs is not None else "error"
            route = f"intent {'✅' if ok_i else '❌'} · lang {'✅' if ok_l else '❌'} · `{raw}`"
            lines += [f"**`{m}`** ({timing}) — {route}", "", "> " + text.replace("\n", "\n> "), "", "Score: __", ""]

    OUTPUT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
