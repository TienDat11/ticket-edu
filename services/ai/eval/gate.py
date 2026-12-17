"""Cổng chặn hồi quy (port từ P4 RAGScore T3) + luật cứng: leak_count phải bằng 0."""

import argparse
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

type Report = dict[str, Any]

GATED_METRICS = ("recall_at_5", "mrr_at_10")
MAX_LATENCY_RATIO = 1.5  # p95 chậm hơn 1,5 lần ...
MIN_LATENCY_DELTA_MS = 5.0  # ... và chậm thêm quá 5 ms mới tính là hồi quy (tránh nhiễu khi số nhỏ)
EXIT_PASS, EXIT_FAIL, EXIT_BAD_INPUT = 0, 1, 2


@dataclass
class GateResult:
    passed: bool
    failures: list[str] = field(default_factory=list)


def _identity_failure(baseline: Report, current: Report) -> str | None:
    """Lỗi chặn ngay, không so số: có rò rỉ, đổi bộ dữ liệu hoặc đổi embedder."""
    if current.get("leak_count", 0) != 0:
        return f"leak_count {current['leak_count']} > 0"
    if baseline["dataset_sha256"] != current["dataset_sha256"]:
        return "dataset_sha256 changed"
    if baseline["embedder"] != current["embedder"]:
        return "embedder changed"
    return None


def _mode_failures(
    mode: str,
    base: dict[str, float],
    cur: dict[str, float],
    *,
    max_drop: float,
    check_latency: bool,
) -> list[str]:
    failures: list[str] = []
    for metric in GATED_METRICS:
        drop = round(base[metric] - cur[metric], 6)
        if drop > max_drop:
            failures.append(
                f"{mode}.{metric}: {base[metric]:.4f} -> {cur[metric]:.4f}"
                f" (drop {drop:.4f} > {max_drop})"
            )
    b95, c95 = base["latency_ms_p95"], cur["latency_ms_p95"]
    slower = c95 > b95 * MAX_LATENCY_RATIO and c95 - b95 > MIN_LATENCY_DELTA_MS
    if check_latency and slower:
        failures.append(f"{mode}.latency_ms_p95: {b95:.1f} -> {c95:.1f}")
    return failures


def compare(
    baseline: Report, current: Report, *, max_drop: float = 0.02, check_latency: bool = True
) -> GateResult:
    blocked = _identity_failure(baseline, current)
    if blocked is not None:
        return GateResult(passed=False, failures=[blocked])
    failures: list[str] = []
    for mode in sorted(baseline["modes"]):
        if mode not in current["modes"]:
            failures.append(f"{mode}: missing")
            continue
        failures += _mode_failures(
            mode,
            baseline["modes"][mode],
            current["modes"][mode],
            max_drop=max_drop,
            check_latency=check_latency,
        )
    return GateResult(passed=not failures, failures=failures)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="eval.gate")
    parser.add_argument("--baseline", required=True, type=Path)
    parser.add_argument("--current", required=True, type=Path)
    parser.add_argument("--max-drop", type=float, default=0.02)
    parser.add_argument("--no-latency", action="store_true")
    args = parser.parse_args(argv)
    try:
        baseline = json.loads(args.baseline.read_text(encoding="utf-8"))
        current = json.loads(args.current.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ERROR {exc}")
        return EXIT_BAD_INPUT
    result = compare(baseline, current, max_drop=args.max_drop, check_latency=not args.no_latency)
    if result.passed:
        print("PASS")
        return EXIT_PASS
    for line in result.failures:
        print(f"FAIL {line}")
    return EXIT_FAIL


if __name__ == "__main__":
    sys.exit(main())
