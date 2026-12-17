"""Đỏ tới khi xong T9. Độ tin cậy tính bằng luật kiểm được, không lấy từ model."""

import pytest

from ai.assess.confidence import REVIEW_THRESHOLD, needs_review, score_item
from ai.assess.schemas import RawItem

VALID = {1, 2, 3}


def item(points=8.0, citations=(1, 2), member="SV1"):
    return RawItem(
        criterion_key="phan_tich",
        member_ref=member,
        suggested_points=points,
        rationale="...",
        citations=list(citations),
    )


def score(it, second=8.0, flags=()):
    return score_item(
        it, max_points=10, valid_evidence_ids=VALID, second_points=second, member_flags=list(flags)
    )


def test_threshold_value():
    assert REVIEW_THRESHOLD == 0.7


def test_clean_item_is_fully_confident():
    assert score(item()) == (1.0, [])


@pytest.mark.parametrize(
    ("it", "reason"),
    [
        (item(citations=()), "no_citation"),
        (item(citations=(1, 42)), "invalid_citation"),
        (item(points=None), "invalid_points"),
        (item(points=11.0), "invalid_points"),
        (item(points=-1.0), "invalid_points"),
    ],
)
def test_hard_failures_zero_confidence(it, reason):
    conf, reasons = score(it)
    assert conf == 0.0
    assert reasons == [reason]
    assert needs_review(conf, reasons) is True


def test_second_run_disagreement():
    assert score(item(), second=5.0) == (0.6, ["unstable"])
    assert score(item(), second=7.0) == (0.9, ["minor_variance"])
    assert score(item(), second=None) == (0.6, ["unstable"])


def test_single_citation_costs_confidence():
    assert score(item(citations=(3,))) == (0.8, ["single_citation"])


def test_dispute_flag_forces_review_even_when_confident():
    conf, reasons = score(item(), flags=["has_disputes", "last_minute"])
    assert (conf, reasons) == (0.7, ["flag:has_disputes"])
    assert needs_review(conf, reasons) is True


def test_group_items_ignore_member_flags():
    assert score(item(member=None), flags=["has_disputes"]) == (1.0, [])


def test_penalties_stack_and_clamp_at_zero():
    conf, reasons = score(item(citations=(1,)), second=2.0, flags=["no_verified_work"])
    assert (conf, reasons) == (0.1, ["unstable", "single_citation", "flag:no_verified_work"])
    conf, reasons = score(
        item(citations=(1,)), second=2.0, flags=["no_verified_work", "has_disputes"]
    )
    assert conf == 0.0
    assert reasons == [
        "unstable",
        "single_citation",
        "flag:has_disputes",
        "flag:no_verified_work",
    ]


def test_needs_review_below_threshold():
    assert needs_review(0.69, []) is True
    assert needs_review(0.7, ["minor_variance"]) is False
