"""Gộp provider và luật độ tin cậy thành nháp chấm: mỗi tiêu chí chạy hai lượt để đối chiếu."""

from collections.abc import Iterator

from ai.assess.confidence import needs_review, score_item
from ai.assess.providers import Provider
from ai.assess.schemas import (
    Criterion,
    DraftItem,
    DraftRequest,
    DraftResponse,
    EvidenceItem,
    RawItem,
)


def _scopes(
    req: DraftRequest, criterion: Criterion
) -> Iterator[tuple[str | None, list[EvidenceItem], list[str]]]:
    """Trả (member_ref, minh chứng dùng được, cờ thành viên) cho từng phạm vi của tiêu chí."""
    if criterion.scope == "group":
        yield None, req.evidence, []
        return
    for member in req.members:
        own = [e for e in req.evidence if e.member_ref == member.ref]
        yield member.ref, own, member.flags


def _scored_item(
    first: RawItem,
    second: RawItem,
    criterion: Criterion,
    member_flags: list[str],
    valid_evidence_ids: set[int],
) -> DraftItem:
    confidence, reasons = score_item(
        first,
        max_points=criterion.max_points,
        valid_evidence_ids=valid_evidence_ids,
        second_points=second.suggested_points,
        member_flags=member_flags,
    )
    return DraftItem(
        criterion_key=first.criterion_key,
        member_ref=first.member_ref,
        suggested_points=first.suggested_points,
        rationale=first.rationale,
        citations=first.citations,
        confidence=confidence,
        needs_human_review=needs_review(confidence, reasons),
        reasons=reasons,
    )


def build_draft(req: DraftRequest, provider: Provider) -> DraftResponse:
    valid_evidence_ids = {e.id for e in req.evidence}
    items: list[DraftItem] = []
    for criterion in req.rubric:
        for member_ref, evidence, member_flags in _scopes(req, criterion):
            first = provider.propose(criterion, member_ref, evidence, attempt=0)
            second = provider.propose(criterion, member_ref, evidence, attempt=1)
            items.append(_scored_item(first, second, criterion, member_flags, valid_evidence_ids))
    return DraftResponse(provider=provider.name, model=provider.model, items=items)
