"""Đỏ tới khi xong T9. Provider stub tất định để CI và máy không có Ollama vẫn chạy được."""

from ai.assess.draft import build_draft
from ai.assess.providers import StubProvider
from ai.assess.schemas import Criterion, DraftRequest, EvidenceItem, MemberIn

RUBRIC = [
    Criterion(
        key="phan_tich",
        title="Phân tích yêu cầu",
        description="Xác định tác nhân, use case và yêu cầu phi chức năng",
        max_points=4,
        scope="group",
    ),
    Criterion(
        key="dong_gop",
        title="Đóng góp cá nhân",
        description="Phần việc cá nhân có minh chứng code, tài liệu hoặc biên bản họp",
        max_points=6,
        scope="individual",
    ),
]
MEMBERS = [MemberIn(ref="SV1", verified_share=0.6), MemberIn(ref="SV2", verified_share=0.4)]
EVIDENCE = [
    EvidenceItem(
        id=11,
        member_ref="SV1",
        task_title="Đặc tả use case",
        kind="FILE",
        text="Tài liệu đặc tả use case mượn sách, xác định tác nhân thủ thư và độc giả.",
    ),
    EvidenceItem(
        id=12,
        member_ref="SV2",
        task_title="Code API",
        kind="FILE",
        text="Code API mượn trả sách, có minh chứng test và tài liệu hướng dẫn.",
    ),
    EvidenceItem(
        id=13,
        member_ref="SV2",
        task_title=None,
        kind="MEETING",
        text="Biên bản họp tuần 3: chia phần việc, SV2 nhận code API.",
    ),
]


def request(evidence=EVIDENCE):
    return DraftRequest(group_ref="G1", rubric=RUBRIC, members=MEMBERS, evidence=evidence)


def test_one_item_per_group_criterion_and_per_member_individual_criterion():
    draft = build_draft(request(), StubProvider())
    keys = [(i.criterion_key, i.member_ref) for i in draft.items]
    assert keys == [("phan_tich", None), ("dong_gop", "SV1"), ("dong_gop", "SV2")]
    assert (draft.provider, draft.model) == ("stub", "stub-overlap-v1")


def test_citations_are_real_and_individual_items_cite_own_evidence():
    draft = build_draft(request(), StubProvider())
    ids = {e.id for e in EVIDENCE}
    for it in draft.items:
        assert set(it.citations) <= ids
        assert 0.0 <= it.confidence <= 1.0
    sv2 = next(i for i in draft.items if i.member_ref == "SV2")
    assert set(sv2.citations) <= {12, 13}


def test_stub_is_deterministic():
    assert build_draft(request(), StubProvider()) == build_draft(request(), StubProvider())


def test_no_evidence_means_every_item_goes_to_a_human():
    draft = build_draft(request(evidence=[]), StubProvider())
    assert all(i.needs_human_review and i.reasons == ["no_citation"] for i in draft.items)
    assert all(i.suggested_points is None for i in draft.items)
