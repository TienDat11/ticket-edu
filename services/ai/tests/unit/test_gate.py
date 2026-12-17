import json
import subprocess
import sys

from eval.gate import compare

MODES = ("bm25", "vector", "hybrid")


def run(  # noqa: PLR0913 - mỗi tham số là một trường của report mẫu
    recall, mrr, p95, *, dataset="abc", embedder="hash-384", modes=MODES, leak=0
):
    metrics = {"recall_at_5": recall, "mrr_at_10": mrr, "latency_ms_p95": p95}
    return {
        "dataset_sha256": dataset,
        "embedder": embedder,
        "leak_count": leak,
        "modes": {m: dict(metrics) for m in modes},
    }


def test_identical_and_threshold_pass():
    assert compare(run(0.8, 0.6, 10.0), run(0.8, 0.6, 10.0)).passed
    assert compare(run(0.80, 0.60, 10.0), run(0.78, 0.58, 10.0), max_drop=0.02).passed


def test_drop_over_threshold_fails_per_mode():
    result = compare(run(0.80, 0.60, 10.0), run(0.70, 0.60, 10.0))
    assert sorted(f.split(":")[0] for f in result.failures) == [
        "bm25.recall_at_5",
        "hybrid.recall_at_5",
        "vector.recall_at_5",
    ]


def test_any_leak_fails_first():
    result = compare(run(0.8, 0.6, 10.0), run(0.9, 0.9, 10.0, leak=1))
    assert result.failures == ["leak_count 1 > 0"]


def test_dataset_or_embedder_change_fails():
    assert compare(run(0.8, 0.6, 10), run(0.8, 0.6, 10, dataset="x")).failures == [
        "dataset_sha256 changed"
    ]
    assert compare(run(0.8, 0.6, 10), run(0.8, 0.6, 10, embedder="y")).failures == [
        "embedder changed"
    ]


def test_latency_rule_and_switch():
    assert compare(run(0.8, 0.6, 2.0), run(0.8, 0.6, 6.0)).passed
    assert not compare(run(0.8, 0.6, 20.0), run(0.8, 0.6, 40.0)).passed
    assert compare(run(0.8, 0.6, 20.0), run(0.8, 0.6, 40.0), check_latency=False).passed


def test_cli_exit_codes(tmp_path):
    base, good, bad = tmp_path / "b.json", tmp_path / "g.json", tmp_path / "x.json"
    base.write_text(json.dumps(run(0.8, 0.6, 10)))
    good.write_text(json.dumps(run(0.8, 0.6, 10)))
    bad.write_text(json.dumps(run(0.1, 0.1, 10)))

    def code(*args):
        cmd = [sys.executable, "-m", "eval.gate", *args]
        return subprocess.run(cmd, check=False).returncode  # noqa: S603 - lệnh cố định, chỉ chạy CLI của repo

    assert code("--baseline", str(base), "--current", str(good)) == 0
    assert code("--baseline", str(base), "--current", str(bad)) == 1
    assert code("--baseline", str(base), "--current", str(tmp_path / "missing.json")) == 2
