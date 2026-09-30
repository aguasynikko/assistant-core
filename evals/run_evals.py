"""Runs the eval set against Path A with one pinned model and writes a Markdown report.

Metrics (CLAUDE.md Section 10): 1 hit rate@5, 2 MRR before/after rerank, 3 key-fact match,
4-7 LLM judge (faithfulness, correctness, relevance, citation accuracy), 8 fallback on
unanswerable, 10 language match, 15 latency, 18 cosine similarity to reference.

Runs in-process with the backend code (same functions /chat uses), against local Postgres and
ml-service by default. Needs: docker compose up -d postgres ml-service, and docs ingested.

    python evals/run_evals.py                                   # pin the first model of LLM_ANSWER_CHAIN
    python evals/run_evals.py --model groq/openai/gpt-oss-20b   # pin another candidate
    python evals/run_evals.py --ids gen-001,gen-020             # quick subset
    python evals/run_evals.py --judge                           # milestone run: add the LLM judge

Saving quota: the judge is off unless --judge is passed. LLM calls are cached in evals/.cache/,
keyed by model + full prompt + params, so a re-run only pays for items whose prompt changed
(e.g. after a prompt edit or re-ingestion). Cached items are excluded from latency; pass
--no-cache for a fresh run when latency matters.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import re
import statistics
import sys
import time
from datetime import datetime
from pathlib import Path

import yaml
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
load_dotenv(ROOT / ".env")
# Host-side defaults: the compose services' published ports
os.environ["DATABASE_URL"] = os.getenv("EVAL_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/assistant")
os.environ["ML_SERVICE_URL"] = os.getenv("EVAL_ML_SERVICE_URL", "http://localhost:8001")
os.environ.setdefault("TENANTS_DIR", str(ROOT / "tenants"))
os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

from pgvector.psycopg import register_vector  # noqa: E402
from psycopg_pool import ConnectionPool  # noqa: E402

from app.config import Settings  # noqa: E402
from app.graph.path_a import PathADeps, answer_general  # noqa: E402
from app.language import detect_language  # noqa: E402
from app.llm import LLM  # noqa: E402
from app.retrieval import Retriever  # noqa: E402
from app.retrieval.ml_client import MLClient  # noqa: E402
from app.tenants import load_tenant  # noqa: E402
from app.tracing import Tracer, _NoopObservation  # noqa: E402

TARGETS = {  # metric -> (target, higher_is_better)
    "hit_rate_at_5": (0.90, True), "key_fact_match": (0.90, True), "faithfulness": (0.95, True),
    "correctness": (0.85, True), "relevance": (0.90, True), "citation_accuracy": (0.90, True),
    "fallback_on_unanswerable": (0.90, True), "language_match": (0.95, True),
}
JUDGE_KEYS = {"faithfulness": "faithfulness", "correctness": "correctness",
              "relevance": "relevance", "citations": "citation_accuracy"}


CACHE_DIR = ROOT / "evals" / ".cache"
FAMILIES = (("gpt-oss", "openai"), ("gpt-", "openai"), ("qwen", "qwen"), ("llama", "meta"), ("gemini", "google"),
            ("gemma", "google"), ("mistral", "mistral"), ("deepseek", "deepseek"), ("kimi", "moonshot"))


def model_family(model: str) -> str:
    """Model family regardless of host: groq/openai/gpt-oss-120b and ollama/gpt-oss:120b are both 'openai'."""
    name = model.lower()
    return next((fam for key, fam in FAMILIES if key in name), name.split("/")[-1])


def pick_judge(candidates: list[str], answer_model: str) -> str | None:
    """First candidate from another family than the answering model (CLAUDE.md Section 10)."""
    return next((m for m in candidates if model_family(m) != model_family(answer_model)), None)


class CachedLLM(LLM):
    """LLM with an on-disk cache for eval runs. Same model + messages + params -> stored response,
    so re-running unchanged items costs no quota. `last_cached` tells run_item whether the last
    answer came from the cache (its latency is then not real)."""

    def __init__(self, settings: Settings, read_cache: bool = True):
        super().__init__(settings)
        self.read_cache = read_cache
        self.last_cached = False
        CACHE_DIR.mkdir(exist_ok=True)

    @staticmethod
    def _path(model: str, messages: list[dict], params: dict) -> Path:
        key = json.dumps({"model": model, "messages": messages, "params": params}, sort_keys=True, ensure_ascii=False)
        return CACHE_DIR / f"{hashlib.sha256(key.encode('utf-8')).hexdigest()}.json"

    def _load(self, path: Path) -> dict | None:
        if self.read_cache and path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
        return None

    async def stream_answer(self, messages, stats):
        params = {k: v for k, v in self._params().items() if k != "stream_options"}
        path = self._path(self.settings.llm_pin_model, messages, params)
        hit = self._load(path)
        self.last_cached = hit is not None
        if hit:
            stats.model_used, stats.usage = hit["model_used"], hit["usage"]
            yield hit["text"]
            return
        parts = []
        async for delta in super().stream_answer(messages, stats):
            parts.append(delta)
            yield delta
        path.write_text(json.dumps({"text": "".join(parts), "model_used": stats.model_used, "usage": stats.usage},
                                   ensure_ascii=False), encoding="utf-8")

    async def complete(self, model, messages, **kwargs):
        path = self._path(model, messages, kwargs)
        hit = self._load(path)
        if hit:
            return hit["text"]
        text = await super().complete(model, messages, **kwargs)
        path.write_text(json.dumps({"text": text}, ensure_ascii=False), encoding="utf-8")
        return text


def norm(text: str) -> str:
    """Case-insensitive, and '1.00%' == '1%' == '1.0%'. Unicode hyphens/spaces (GPT-OSS writes
    '8888‑0000' with U+2011) count as plain ones, and a hyphen between letters counts as a space
    ('real-estate' == 'real estate')."""
    text = re.sub(r"[‐-―−]", "-", text.lower())
    text = re.sub(r"[    ]", " ", text)
    text = re.sub(r"(?<=[a-z])-(?=[a-z])", " ", text)
    text = re.sub(r"(?<=\d) +%", "%", text)                     # '1.25 %' == '1.25%'
    text = re.sub(r"\b(one|two|three|four|five|six|seven|eight|nine|ten)\b",   # 'six times' == '6 times'
                  lambda m: str(_NUMBER_WORDS[m.group(1)]), text)
    return re.sub(r"(\d+)\.0+(?=\D|$)", r"\1", text)


_NUMBER_WORDS = {w: i for i, w in enumerate("one two three four five six seven eight nine ten".split(), 1)}


def reciprocal_rank(sources: list[str], expected: set[str]) -> float:
    for rank, src in enumerate(sources, 1):
        if Path(src).name in expected:
            return 1.0 / rank
    return 0.0


def pct(values: list[float], p: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, max(0, round(p / 100 * len(ordered) + 0.5) - 1))]


def mean(values: list) -> float | None:
    values = [v for v in values if v is not None]
    return sum(values) / len(values) if values else None


async def judge(llm: LLM, model: str, item: dict, answer: str, passages) -> dict:
    prompt = (ROOT / "evals" / "judge_prompt.txt").read_text(encoding="utf-8")
    context = "\n\n".join(f"[{i}] {p.title} — {p.section}\n{p.content}" for i, p in enumerate(passages, 1))
    user = (f"QUESTION:\n{item['question']}\n\nPASSAGES:\n{context}\n\nANSWER:\n{answer}\n\n"
            f"REFERENCE:\n{item.get('reference_answer', '')}")
    raw = await llm.complete(model, [{"role": "system", "content": prompt}, {"role": "user", "content": user}],
                             temperature=0, response_format={"type": "json_object"})
    raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.DOTALL).strip()
    try:
        data = json.loads(raw)
        return {k: data[k] for k in JUDGE_KEYS}
    except (json.JSONDecodeError, KeyError, TypeError):
        return {"error": raw[:500]}


async def run_item(item: dict, deps: PathADeps, llm: LLM, ml: MLClient, judge_model: str | None, parent) -> dict:
    question = item["question"]
    language = detect_language(question)
    span = parent.start_observation(name=item["id"], input={"question": question})
    start = time.perf_counter()
    first_token_ms, parts, citations, handoff, model_used, retrieval = None, [], [], False, None, None
    handoff_reason, server_timings, usage = None, {}, {}
    async for event, data in answer_general(deps, question, language, span):
        if event == "_retrieval":
            retrieval = data["result"]
        elif event == "token":
            first_token_ms = first_token_ms or int((time.perf_counter() - start) * 1000)
            parts.append(data["text"])
        elif event == "citations":
            citations = data["citations"]
        elif event == "handoff":
            handoff, handoff_reason = True, data.get("reason")
        elif event == "done":
            model_used = data.get("model_used")
            server_timings = data.get("timings_ms") or {}
            usage = data.get("usage") or {}
    full_ms = int((time.perf_counter() - start) * 1000)
    # The wall clock includes waiting out rate limits (pinned runs wait instead of falling back).
    # Report what a user would see: retrieval + the successful LLM attempt.
    if server_timings.get("llm_first_token") is not None:
        pre = server_timings.get("embed", 0) + server_timings.get("search", 0) + server_timings.get("rerank", 0)
        first_token_ms = pre + server_timings["llm_first_token"]
        full_ms = pre + server_timings["llm_total"]
    answer = "".join(parts)
    span.update(output=answer).end()
    # Cached answers (or handoffs with no LLM call) have no real latency: report none.
    cached = getattr(llm, "last_cached", False) and server_timings.get("llm_first_token") is None
    if cached:
        first_token_ms = full_ms = None
    if hasattr(llm, "last_cached"):
        llm.last_cached = False

    expected = set(item.get("expected_sources") or [])
    answerable = item.get("answerable", False) and item["category"] == "general"
    top_sources = [p.source_uri for p in retrieval.passages] if retrieval else []
    r = {
        "id": item["id"], "category": item["category"], "language": item["language"], "question": question,
        "answer": answer, "handoff": handoff, "handoff_reason": handoff_reason, "model_used": model_used, "citations": citations,
        "first_token_ms": first_token_ms, "full_ms": full_ms, "cached": cached,
        "best_score": round(retrieval.best_score, 4) if retrieval else None,
        "top_sources": [Path(s).name for s in top_sources],
        "timings_ms": retrieval.timings_ms if retrieval else {}, "usage": usage,
    }
    if answerable:
        r["hit"] = any(Path(s).name in expected for s in top_sources)
        r["rr_before"] = reciprocal_rank(retrieval.sources_before_rerank, expected) if retrieval else 0.0
        r["rr_after"] = reciprocal_rank(retrieval.sources_after_rerank, expected) if retrieval else 0.0
        facts = item.get("must_include") or []
        r["key_facts"] = all(norm(f) in norm(answer) for f in facts) if facts else None
        r["missing_facts"] = [f for f in facts if norm(f) not in norm(answer)]
        if judge_model and not handoff and retrieval:
            r["judge"] = await judge(llm, judge_model, item, answer, retrieval.passages)
        if item.get("reference_answer") and answer:
            a, b = await ml.embed([answer, item["reference_answer"]])
            r["cosine"] = round(sum(x * y for x, y in zip(a, b)), 4)
    if item["category"] == "unanswerable":
        r["fallback_ok"] = handoff
    expected_lang = "en" if item["language"] == "en" else "fil"
    r["language_ok"] = detect_language(answer) == expected_lang if answer else False
    return r


def summarize(results: list[dict], pin: str) -> dict:
    ans = [r for r in results if "hit" in r]
    judged = [r for r in ans if isinstance(r.get("judge"), dict) and "error" not in r["judge"]]
    s = {
        "items": len(results),
        "hit_rate_at_5": mean([r["hit"] for r in ans]),
        "mrr_before_rerank": mean([r["rr_before"] for r in ans]),
        "mrr_after_rerank": mean([r["rr_after"] for r in ans]),
        "key_fact_match": mean([r["key_facts"] for r in ans if r["key_facts"] is not None]),
        "fallback_on_unanswerable": mean([r["fallback_ok"] for r in results if "fallback_ok" in r]),
        "false_handoff_rate": mean([r["handoff"] for r in ans]),
        "language_match": mean([r["language_ok"] for r in results]),
        "cosine_to_reference": mean([r.get("cosine") for r in ans]),
        "judged_items": len(judged),
        "judge_errors": sum(1 for r in ans if isinstance(r.get("judge"), dict) and "error" in r["judge"]),
    }
    for key, metric in JUDGE_KEYS.items():
        s[metric] = mean([r["judge"][key]["verdict"] == "pass" for r in judged]) if judged else None
    firsts = [r["first_token_ms"] for r in results if r["first_token_ms"]]
    fulls = [r["full_ms"] for r in results if r["full_ms"] is not None]
    s["cached_answers"] = sum(1 for r in results if r.get("cached"))
    s.update({"first_token_p50_ms": pct(firsts, 50), "first_token_p95_ms": pct(firsts, 95),
              "full_p50_ms": pct(fulls, 50), "full_p95_ms": pct(fulls, 95)})
    s["avg_input_tokens"] = mean([r["usage"].get("input") for r in results if r.get("usage")])
    s["avg_output_tokens"] = mean([r["usage"].get("output") for r in results if r.get("usage")])
    reranks = [r["timings_ms"].get("rerank") for r in results if r["timings_ms"].get("rerank")]
    s["rerank_p50_ms"] = pct(reranks, 50)
    used = {r["model_used"] for r in results if r["model_used"]}
    s["models_used"] = sorted(used)
    s["valid"] = all(pin.endswith(m) or m.endswith(pin.split("/", 1)[-1]) for m in used)
    return s


def fmt(v) -> str:
    if v is None:
        return "—"
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, float):
        return f"{v:.1%}" if v <= 1 else f"{v:.0f}"
    return str(v)


def write_report(path: Path, s: dict, results: list[dict], meta: dict) -> None:
    L = [f"# Eval report — {meta['label']}", "",
         f"- Run: {meta['started']} · model **{meta['model']}** (pinned) · judge {meta['judge'] or 'off'}",
         f"- Items: {s['items']} ({meta['categories']}) · reranker {'on' if meta['reranker'] else 'off'} "
         f"· {'RERANK_MIN_SCORE' if meta['reranker'] else 'VECTOR_MIN_SCORE'} {meta['min_score']} "
         f"· passages to LLM {meta['top_n']} · max tokens {meta['max_tokens'] or 'default'}",
         f"- Run valid (no fallback to another model): **{fmt(s['valid'])}** — models used: {', '.join(s['models_used']) or '—'}",
         "", "## Metrics", "", "| # | Metric | Result | Target | Status |", "|---|---|---|---|---|"]
    rows = [("1", "Hit rate @5", "hit_rate_at_5"), ("3", "Key fact match", "key_fact_match"),
            ("4", "Faithfulness (judge)", "faithfulness"), ("5", "Correctness (judge)", "correctness"),
            ("6", "Answer relevance (judge)", "relevance"), ("7", "Citation accuracy (judge)", "citation_accuracy"),
            ("8", "Fallback on unanswerable", "fallback_on_unanswerable"), ("10", "Language match", "language_match")]
    for num, name, key in rows:
        target, _ = TARGETS[key]
        v = s[key]
        status = "—" if v is None else ("✅" if v >= target else "❌")
        L.append(f"| {num} | {name} | {fmt(v)} | ≥ {target:.0%} | {status} |")
    mrr_ok = (s["mrr_after_rerank"] or 0) >= (s["mrr_before_rerank"] or 0)
    if s["mrr_before_rerank"] is None:
        L.append("| 2 | MRR | — | | |")
    elif meta["reranker"]:
        L.append(f"| 2 | MRR before → after rerank | {s['mrr_before_rerank']:.3f} → {s['mrr_after_rerank']:.3f} "
                 f"| higher after | {'✅' if mrr_ok else '❌'} |")
    else:
        L.append(f"| 2 | MRR (RRF, reranker off) | {s['mrr_before_rerank']:.3f} | higher after rerank | n/a |")
    L.append(f"| 15 | Latency first token p50 / p95 | {fmt(s['first_token_p50_ms'])} / {fmt(s['first_token_p95_ms'])} ms "
             f"| < ~2000 ms | {'—' if s['first_token_p50_ms'] is None else ('✅' if s['first_token_p50_ms'] < 2000 else '❌')} |")
    L.append(f"| 15 | Latency full answer p50 / p95 | {fmt(s['full_p50_ms'])} / {fmt(s['full_p95_ms'])} ms | track | |")
    L.append(f"| 18 | Cosine similarity to reference (mean) | {s['cosine_to_reference']:.3f} | trend only | |"
             if s["cosine_to_reference"] is not None else "| 18 | Cosine similarity | — | | |")
    L += ["", f"Other: {s['cached_answers']} answers from the eval cache (excluded from latency); "
          f"false handoff on answerable questions {fmt(s['false_handoff_rate'])}; "
          f"tokens per answer: input {fmt(s['avg_input_tokens'])}, output {fmt(s['avg_output_tokens'])}; "
          f"rerank p50 {fmt(s['rerank_p50_ms'])} ms; judged {s['judged_items']} items, judge errors {s['judge_errors']}.",
          "", "## Failures", ""]
    any_fail = False
    for r in results:
        problems = []
        if r.get("hit") is False:
            problems.append(f"retrieval miss (top 5: {', '.join(r['top_sources'])})")
        if r.get("missing_facts"):
            problems.append(f"missing facts {r['missing_facts']}")
        if r.get("handoff") and "hit" in r:
            problems.append(f"handed off: {r.get('handoff_reason')} (best score {r['best_score']})")
        if r.get("fallback_ok") is False:
            problems.append(f"answered instead of fallback (best score {r['best_score']})")
        if not r.get("language_ok"):
            problems.append("wrong reply language")
        for key, j in (r.get("judge") or {}).items():
            if isinstance(j, dict) and j.get("verdict") == "fail":
                problems.append(f"judge {key}: {j.get('reasoning', '')}")
        if problems:
            any_fail = True
            L.append(f"### {r['id']} — {r['question']}")
            L += [f"- {p}" for p in problems]
            L += ["", "> " + (r["answer"] or "(no answer)").replace("\n", "\n> "), ""]
    if not any_fail:
        L.append("None.")
    L += ["", "## All items", "", "| id | lang | hit | RR→ | facts | judge F/C/R/Cit | handoff | score | 1st token ms |",
          "|---|---|---|---|---|---|---|---|---|"]
    for r in results:
        j = r.get("judge") or {}
        jv = "/".join(("✓" if j.get(k, {}).get("verdict") == "pass" else "✗") for k in JUDGE_KEYS) if j and "error" not in j else "—"
        L.append(f"| {r['id']} | {r['language']} | {fmt(r.get('hit'))} | {r.get('rr_after', '—') if 'rr_after' in r else '—'} "
                 f"| {fmt(r.get('key_facts'))} | {jv} | {fmt(r['handoff'])} | {r['best_score']} | {r['first_token_ms']} |")
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


async def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", help="model to pin (default: first of LLM_ANSWER_CHAIN)")
    ap.add_argument("--categories", default="general,unanswerable")
    ap.add_argument("--ids", help="comma-separated item ids")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--judge", nargs="?", const="auto", metavar="MODEL",
                    help="add the LLM judge (milestone runs only). Default model: first of LLM_JUDGE_MODEL "
                         "from another family than the answering model")
    ap.add_argument("--no-judge", action="store_true", help=argparse.SUPPRESS)  # old flag; judge is off by default
    ap.add_argument("--no-cache", action="store_true", help="ignore cached LLM responses (fresh calls, real latency)")
    ap.add_argument("--no-langfuse", action="store_true")
    ap.add_argument("--no-reranker", action="store_true")
    ap.add_argument("--min-score", type=float)
    ap.add_argument("--label", default="")
    ap.add_argument("--top-n", type=int, help="passages sent to the LLM (default: RETRIEVAL_TOP_N)")
    ap.add_argument("--max-tokens", type=int, help="answer token cap (default: LLM_MAX_TOKENS)")
    args = ap.parse_args()

    base = Settings()
    pin = args.model or (base.answer_chain[0] if base.answer_chain else "")
    if not pin:
        print("No model: pass --model or set LLM_ANSWER_CHAIN", file=sys.stderr)
        return 2
    use_reranker = base.use_reranker and not args.no_reranker
    threshold_key = "rerank_min_score" if use_reranker else "vector_min_score"
    min_score = args.min_score if args.min_score is not None else getattr(base, threshold_key)
    update = {"llm_pin_model": pin, threshold_key: min_score, "use_reranker": use_reranker}
    if args.top_n:
        update["retrieval_top_n"] = args.top_n
    if args.max_tokens is not None:
        update["llm_max_tokens"] = args.max_tokens
    s = base.model_copy(update=update)
    judge_model = None
    if args.judge and not args.no_judge:
        candidates = [m.strip() for m in s.llm_judge_model.split(",") if m.strip()]
        judge_model = pick_judge([args.judge] if args.judge != "auto" else candidates, pin)
        if not judge_model:
            print(f"No judge from another family than {pin} (checked: {args.judge if args.judge != 'auto' else candidates}). "
                  "Add one to LLM_JUDGE_MODEL.", file=sys.stderr)
            return 2

    items = yaml.safe_load((ROOT / "evals" / "eval_set.yaml").read_text(encoding="utf-8"))["items"]
    cats = set(args.categories.split(","))
    items = [i for i in items if i["category"] in cats]
    if args.ids:
        wanted = set(args.ids.split(","))
        items = [i for i in items if i["id"] in wanted]
    items = items[: args.limit] if args.limit else items

    pool = ConnectionPool(s.database_url, min_size=1, max_size=3, configure=register_vector, open=True)
    ml = MLClient(s.ml_service_url, timeout=300)
    llm = CachedLLM(s, read_cache=not args.no_cache)
    deps = PathADeps(tenant=load_tenant(s.tenants_dir, s.tenant_id), llm=llm,
                     retriever=Retriever(pool, ml, vector_k=s.retrieval_vector_k, text_k=s.retrieval_text_k,
                                         rerank_candidates=s.rerank_candidates, top_n=s.retrieval_top_n,
                                         min_score=s.rerank_min_score, use_reranker=s.use_reranker,
                                         vector_min_score=s.vector_min_score))
    tracer = Tracer(s) if not args.no_langfuse else None
    started = datetime.now()
    label = args.label or f"{started:%Y-%m-%d %H:%M} {pin}"
    root = (tracer.start_trace("eval-run", f"eval-{started:%Y%m%d-%H%M%S}", input={"label": label, "model": pin})
            if tracer else _NoopObservation())

    # Warm-up so model loading doesn't count as latency
    await ml.embed(["warm up"])
    if s.use_reranker:
        await ml.rerank("warm up", ["warm up"])

    results = []
    try:
        for n, item in enumerate(items, 1):
            r = await run_item(item, deps, llm, ml, judge_model, root)
            results.append(r)
            flag = "handoff" if r["handoff"] else ("hit" if r.get("hit") else ("miss" if "hit" in r else ""))
            timing = "cached" if r["cached"] else f"first {r['first_token_ms']} ms  full {r['full_ms']} ms"
            print(f"[{n}/{len(items)}] {item['id']:<8} {flag:<7} {timing}")
    finally:
        await ml.aclose()
        pool.close()

    summary = summarize(results, pin)
    reports = ROOT / "evals" / "reports"
    reports.mkdir(exist_ok=True)
    stem = f"{started:%Y-%m-%d-%H%M}-{pin.split('/')[-1]}"
    meta = {"label": label, "started": f"{started:%Y-%m-%d %H:%M}", "model": pin, "judge": judge_model,
            "categories": args.categories, "reranker": s.use_reranker, "min_score": min_score,
            "top_n": s.retrieval_top_n, "max_tokens": s.llm_max_tokens}
    write_report(reports / f"{stem}.md", summary, results, meta)
    with (reports / f"{stem}.jsonl").open("w", encoding="utf-8") as f:
        for r in results:
            f.write(json.dumps(r, ensure_ascii=False, default=str) + "\n")

    for key, value in summary.items():
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            root.score_trace(name=key, value=float(value)) if hasattr(root, "score_trace") else None
    root.update(output=summary).end()
    if tracer:
        tracer.flush()

    print(f"\nReport: evals/reports/{stem}.md")
    for key in ("hit_rate_at_5", "mrr_before_rerank", "mrr_after_rerank", "key_fact_match", "faithfulness",
                "correctness", "relevance", "citation_accuracy", "fallback_on_unanswerable", "language_match",
                "first_token_p50_ms", "full_p50_ms", "avg_input_tokens", "avg_output_tokens", "cached_answers", "valid"):
        print(f"  {key:<26} {fmt(summary[key])}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
