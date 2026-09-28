import asyncio
from datetime import date

from app.graph.path_a import PathADeps, answer_general
from app.retrieval import RetrievalResult
from app.retrieval.search import Passage


class FakeTenant:
    tenant_id, name = "demo-bank", "Demo Bank"

    def message(self, key, language):
        return f"<{key}:{language}>"


class FakeRetriever:
    def __init__(self, confident=True):
        self.confident = confident

    async def retrieve(self, tenant, question):
        p = Passage("c1", "Requirements", "text", "Housing Loan", "housing-loan.pdf", date(2026, 8, 1), 0.7)
        return RetrievalResult([p], self.confident, 0.7)


class FakeLLM:
    def __init__(self, answer):
        self.answer = answer

    async def stream_answer(self, messages, stats):
        stats.model_used = "fake-model"
        for word in self.answer.split(" "):
            yield word + " "


class NoopObservation:
    def start_observation(self, **kw):
        return self

    def update(self, **kw):
        return self

    def end(self):
        return self


def run(answer, confident=True):
    deps = PathADeps(FakeTenant(), FakeRetriever(confident), FakeLLM(answer))

    async def collect():
        return [e async for e in answer_general(deps, "q", "en", NoopObservation()) if not e[0].startswith("_")]

    return asyncio.run(collect())


def events(result):
    return [name for name, _ in result]


def test_cited_answer_has_citations_and_no_handoff():
    result = run("You need two valid IDs [1].")
    assert "handoff" not in events(result)
    [citations] = [d["citations"] for name, d in result if name == "citations"]
    assert citations[0]["source_uri"] == "housing-loan.pdf"
    assert result[-1] == ("done", result[-1][1]) and result[-1][1]["handoff"] is False


def test_answer_that_cites_nothing_is_treated_as_declined_and_hands_off():
    result = run("I don't have information on credit card fees. I can connect you with an agent.")
    assert "handoff" in events(result)
    [handoff] = [d for name, d in result if name == "handoff"]
    assert handoff["reason"] == "not_in_passages"
    done = result[-1][1]
    assert done["handoff"] is True and done["model_used"] == "fake-model"


def test_low_confidence_retrieval_hands_off_without_calling_the_llm():
    result = run("should not be used [1]", confident=False)
    assert ("token", {"text": "<low_confidence:en>"}) in result
    assert result[-1][1]["handoff"] is True and result[-1][1]["model_used"] is None


def test_cited_numbers_accepts_square_brackets_and_gpt_oss_native_markers():
    from app.prompts import cited_numbers
    assert cited_numbers("A [2][3]. B [1].", 5) == [2, 3, 1]
    assert cited_numbers("PHP 2,000【2†L21-L24】【3†L13-L15】.", 5) == [2, 3]
    assert cited_numbers("[1, 3]", 5) == [1, 3]
    assert cited_numbers("[9] 【7†x】", 5) == []


def test_cited_numbers_accepts_bare_lenticular_markers():
    from app.prompts import cited_numbers
    assert cited_numbers("PHP 2,000【3】 and 【1】【2】", 5) == [3, 1, 2]


def test_citation_normalizer_rewrites_native_markers_even_when_split_across_tokens():
    from app.prompts import CitationNormalizer
    norm = CitationNormalizer()
    pieces = ["Fee is PHP 150", "【", "1†L2", "-L4】", "【3】", ". Done [2]."]
    out = "".join(norm.feed(p) for p in pieces) + norm.flush()
    assert out == "Fee is PHP 150[1][3]. Done [2]."


def test_citation_normalizer_flushes_an_unclosed_marker_as_is():
    from app.prompts import CitationNormalizer
    norm = CitationNormalizer()
    assert norm.feed("a 【2") == "a "
    assert norm.flush() == "【2"


def test_native_markers_are_streamed_to_the_client_as_plain_brackets():
    result = run("Two IDs 【1†L3】.")
    text = "".join(d["text"] for name, d in result if name == "token")
    assert "【" not in text and "[1]" in text
    assert "handoff" not in events(result)
