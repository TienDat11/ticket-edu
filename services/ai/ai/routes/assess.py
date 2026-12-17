"""T9: nháp chấm qua POST /assess/draft; chỉ api gọi được, provider chết trả 503."""

import httpx
from fastapi import APIRouter, Depends

from ai.assess.draft import build_draft
from ai.assess.schemas import DraftRequest, DraftResponse
from ai.deps import ContainerDep
from ai.errors import AppError, ErrorCode
from ai.http_errors import MESSAGES
from ai.security import require_internal_token

router = APIRouter()


@router.post("/assess/draft", dependencies=[Depends(require_internal_token)])
def assess_draft(body: DraftRequest, container: ContainerDep) -> DraftResponse:
    try:
        return build_draft(body, container.provider)
    except httpx.HTTPError as exc:
        code = ErrorCode.SERVICE_UNAVAILABLE
        raise AppError(code, MESSAGES[code], {"service": "llm"}) from exc
