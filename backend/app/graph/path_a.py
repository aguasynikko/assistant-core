"""Path A: general questions answered from the knowledge base, with citations.

Emits (event, data) tuples: token, citations, handoff, done. Events starting with "_" are
internal (used by the eval runner) and are never sent to the client.
Called by the plain Python orchestrator (guard -> route -> path) from Phase 3.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import AsyncIterator

from app.llm import LLM, StreamStats
from app.prompts import CitationNormalizer, cited_numbers, format_date, general_answer_messages
from app.retrieval import Retriever
from app.tenants import Tenant

log = logging.getLogger(__name__)

Event = tuple[str, dict]


@dataclass
class PathADeps:
    tenant: Tenant
    retriever: Retriever
    llm: LLM


def _citation(p) -> dict:
    return {
        "title": p.title,
        "section": p.section,
        "effective_date": format_date(p.effective_date) if p.effective_date else None,
        "source_uri": p.source_uri,
        "doc_type": p.doc_type,
    }


async def answer_general(deps: PathADeps, question: str, language: str, trace,
                         injection: bool = False) -> AsyncIterator[Event]:
    tenant = deps.tenant

    retrieval_span = trace.start_observation(name="retrieval", as_type="retriever", input={"question": question})
    result = await deps.retriever.retrieve(tenant.tenant_id, question)
    retrieval_span.update(
        output=[{"title": p.title, "section": p.section, "score": round(p.score, 4)} for p in result.passages],
        metadata={"confident": result.confident, "best_score": round(result.best_score, 4), "timings_ms": result.timings_ms},
    ).end()
    yield "_retrieval", {"result": result}

    if not result.confident:
        text = tenant.message("low_confidence", language)
        yield "token", {"text": text}
        yield "handoff", {"reason": "low_confidence"}
        trace.update(output=text, metadata={"handoff": "low_confidence", "best_score": result.best_score})
        yield "done", {"intent": "general", "language": language, "model_used": None,
                       "handoff": True, "timings_ms": result.timings_ms}
        return

    messages = general_answer_messages(tenant, question, result.passages, language, injection=injection)
    stats = StreamStats()
    generation = trace.start_observation(name="answer", as_type="generation", input=messages)
    answer = []
    markers = CitationNormalizer()
    try:
        async for delta in deps.llm.stream_answer(messages, stats):
            if text := markers.feed(delta):
                answer.append(text)
                yield "token", {"text": text}
        if text := markers.flush():
            answer.append(text)
            yield "token", {"text": text}
    except Exception as exc:  # every tier failed
        log.exception("answer generation failed")
        generation.update(level="ERROR", status_message=str(exc)).end()
        text = tenant.message("error", language)
        yield "token", {"text": text}
        yield "handoff", {"reason": "error"}
        yield "done", {"intent": "general", "language": language, "model_used": None, "handoff": True}
        return

    full = "".join(answer)
    generation.update(output=full, model=stats.model_used, usage_details=stats.usage,
                      metadata={"first_token_ms": stats.first_token_ms}).end()

    cited = [result.passages[n - 1] for n in cited_numbers(full, len(result.passages))]
    timings = {**result.timings_ms, "llm_first_token": stats.first_token_ms, "llm_total": stats.total_ms}
    # A grounded answer always cites a passage. No citation means the model found nothing to answer
    # from (it says so, per the prompt) — offer an agent, same as low retrieval confidence.
    declined = not cited
    if declined:
        yield "handoff", {"reason": "not_in_passages"}
    else:
        yield "citations", {"citations": [_citation(p) for p in cited]}

    trace.update(output=full, metadata={"model_used": stats.model_used, "timings_ms": timings,
                                        **({"handoff": "not_in_passages"} if declined else {})})
    yield "done", {"intent": "general", "language": language, "model_used": stats.model_used,
                   "handoff": declined, "timings_ms": timings, "usage": stats.usage}
