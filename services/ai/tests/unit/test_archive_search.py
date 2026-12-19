"""Đỏ tới khi xong T8: tìm trong kho bài cũ phải lọc theo khoa TRƯỚC khi xếp hạng."""

import pytest

from ai.retrieval.docs import ArchiveDoc
from ai.retrieval.embedders import HashEmbedder
from ai.retrieval.search import ArchiveIndex

CNTT, KT = 1, 2

DOCS = [
    ArchiveDoc(
        1,
        CNTT,
        "CNPM",
        "2025-HK1",
        "Hệ thống quản lý thư viện",
        "Nhóm xây dựng hệ thống quản lý thư viện cho phép mượn trả sách bằng mã QR. "
        "Cơ sở dữ liệu PostgreSQL lưu độc giả, đầu sách và phiếu mượn.",
    ),
    ArchiveDoc(
        2,
        CNTT,
        "CNPM",
        "2025-HK1",
        "Ứng dụng quản lý ký túc xá",
        "Ứng dụng quản lý ký túc xá giúp sinh viên đăng ký phòng, báo hỏng thiết bị "
        "và đóng tiền điện nước theo tháng.",
    ),
    ArchiveDoc(
        3,
        CNTT,
        "CSDL",
        "2024-HK2",
        "Thiết kế cơ sở dữ liệu bán hàng",
        "Đề tài chuẩn hoá cơ sở dữ liệu bán hàng tới dạng chuẩn 3NF, có bảng hoá đơn, "
        "chi tiết hoá đơn và khách hàng.",
    ),
    ArchiveDoc(
        4,
        KT,
        "MKT",
        "2025-HK1",
        "Chiến dịch marketing thư viện sách cũ",
        "Kế hoạch marketing cho cửa hàng sách cũ: khảo sát khách hàng, mượn trả sách "
        "theo hình thức thẻ thành viên và quảng bá qua mạng xã hội.",
    ),
    ArchiveDoc(
        5,
        KT,
        "TCDN",
        "2024-HK2",
        "Phân tích tài chính doanh nghiệp",
        "Phân tích báo cáo tài chính ba năm của một doanh nghiệp may mặc, tính các chỉ số "
        "thanh khoản và khả năng sinh lời.",
    ),
]


@pytest.fixture(scope="module")
def index() -> ArchiveIndex:
    return ArchiveIndex(DOCS, HashEmbedder())


def test_filter_excludes_other_departments(index):
    hits = index.search("kế hoạch marketing cửa hàng sách cũ", department_ids=[CNTT], k=5)
    assert hits, "phải trả kết quả trong khoa được phép"
    assert {h["department_id"] for h in hits} == {CNTT}
    assert 4 not in {h["archive_id"] for h in hits}


def test_empty_scope_returns_nothing(index):
    assert index.search("quản lý thư viện", department_ids=[], k=5) == []


@pytest.mark.parametrize("mode", ["bm25", "vector", "hybrid"])
def test_exact_project_ranks_first(index, mode):
    hits = index.search("mượn trả sách bằng mã QR", department_ids=[CNTT, KT], mode=mode, k=3)
    assert hits[0]["archive_id"] == 1


def test_no_accent_query_finds_project(index):
    hits = index.search(
        "quan ly ky tuc xa dang ky phong", department_ids=[CNTT], mode="hybrid", k=3
    )
    assert hits[0]["archive_id"] == 2


def test_k_is_capped_by_candidates(index):
    hits = index.search("doanh nghiệp", department_ids=[KT], k=10)
    assert len(hits) == 2
    assert all(
        set(h) >= {"chunk_id", "archive_id", "title", "course_code", "term", "text", "score"}
        for h in hits
    )


def test_sha_is_stable_and_tracks_content():
    a = ArchiveIndex(DOCS, HashEmbedder()).sha256
    b = ArchiveIndex(list(reversed(DOCS)), HashEmbedder()).sha256
    changed = [*DOCS[:-1], ArchiveDoc(5, KT, "TCDN", "2024-HK2", "Phân tích", "nội dung khác")]
    assert a == b
    assert len(a) == 64
    assert ArchiveIndex(changed, HashEmbedder()).sha256 != a


def test_unknown_mode_raises(index):
    with pytest.raises(ValueError, match="magic"):
        index.search("x", department_ids=[CNTT], mode="magic", k=3)


@pytest.mark.regression
@pytest.mark.parametrize("mode", ["vector", "hybrid"])
def test_filtered_department_uses_global_vector_rows_2026_12_19(index, mode):
    mkt_hits = index.search(
        "chiến dịch marketing thư viện sách cũ", department_ids=[KT], mode=mode, k=2
    )
    social_hits = index.search(
        "khảo sát khách hàng thẻ thành viên mạng xã hội", department_ids=[KT], mode=mode, k=2
    )
    fin_hits = index.search("phân tích tài chính doanh nghiệp", department_ids=[KT], mode=mode, k=2)
    cntt_hits = index.search(
        "chuẩn hoá cơ sở dữ liệu bán hàng 3NF", department_ids=[CNTT], mode=mode, k=3
    )
    assert mkt_hits[0]["archive_id"] == 4
    assert social_hits[0]["archive_id"] == 4
    assert fin_hits[0]["archive_id"] == 5
    assert cntt_hits[0]["archive_id"] == 3
    if mode == "vector":
        unfiltered_kt = [
            (h["chunk_id"], h["score"])
            for h in index.search(
                "phân tích tài chính doanh nghiệp", department_ids=[CNTT, KT], mode="vector", k=5
            )
            if h["department_id"] == KT
        ]
        assert [(h["chunk_id"], h["score"]) for h in fin_hits] == unfiltered_kt
