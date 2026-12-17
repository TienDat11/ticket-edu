"""Provider đề xuất nháp chấm: stub tất định cho CI, Ollama cho máy có model."""

import json
from collections.abc import Callable
from typing import Any, Protocol

import httpx

from ai.assess.schemas import Criterion, EvidenceItem, RawItem
from ai.config import Settings
from ai.textnorm import folded_tokens

_TOP_CITATIONS = 3
_NO_MATCH_RATIONALE = "Không tìm thấy minh chứng khớp tiêu chí."


class Provider(Protocol):
    name: str
    model: str

    def propose(
        self,
        criterion: Criterion,
        member_ref: str | None,
        evidence: list[EvidenceItem],
        *,
        attempt: int,
    ) -> RawItem: ...


class StubProvider:
    """Xếp minh chứng theo số token bỏ dấu trùng với tiêu chí; tất định, không cần mạng."""

    name = "stub"
    model = "stub-overlap-v1"

    def propose(
        self,
        criterion: Criterion,
        member_ref: str | None,
        evidence: list[EvidenceItem],
        *,
        attempt: int,  # noqa: ARG002 - theo chữ ký Protocol, stub không phân biệt lần thử
    ) -> RawItem:
        criterion_tokens = set(folded_tokens(f"{criterion.title} {criterion.description}"))
        scored = [
            (
                e,
                len(criterion_tokens & set(folded_tokens(f"{e.task_title or ''} {e.text}"))),
            )
            for e in evidence
        ]
        positive = [(e, n) for e, n in scored if n > 0]
        positive.sort(key=lambda pair: (-pair[1], pair[0].id))
        cited = [e for e, _ in positive[:_TOP_CITATIONS]]
        if not cited:
            return RawItem(
                criterion_key=criterion.key,
                member_ref=member_ref,
                suggested_points=None,
                rationale=_NO_MATCH_RATIONALE,
                citations=[],
            )
        raw_points = criterion.max_points * (0.5 + 0.5 * len(cited) / _TOP_CITATIONS)
        points = round(raw_points * 2) / 2
        ids = ", ".join(str(e.id) for e in cited)
        rationale = (
            f"Khớp {len(cited)} minh chứng ({ids}) với tiêu chí; "
            f"đề xuất {points}/{criterion.max_points} điểm."
        )
        return RawItem(
            criterion_key=criterion.key,
            member_ref=member_ref,
            suggested_points=points,
            rationale=rationale,
            citations=[e.id for e in cited],
        )


_SYSTEM_PROMPT = (
    "Bạn là trợ lý chấm nháp. Chỉ dùng minh chứng được cung cấp. "
    "Trả lời JSON đúng schema: suggested_points (số hoặc null), "
    "rationale, citations (danh sách id minh chứng)."
)

_OUTPUT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "suggested_points": {"type": ["number", "null"]},
        "rationale": {"type": "string"},
        "citations": {"type": "array", "items": {"type": "integer"}},
    },
    "required": ["suggested_points", "rationale", "citations"],
    "additionalProperties": False,
}


def _prompt(criterion: Criterion, member_ref: str | None, evidence: list[EvidenceItem]) -> str:
    lines = [
        f"Tiêu chí '{criterion.key}': {criterion.title}. {criterion.description}",
        f"Thang điểm tối đa: {criterion.max_points}. Phạm vi: {criterion.scope}.",
    ]
    if member_ref is not None:
        lines.append(f"Chấm cho sinh viên {member_ref}.")
    lines.append("Danh sách minh chứng:")
    for item in evidence:
        title = item.task_title or "(không có tiêu đề)"
        lines.append(f"- id={item.id} [{item.kind}] {item.member_ref} — {title}: {item.text}")
    return "\n".join(lines)


class OllamaProvider:
    """Gọi Ollama /api/chat với format JSON schema; temperature 0 để càng tất định càng tốt."""

    name = "ollama"

    def __init__(self, base_url: str, model: str, timeout_s: float = 60.0) -> None:
        self.model = model
        self._base_url = base_url.rstrip("/")
        self._timeout_s = timeout_s

    def propose(
        self,
        criterion: Criterion,
        member_ref: str | None,
        evidence: list[EvidenceItem],
        *,
        attempt: int,
    ) -> RawItem:
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": _prompt(criterion, member_ref, evidence)},
            ],
            "stream": False,
            "format": _OUTPUT_SCHEMA,
            "options": {"temperature": 0, "seed": attempt},
        }
        resp = httpx.post(f"{self._base_url}/api/chat", json=payload, timeout=self._timeout_s)
        resp.raise_for_status()
        content: str = resp.json()["message"]["content"]
        data: dict[str, Any] = json.loads(content)
        return RawItem(
            criterion_key=criterion.key,
            member_ref=member_ref,
            suggested_points=data.get("suggested_points"),
            rationale=str(data.get("rationale", "")),
            citations=list(data.get("citations", [])),
        )


def _stub_factory(_settings: Settings) -> Provider:
    return StubProvider()


def _ollama_factory(settings: Settings) -> Provider:
    if settings.ollama_base_url is None or settings.ollama_model is None:
        msg = "LLM_PROVIDER=ollama cần OLLAMA_BASE_URL và OLLAMA_MODEL"
        raise ValueError(msg)
    return OllamaProvider(
        settings.ollama_base_url, settings.ollama_model, timeout_s=settings.llm_timeout_s
    )


PROVIDERS: dict[str, Callable[[Settings], Provider]] = {
    "stub": _stub_factory,
    "ollama": _ollama_factory,
}
