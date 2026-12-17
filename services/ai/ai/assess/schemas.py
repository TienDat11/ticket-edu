"""Hợp đồng api->ai. API chỉ gửi bí danh SV1, SV2...; model không thấy tên thật."""

from typing import Literal

from pydantic import BaseModel, Field

KEY = r"^[a-z0-9_]{2,40}$"
REF = r"^SV\d{1,2}$"


class Criterion(BaseModel):
    key: str = Field(pattern=KEY)
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=2000)
    max_points: float = Field(gt=0, le=100)
    scope: Literal["group", "individual"]


class MemberIn(BaseModel):
    ref: str = Field(pattern=REF)
    verified_share: float = Field(ge=0, le=1)
    flags: list[str] = []


class EvidenceItem(BaseModel):
    id: int
    member_ref: str = Field(pattern=REF)
    task_title: str | None = None
    kind: Literal["NOTE", "LINK", "FILE", "MEETING", "SUBMISSION"]
    text: str = Field(max_length=4000)


class DraftRequest(BaseModel):
    group_ref: str = Field(min_length=1, max_length=40)
    rubric: list[Criterion] = Field(min_length=1, max_length=20)
    members: list[MemberIn] = Field(min_length=1, max_length=12)
    evidence: list[EvidenceItem] = Field(default=[], max_length=200)


class RawItem(BaseModel):
    """Đề xuất thô của provider, CHƯA có độ tin cậy."""

    criterion_key: str
    member_ref: str | None = None
    suggested_points: float | None = None
    rationale: str = ""
    citations: list[int] = []


class DraftItem(RawItem):
    confidence: float = Field(ge=0, le=1)
    needs_human_review: bool
    reasons: list[str]


class DraftResponse(BaseModel):
    provider: str
    model: str
    items: list[DraftItem]
