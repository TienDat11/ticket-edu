"""Đỏ tới khi xong T8. Chỉ kiểm hình dạng kết quả và leak_count, không chốt giá trị metric."""

from eval.fixtures_io import dataset_sha256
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
