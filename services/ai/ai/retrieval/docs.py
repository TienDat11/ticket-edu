"""Một bài trong kho đã ẩn danh. Kiểu dữ liệu thuần, dùng chung cho tìm kiếm (T8) và bộ eval."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ArchiveDoc:
    archive_id: int
    department_id: int
    course_code: str
    term: str
    title: str
    text: str
