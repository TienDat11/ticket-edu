"""T8: route /archive/search — token nội bộ, cap k, chỉ trả khoa được yêu cầu."""

from ai.retrieval.docs import ArchiveDoc
from ai.retrieval.embedders import HashEmbedder
from ai.retrieval.search import ArchiveIndex

DOCS = [
    ArchiveDoc(
        1,
        1,
        "CNPM",
        "2025-HK1",
        "Hệ thống quản lý thư viện",
        "Hệ thống mượn trả sách bằng mã QR cho thư viện khoa.",
    ),
    ArchiveDoc(
        2,
        2,
        "MKT",
        "2025-HK1",
        "Chiến dịch marketing thư viện sách cũ",
        "Kế hoạch marketing cho cửa hàng sách cũ cũ.",
    ),
]
HEADERS = {"X-Internal-Token": "test-internal-token"}
QUERY = {"query": "mượn trả sách bằng mã QR", "department_ids": [1, 2], "k": 5}


def _factory() -> ArchiveIndex:
    return ArchiveIndex(DOCS, HashEmbedder())


def test_requires_internal_token(make_client):
    with make_client(archive_index=_factory) as client:
        r = client.post("/archive/search", json=QUERY)
    assert r.status_code == 401
    assert r.json()["code"] == "unauthenticated"


def test_k_over_20_is_400(make_client):
    with make_client(archive_index=_factory) as client:
        r = client.post("/archive/search", json={**QUERY, "k": 21}, headers=HEADERS)
    assert r.status_code == 400
    assert r.json()["code"] == "validation_error"


def test_only_requested_department_returned(make_client):
    with make_client(archive_index=_factory) as client:
        r = client.post("/archive/search", json={**QUERY, "department_ids": [2]}, headers=HEADERS)
    assert r.status_code == 200
    body = r.json()
    assert body["index_sha256"]
    assert body["hits"], "khoa được phép phải có kết quả"
    assert {h["archive_id"] for h in body["hits"]} == {2}
    assert set(body["hits"][0]) == {
        "archive_id",
        "chunk_id",
        "title",
        "course_code",
        "term",
        "score",
        "text",
    }
