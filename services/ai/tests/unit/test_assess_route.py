"""T9: route /assess/draft — token nội bộ, nháp stub, provider chết trả 503."""

import httpx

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
]
EVIDENCE = [
    EvidenceItem(
        id=1,
        member_ref="SV1",
        task_title="Đặc tả use case",
        kind="FILE",
        text="Tài liệu đặc tả use case mượn sách, xác định tác nhân thủ thư và độc giả.",
    ),
]
REQUEST = DraftRequest(
    group_ref="G1",
    rubric=RUBRIC,
    members=[MemberIn(ref="SV1", verified_share=1.0)],
    evidence=EVIDENCE,
)
HEADERS = {"X-Internal-Token": "test-internal-token"}


def test_requires_internal_token(make_client):
    with make_client(provider=StubProvider()) as client:
        r = client.post("/assess/draft", json=REQUEST.model_dump(mode="json"))
    assert r.status_code == 401
    assert r.json()["code"] == "unauthenticated"


def test_stub_draft_roundtrip(make_client):
    with make_client(provider=StubProvider()) as client:
        r = client.post("/assess/draft", json=REQUEST.model_dump(mode="json"), headers=HEADERS)
    assert r.status_code == 200
    body = r.json()
    assert body["provider"] == "stub"
    assert body["model"] == "stub-overlap-v1"
    assert len(body["items"]) == 1
    assert body["items"][0]["criterion_key"] == "phan_tich"
    assert body["items"][0]["member_ref"] is None


class DownProvider:
    name = "ollama"
    model = "down"

    def propose(self, criterion, member_ref, evidence, *, attempt):  # noqa: ARG002
        msg = "llm down"
        raise httpx.ConnectError(msg)


def test_provider_down_is_503(make_client):
    with make_client(provider=DownProvider()) as client:
        r = client.post("/assess/draft", json=REQUEST.model_dump(mode="json"), headers=HEADERS)
    assert r.status_code == 503
    body = r.json()
    assert body["code"] == "service_unavailable"
    assert body["details"] == {"service": "llm"}
