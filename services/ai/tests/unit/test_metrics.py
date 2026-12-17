import unicodedata

import pytest

from eval.metrics import (
    first_relevant_rank,
    is_relevant,
    mrr_at_k,
    percentile,
    recall_at_k,
    snippet_overlap,
    summarize,
)

SNIPPET = "Nhóm dùng mã QR dán trên gáy sách để mượn trả"
Q = {"id": "q1", "archive_id": 7, "gold_snippet": SNIPPET}


def chunk(archive_id: int, text: str) -> dict:
    return {"chunk_id": f"a{archive_id}-000", "archive_id": archive_id, "text": text}


def test_overlap_full_partial_and_nfc():
    assert (
        snippet_overlap(SNIPPET, "Theo báo cáo, NHÓM DÙNG MÃ QR dán trên gáy sách để mượn trả.")
        == 1.0
    )
    assert snippet_overlap("một hai ba bốn", "một hai") == 0.5
    assert snippet_overlap(unicodedata.normalize("NFD", SNIPPET), SNIPPET) == 1.0
    with pytest.raises(ValueError, match="no tokens"):
        snippet_overlap("  ", "abc")


def test_is_relevant_needs_same_archive_and_threshold():
    assert is_relevant(chunk(7, SNIPPET), Q) is True
    assert is_relevant(chunk(8, SNIPPET), Q) is False
    five = {"id": "q2", "archive_id": 1, "gold_snippet": "một hai ba bốn năm"}
    assert is_relevant(chunk(1, "một hai ba"), five) is True
    assert is_relevant(chunk(1, "một hai"), five) is False


def test_first_relevant_rank_recall_mrr():
    miss, hit = chunk(7, "không liên quan"), chunk(7, SNIPPET)
    assert first_relevant_rank([miss, miss, hit], Q) == 3
    assert first_relevant_rank([miss] * 10 + [hit], Q, k=10) is None
    assert recall_at_k([1, 3, 6, None], k=5) == 0.5
    assert mrr_at_k([1, 4, None, 12], k=10) == pytest.approx((1 + 0.25) / 4)
    with pytest.raises(ValueError, match="no ranks"):
        recall_at_k([], k=5)


def test_percentile_linear():
    assert percentile([10, 20, 30, 40], 50) == 25.0
    assert percentile(list(range(1, 101)), 95) == pytest.approx(95.05)
    assert percentile([7.0], 95) == 7.0


def test_summarize_by_qtype():
    rows = [
        {"first_rank": 1, "latency_ms": 2.0, "qtype": "factoid"},
        {"first_rank": None, "latency_ms": 4.0, "qtype": "factoid"},
        {"first_rank": 2, "latency_ms": 6.0, "qtype": "no_accent"},
        {"first_rank": 8, "latency_ms": 8.0, "qtype": "no_accent"},
    ]
    s = summarize(rows)
    assert s["n"] == 4
    assert s["recall_at_5"] == 0.5
    assert s["by_qtype"]["factoid"] == {"n": 2, "recall_at_5": 0.5, "mrr_at_10": 0.5}
    assert s["by_qtype"]["no_accent"]["mrr_at_10"] == round((0.5 + 0.125) / 2, 4)
    assert s["latency_ms_p50"] == 5.0
