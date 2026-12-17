"""Chuẩn hoá văn bản tiếng Việt, chép nguyên từ P4 RAGScore. Không đổi hành vi."""

import re
import unicodedata

_TOKEN = re.compile(r"\w+")


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def tokens(text: str) -> list[str]:
    """Token có dấu, chữ thường, NFC. Dùng cho BM25, metric overlap và validator."""
    return _TOKEN.findall(nfc(text).lower())


def fold_accents(text: str) -> str:
    """Bỏ dấu tiếng Việt: 'Huế Đà' -> 'Hue Da'."""
    replaced = text.replace("đ", "d").replace("Đ", "D")
    decomposed = unicodedata.normalize("NFD", replaced)
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def folded_tokens(text: str) -> list[str]:
    return tokens(fold_accents(nfc(text)))
