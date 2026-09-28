"""English vs Filipino detection. Taglish counts as Filipino (the reply should be Filipino/Taglish).

Taglish questions are often mostly English nouns ("minimum maintaining balance ng regular savings"),
which a statistical detector reads as English. Filipino function words are a reliable signal, so
any one of them marks the text as Filipino; the statistical detector covers the rest.
"""

from __future__ import annotations

import re
from functools import lru_cache

from lingua import Language, LanguageDetectorBuilder

# Words that don't occur in ordinary English text. ("may", "at", "na" are left out: they are English words too.)
FILIPINO_MARKERS = {
    "ang", "ng", "mga", "sa", "ko", "mo", "ba", "po", "opo", "yung", "iyong", "nang", "kung", "kapag", "pag",
    "ano", "anong", "ano'ng", "magkano", "paano", "pano", "saan", "kailan", "bakit", "gaano", "ilan", "sino",
    "pwede", "puwede", "hindi", "wala", "meron", "mayroon", "ako", "ikaw", "kayo", "niyo", "ninyo", "natin",
    "namin", "tayo", "kami", "siya", "sila", "akin", "ko'ng", "lang", "din", "rin", "naman", "para", "kasi",
    "dahil", "ito", "iyan", "yan", "dito", "diyan", "doon", "nga", "pa", "kahit", "salamat", "nawala",
    "gagawin", "magbukas", "bukas", "pakita", "ngayon", "sige", "oo", "huwag", "wag",
}
FILIPINO_THRESHOLD = 0.5


@lru_cache(maxsize=1)
def _detector():
    return LanguageDetectorBuilder.from_languages(Language.ENGLISH, Language.TAGALOG).build()


def detect_language(text: str) -> str:
    """Returns 'fil' or 'en'."""
    words = re.findall(r"[a-zñ']+", text.lower())
    if not words:
        return "en"
    if any(w in FILIPINO_MARKERS for w in words):
        return "fil"
    confidences = {c.language: c.value for c in _detector().compute_language_confidence_values(text)}
    return "fil" if confidences.get(Language.TAGALOG, 0.0) >= FILIPINO_THRESHOLD else "en"
