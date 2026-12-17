"""Đọc kho bài đã công bố và chữ ký trạng thái bảng archive_entries (role ai_reader)."""

from typing import Any

import psycopg

from ai.config import Settings
from ai.retrieval.docs import ArchiveDoc


def load_archive(settings: Settings) -> list[ArchiveDoc]:
    with psycopg.connect(settings.reader_database_url) as conn:
        rows = conn.execute(
            "SELECT id, department_id, course_code, term, title, text "
            "FROM archive_entries WHERE unpublished_at IS NULL ORDER BY id"
        ).fetchall()
    return [
        ArchiveDoc(
            archive_id=row[0],
            department_id=row[1],
            course_code=row[2],
            term=row[3],
            title=row[4],
            text=row[5],
        )
        for row in rows
    ]


def archive_signature(settings: Settings) -> tuple[Any, ...]:
    with psycopg.connect(settings.reader_database_url) as conn:
        row = conn.execute(
            "SELECT count(*), max(id), max(published_at), max(unpublished_at) FROM archive_entries"
        ).fetchone()
    return () if row is None else tuple(row)
