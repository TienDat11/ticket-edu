"""Mọi chỗ mở kết nối Postgres của service ai. Chỉ dùng role ai_reader (chỉ đọc)."""

import psycopg

from ai.config import Settings

CONNECT_TIMEOUT_S = 2


def check_reader(settings: Settings) -> None:
    """Ném lỗi nếu không đọc được archive_entries bằng role ai_reader."""
    with psycopg.connect(settings.reader_database_url, connect_timeout=CONNECT_TIMEOUT_S) as conn:
        conn.execute("SELECT 1 FROM archive_entries LIMIT 1")
