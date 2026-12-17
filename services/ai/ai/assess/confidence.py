"""Độ tin cậy của nháp chấm: luật kiểm tất định, không lấy từ model."""

from ai.assess.schemas import RawItem

REVIEW_THRESHOLD = 0.7

_UNSTABLE_GAP_RATIO = 0.2
_UNSTABLE_PENALTY = 0.4
_VARIANCE_PENALTY = 0.1
_SINGLE_CITATION_PENALTY = 0.2
_MEMBER_FLAG_PENALTY = 0.3
_MEMBER_PENALTY_FLAGS = ("has_disputes", "no_verified_work")


def _hard_failure(item: RawItem, max_points: float, valid_evidence_ids: set[int]) -> str | None:
    if not item.citations:
        return "no_citation"
    if any(cid not in valid_evidence_ids for cid in item.citations):
        return "invalid_citation"
    points = item.suggested_points
    if points is None or points < 0 or points > max_points:
        return "invalid_points"
    return None


def _agreement_penalty(
    item: RawItem, second_points: float | None, max_points: float
) -> tuple[float, str] | None:
    points = item.suggested_points
    if second_points is None or points is None:
        return _UNSTABLE_PENALTY, "unstable"
    if abs(points - second_points) > _UNSTABLE_GAP_RATIO * max_points:
        return _UNSTABLE_PENALTY, "unstable"
    if second_points != points:
        return _VARIANCE_PENALTY, "minor_variance"
    return None


def _member_penalty_reasons(item: RawItem, member_flags: list[str]) -> list[str]:
    if item.member_ref is None:
        return []
    return [f"flag:{flag}" for flag in _MEMBER_PENALTY_FLAGS if flag in member_flags]


def score_item(
    item: RawItem,
    *,
    max_points: float,
    valid_evidence_ids: set[int],
    second_points: float | None,
    member_flags: list[str],
) -> tuple[float, list[str]]:
    failure = _hard_failure(item, max_points, valid_evidence_ids)
    if failure is not None:
        return 0.0, [failure]
    confidence = 1.0
    reasons: list[str] = []
    agreement = _agreement_penalty(item, second_points, max_points)
    if agreement is not None:
        confidence -= agreement[0]
        reasons.append(agreement[1])
    if len(set(item.citations)) == 1:
        confidence -= _SINGLE_CITATION_PENALTY
        reasons.append("single_citation")
    flags = _member_penalty_reasons(item, member_flags)
    confidence -= _MEMBER_FLAG_PENALTY * len(flags)
    reasons.extend(flags)
    return round(max(0.0, min(1.0, confidence)), 2), reasons


def needs_review(confidence: float, reasons: list[str]) -> bool:
    return confidence < REVIEW_THRESHOLD or any(r.startswith("flag:") for r in reasons)
