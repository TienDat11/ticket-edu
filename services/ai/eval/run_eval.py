"""Chạy eval truy xuất T8 trên fixtures: recall/MRR theo 3 mode + probe rò rỉ giữa các khoa."""

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any

from ai.retrieval.embedders import get_embedder
from ai.retrieval.search import MODES, ArchiveIndex
from eval.fixtures_io import dataset_sha256, load, validate
from eval.metrics import first_relevant_rank, summarize

K = 10


def run(embedder_name: str = "hash") -> dict[str, Any]:
    errors = validate()
    if errors:
        raise ValueError("fixtures lỗi: " + "; ".join(errors))
    docs, questions, probes = load()
    index = ArchiveIndex(docs, get_embedder(embedder_name))

    leak_count = 0
    for probe in probes:
        for mode in MODES:
            hits = index.search(probe["question"], department_ids=probe["scope"], mode=mode, k=K)
            leak_count += sum(1 for h in hits if h["department_id"] not in probe["scope"])

    modes_summary: dict[str, Any] = {}
    for mode in MODES:
        rows: list[dict[str, Any]] = []
        for q in questions:
            doc = next(d for d in docs if d.archive_id == q["archive_id"])
            started = time.perf_counter()
            hits = index.search(q["question"], department_ids=[doc.department_id], mode=mode, k=K)
            latency_ms = (time.perf_counter() - started) * 1000
            rank = first_relevant_rank(hits, q, k=K)
            rows.append({"first_rank": rank, "latency_ms": latency_ms, "qtype": q["qtype"]})
        modes_summary[mode] = summarize(rows)

    return {
        "dataset_sha256": dataset_sha256(),
        "embedder": index.embedder.name,
        "n_questions": len(questions),
        "n_probes": len(probes),
        "leak_count": leak_count,
        "modes": modes_summary,
    }


def _print_table(result: dict[str, Any]) -> None:
    print(
        f"dataset {result['dataset_sha256'][:12]} | embedder {result['embedder']} | "
        f"{result['n_questions']} câu hỏi, {result['n_probes']} probe "
        f"| leak {result['leak_count']}"
    )
    print()
    print("| mode | recall@5 | mrr@10 | p50 (ms) | p95 (ms) |")
    print("|------|----------|--------|----------|----------|")
    for mode, m in result["modes"].items():
        print(
            f"| {mode} | {m['recall_at_5']:.4f} | {m['mrr_at_10']:.4f} "
            f"| {m['latency_ms_p50']:.1f} | {m['latency_ms_p95']:.1f} |"
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="eval.run_eval")
    parser.add_argument("--embedder", default="hash")
    parser.add_argument("--out", default=Path("eval/results/latest.json"), type=Path)
    args = parser.parse_args(argv)
    try:
        result = run(args.embedder)
    except ValueError as exc:
        print(f"ERROR {exc}")
        return 2
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    _print_table(result)
    return 0


if __name__ == "__main__":
    sys.exit(main())
