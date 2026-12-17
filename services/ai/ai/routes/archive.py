"""Route /archive/search: lọc theo khoa, xếp hạng BM25/vector/hybrid, cap k <= 20."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ai.deps import ContainerDep
from ai.security import require_internal_token

router = APIRouter()


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    department_ids: list[int]
    mode: Literal["bm25", "vector", "hybrid"] = "hybrid"
    k: int = Field(default=5, ge=1, le=20)


@router.post("/archive/search")
def archive_search(
    body: SearchRequest,
    container: ContainerDep,
    _token: Annotated[None, Depends(require_internal_token)],
) -> dict[str, Any]:
    index = container.archive_index()
    hits = index.search(
        body.query,
        department_ids=body.department_ids,
        mode=body.mode,
        k=body.k,
    )
    return {
        "index_sha256": index.sha256,
        "hits": [
            {
                "archive_id": h["archive_id"],
                "chunk_id": h["chunk_id"],
                "title": h["title"],
                "course_code": h["course_code"],
                "term": h["term"],
                "score": h["score"],
                "text": h["text"],
            }
            for h in hits
        ],
    }
