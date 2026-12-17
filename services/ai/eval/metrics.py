"""Metric truy xuất (port từ P4 RAGScore T2, viết sẵn kèm test xanh)."""

import math
from typing import Any

from ai.textnorm import tokens

RELEVANCE_THRESHOLD = 0.6

type Row = dict[str, Any]  # một dòng JSON (chunk, câu hỏi, kết quả đo)


def snippet_overlap(snippet: str, text: str) -> float:
    want = set(tokens(snippet))
    if not want:
        raise ValueError("snippet has no tokens")
    return len(want & set(tokens(text))) / len(want)


def is_relevant(chunk: Row, question: Row, threshold: float = RELEVANCE_THRESHOLD) -> bool:
    return chunk["archive_id"] == question["archive_id"] and (
        snippet_overlap(question["gold_snippet"], chunk["text"]) >= threshold
    )


def first_relevant_rank(retrieved: list[Row], question: Row, k: int = 10) -> int | None:
    for rank, chunk in enumerate(retrieved[:k], start=1):
        if is_relevant(chunk, question):
            return rank
    return None


def recall_at_k(ranks: list[int | None], k: int = 5) -> float:
    if not ranks:
        raise ValueError("no ranks")
    return sum(1 for r in ranks if r is not None and r <= k) / len(ranks)


def mrr_at_k(ranks: list[int | None], k: int = 10) -> float:
    if not ranks:
        raise ValueError("no ranks")
    return sum(1.0 / r for r in ranks if r is not None and r <= k) / len(ranks)


def percentile(values: list[float], p: float) -> float:
    """Nội suy tuyến tính, giống numpy.percentile mặc định."""
    if not values:
        raise ValueError("no values")
    ordered = sorted(values)
    pos = (len(ordered) - 1) * p / 100
    lo, hi = math.floor(pos), math.ceil(pos)
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (pos - lo)


def summarize(rows: list[Row]) -> Row:
    """rows: mỗi dòng có first_rank, latency_ms, qtype."""
    ranks = [r["first_rank"] for r in rows]
    lat = [r["latency_ms"] for r in rows]
    by_qtype: dict[str, Row] = {}
    for qtype in sorted({r["qtype"] for r in rows}):
        sub = [r["first_rank"] for r in rows if r["qtype"] == qtype]
        by_qtype[qtype] = {
            "n": len(sub),
            "recall_at_5": round(recall_at_k(sub, 5), 4),
            "mrr_at_10": round(mrr_at_k(sub, 10), 4),
        }
    return {
        "n": len(rows),
        "recall_at_5": round(recall_at_k(ranks, 5), 4),
        "mrr_at_10": round(mrr_at_k(ranks, 10), 4),
        "latency_ms_p50": round(percentile(lat, 50), 4),
        "latency_ms_p95": round(percentile(lat, 95), 4),
        "by_qtype": by_qtype,
    }
