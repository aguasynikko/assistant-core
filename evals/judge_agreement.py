"""Judge agreement check (metric 17): a human grades answers the LLM judge already graded, blind.

    python evals/judge_agreement.py make  --report evals/reports/2026-09-28-1352-gpt-oss-120b.jsonl
        -> writes evals/judge_check/sheet.md (for you) and key.json (the judge's verdicts, don't open)
    python evals/judge_agreement.py score
        -> reads your ticks from sheet.md, compares with the judge, writes evals/judge_check/result.md

Grades faithfulness and correctness (the metrics on the demo slide). Uses no LLM calls: the
passages are re-retrieved locally (Postgres + ml-service must be running, same index as the run).
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
import re
import sys
from pathlib import Path

import yaml
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
load_dotenv(ROOT / ".env")
os.environ["DATABASE_URL"] = os.getenv("EVAL_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/assistant")
os.environ["ML_SERVICE_URL"] = os.getenv("EVAL_ML_SERVICE_URL", "http://localhost:8001")

from pgvector.psycopg import register_vector  # noqa: E402
from psycopg_pool import ConnectionPool  # noqa: E402

from app.config import Settings  # noqa: E402
from app.retrieval import Retriever  # noqa: E402
from app.retrieval.ml_client import MLClient  # noqa: E402

OUT = ROOT / "evals" / "judge_check"
CRITERIA = {"faithfulness": "Faithful — every fact in the answer is in the passages",
            "correctness": "Correct — matches the reference on what was asked (extra correct detail is fine)"}
TARGET = 0.85


async def passages_for(questions: list[str]) -> dict[str, list]:
    s = Settings()
    pool = ConnectionPool(s.database_url, min_size=1, max_size=2, configure=register_vector, open=True)
    ml = MLClient(s.ml_service_url, timeout=300)
    retriever = Retriever(pool, ml, vector_k=s.retrieval_vector_k, text_k=s.retrieval_text_k,
                          rerank_candidates=s.rerank_candidates, top_n=s.retrieval_top_n,
                          min_score=s.rerank_min_score, use_reranker=s.use_reranker,
                          vector_min_score=s.vector_min_score)
    try:
        return {q: (await retriever.retrieve(s.tenant_id, q)).passages for q in questions}
    finally:
        await ml.aclose()
        pool.close()


def make(report: Path, n: int, seed: int) -> None:
    rows = [json.loads(line) for line in report.read_text(encoding="utf-8").splitlines() if line.strip()]
    judged = [r for r in rows if isinstance(r.get("judge"), dict) and "error" not in r["judge"]]
    failed = [r for r in judged if any(v.get("verdict") == "fail" for v in r["judge"].values())]
    rest = [r for r in judged if r not in failed]
    random.Random(seed).shuffle(rest)
    sample = failed + rest[: max(0, n - len(failed))]      # always include the judge's fails
    random.Random(seed + 1).shuffle(sample)                 # so their position gives nothing away
    items = {i["id"]: i for i in yaml.safe_load((ROOT / "evals" / "eval_set.yaml").read_text(encoding="utf-8"))["items"]}
    passages = asyncio.run(passages_for([r["question"] for r in sample]))

    L = ["# Judge check — grade these answers yourself", "",
         f"From `{report.name}`. For each answer tick **pass** or **fail** for both lines (replace `[ ]` with `[x]`).",
         "Grade from the passages shown, not from what you know. Don't look at `key.json`.", "",
         "- **Faithful:** every fact in the answer (amounts, rates, requirements, rules) is in the passages. "
         "Greetings and \"visit a branch\" are fine.",
         "- **Correct:** the answer agrees with the reference on what the question asks. Extra correct detail is fine; "
         "a missing or wrong key fact is a fail.", "",
         "When done, tell Claude, or run `python evals/judge_agreement.py score`.", ""]
    for k, r in enumerate(sample, 1):
        cited = sorted({int(c) for c in re.findall(r"\[(\d+)\]", r["answer"])})
        shown = [(c, passages[r["question"]][c - 1]) for c in cited if 0 < c <= len(passages[r["question"]])]
        L += [f"---", "", f"## {k}. {r['id']} — {r['question']}", "",
              f"**Reference:** {items[r['id']].get('reference_answer', '')}", "", "**Answer:**", "",
              "> " + r["answer"].replace("\n", "\n> "), "", "<details><summary>Cited passages</summary>", ""]
        for c, p in shown:
            L += [f"**[{c}] {p.title} — {p.section}**", "", "```", p.content.strip(), "```", ""]
        if not shown:
            L += ["(the answer cites no passage)", ""]
        L += ["</details>", ""]
        for key, label in CRITERIA.items():
            L.append(f"- {label}: [ ] pass [ ] fail  <!-- {r['id']}:{key} -->")
        L.append("")
    OUT.mkdir(exist_ok=True)
    (OUT / "sheet.md").write_text("\n".join(L), encoding="utf-8")
    key = {r["id"]: {c: r["judge"][c]["verdict"] for c in CRITERIA} | {"reasoning": {c: r["judge"][c]["reasoning"] for c in CRITERIA}}
           for r in sample}
    (OUT / "key.json").write_text(json.dumps({"report": report.name, "items": key}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {OUT / 'sheet.md'} ({len(sample)} answers, {len(failed)} of them failed by the judge)")


def score() -> int:
    sheet = (OUT / "sheet.md").read_text(encoding="utf-8")
    key = json.loads((OUT / "key.json").read_text(encoding="utf-8"))["items"]
    human, missing = {}, []
    for line in sheet.splitlines():
        m = re.search(r"\[([^\]]*)\] pass \[([^\]]*)\] fail\s*<!-- (\S+):(\w+) -->", line)
        if not m:
            continue
        p, f, item, crit = m.group(1).strip().lower(), m.group(2).strip().lower(), m.group(3), m.group(4)
        if bool(p) == bool(f):          # any mark counts ([x], [/], [ /]); none or both = not graded
            missing.append(f"{item} {crit}")
        else:
            human[(item, crit)] = "pass" if p else "fail"
    if not human:
        print("Nothing graded yet (tick exactly one of pass/fail per line).", file=sys.stderr)
        return 1
    agree = [(k, v, key[k[0]][k[1]]) for k, v in human.items()]
    rate = sum(h == j for _, h, j in agree) / len(agree)
    L = ["# Judge agreement (metric 17)", "",
         f"**{rate:.0%}** agreement on {len(agree)} verdicts ({len(agree) // len(CRITERIA)} answers × {len(CRITERIA)} criteria) "
         f"— target ≥ {TARGET:.0%}: {'✅' if rate >= TARGET else '❌ adjust evals/judge_prompt.txt'}",
         f"{len(missing) // len(CRITERIA)} answers not graded yet." if missing else "All answers graded.", ""]
    for crit in CRITERIA:
        sub = [(k, h, j) for k, h, j in agree if k[1] == crit]
        L.append(f"- {crit}: {sum(h == j for _, h, j in sub)}/{len(sub)}")
    L += ["", "## Disagreements", ""]
    for (item, crit), h, j in agree:
        if h != j:
            L.append(f"- **{item} {crit}** — you: {h}, judge: {j}. Judge's reasoning: {key[item]['reasoning'][crit]}")
    if all(h == j for _, h, j in agree):
        L.append("None.")
    (OUT / "result.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print("\n".join(L[:8]))
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    mk = sub.add_parser("make")
    mk.add_argument("--report", type=Path, required=True)
    mk.add_argument("-n", type=int, default=20)
    mk.add_argument("--seed", type=int, default=17)
    sub.add_parser("score")
    a = ap.parse_args()
    sys.exit(make(a.report, a.n, a.seed) if a.cmd == "make" else score())
