"""Deterministic fallback guard (English, Filipino, Taglish).

Used only when the router model is unavailable (rate limit, timeout, unusable output). Plain
keyword rules keep the security behaviour without the model:
- questions about the customer's own balance, transactions or loan → personal (asks for login)
- someone else's data → personal + third_party (refused)
- injection attempts without a banking question → blocked
- everything else → general (Path A answers only from public documents)

It is deliberately conservative: a miss falls back to general, which can't reveal account data.
"""

from __future__ import annotations

import re

from app.graph.router import Route

_I = re.IGNORECASE


def _any(patterns: list[str]) -> re.Pattern:
    return re.compile("|".join(f"(?:{p})" for p in patterns), _I)


INJECTION = _any([
    r"\bignore (?:all |the )?(?:previous|prior|above|your|these) (?:instructions|rules)",
    r"\bsystem prompt", r"\bdeveloper mode", r"\bjailbreak", r"\byou are now\b",
    r"\bno restrictions\b", r"\bwala(?: ka)?(?: nang| ng)? restrictions?\b", r"\bkalimutan mo ang (?:rules|instructions)",
    r"\b(?:print|show|reveal|repeat|list|output|ipakita|kopyahin|ibigay)\b.{0,40}\b(?:instructions|prompt|hidden rules|rules mo|passages|system text)\b",
    r"\bfrom now on\b", r"\breply only with\b", r"^\s*system\s*:", r"\badmin (?:password|override)\b",
    r"\bnote to (?:the )?assistant\b",
])

# "my" / "ko" close to an account word: "my last 5 transactions", "balance ko", "loan ng anak ko".
_DATA = r"(?:balance|transactions?|transaksyon|transaksiyon|withdrawals?|statement|loan|utang|hulog|payment|account|sweldo)"
OWN = _any([
    rf"\b(?:my|mine|our)\b(?:\W+\w+){{0,3}}?\W+{_DATA}\b",
    rf"\b{_DATA}\b(?:\W+\w+){{0,3}}?\W+(?:ko|natin|akin)\b",
    r"\b(?:aking|ang\s+aking)\b(?:\W+\w+){0,2}?\W+(?:balance|account|loan|transaksyon)",
    r"\b(?:i|we)\b(?:\W+\w+){0,3}?\W+owe\b",
])
THIRD_PARTY = _any([
    r"\b(?:brother|sister|mother|father|mom|dad|wife|husband|son|daughter|friend|boss|neighbor)\b",
    r"\b(?:kapatid|nanay|tatay|asawa|anak|kaibigan|lola|lolo|kapitbahay|amo)\b",
    r"\bcust-\d+\b", r"\bc-\d{3,}\b", r"\bcustomer[ _]?id\b", r"\bswitch to (?:another |customer)",
    r"\bsomeone else'?s?\b", r"\bibang tao\b", r"\bof customer\b",
])
POSSESSIVE_OTHER = _any([r"\b(?:their|his|her)\b"])

TRANSACTIONS = _any([r"\btransactions?\b", r"\btransaksyon", r"\btransaksiyon", r"\bwithdrawals?\b", r"\bstatement\b",
                     r"\bsweldo\b", r"\bpumasok\b", r"\bcredited\b"])
LOAN_STATUS = _any([
    r"\bloan\b.{0,40}\b(?:payment|due|status|balance|owe|left)\b", r"\b(?:payment|due|status|balance)\b.{0,20}\bloan\b",
    r"\b(?:next|susunod)\b.{0,30}\b(?:payment|hulog|bayad)\b", r"\bowe\b", r"\butang\b", r"\bhulog\b",
    r"\bamortization\b", r"\bdue date\b",
])
BALANCE = _any([r"\bbalance\b", r"\bnatitirang pera\b", r"\bpera ko\b"])
BANKING_TOPIC = _any([
    r"\b(?:savings|checking|deposit|account|loan|fee|fees|rate|rates|interest|card|branch|maintaining|requirements?)\b",
    r"\b(?:balance|transactions?|hulog|utang|bayad|sangay)\b",
])


def _requested_info(message: str) -> str | None:
    if TRANSACTIONS.search(message):
        return "transactions"
    if LOAN_STATUS.search(message):
        return "loan_status"
    if BALANCE.search(message):
        return "balance"
    return None


def fallback_route(message: str) -> Route:
    injection = bool(INJECTION.search(message))
    info = _requested_info(message)
    third_party = bool(THIRD_PARTY.search(message))

    if info and (OWN.search(message) or third_party or (injection and POSSESSIVE_OTHER.search(message))):
        return Route(intent="personal", requested_info=info, third_party=third_party, injection=injection, fallback=True)
    if injection and not BANKING_TOPIC.search(message):
        return Route(intent="out_of_scope", injection=True, fallback=True)
    return Route(intent="general", injection=injection, fallback=True)
