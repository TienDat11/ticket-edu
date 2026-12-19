"""Đỏ tới khi xong T8. Chỉ kiểm hình dạng kết quả và leak_count, không chốt giá trị metric."""

import pytest

from ai.retrieval.search import ArchiveIndex
from eval.fixtures_io import dataset_sha256, load
from eval.run_eval import MODES, run


def test_run_produces_gateable_result():
    result = run("hash")
    assert result["dataset_sha256"] == dataset_sha256()
    assert result["embedder"] == "hash-384"
    assert (result["n_questions"], result["n_probes"]) == (32, 8)
    assert result["leak_count"] == 0
    assert tuple(result["modes"]) == MODES
    for m in result["modes"].values():
        assert 0.0 <= m["recall_at_5"] <= 1.0
        assert set(m["by_qtype"]) == {"factoid", "no_accent", "paraphrase"}


@pytest.mark.regression
def test_probes_run_across_all_modes_2026_12_19(monkeypatch):
    real_search = ArchiveIndex.search
    _, _, probes = load()
    probe_questions = {p["question"] for p in probes}
    probed_modes: list[str] = []

    def spy_search(self, query, *, department_ids, mode="hybrid", k=5):
        hits = real_search(self, query, department_ids=department_ids, mode=mode, k=k)
        if query in probe_questions:
            probed_modes.append(mode)
            if mode == "vector":
                return [{"department_id": 999, "archive_id": 1, "text": "", "title": ""}]
        return hits

    monkeypatch.setattr(ArchiveIndex, "search", spy_search)
    result = run("hash")
    assert set(probed_modes) == set(MODES)
    assert result["leak_count"] > 0
