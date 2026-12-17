"""Chia đoạn theo đoạn văn có overlap (chép từ P4 T6)."""


def _split_long(paragraph: str, size: int) -> list[str]:
    parts: list[str] = []
    current = ""
    for sentence in paragraph.replace("\n", " ").split(". "):
        piece = sentence if sentence.endswith(".") else sentence + "."
        if current and len(current) + 1 + len(piece) > size:
            parts.append(current)
            current = piece
        else:
            current = f"{current} {piece}".strip()
    if current:
        parts.append(current)
    return parts


def _tail(text: str, overlap: int) -> str:
    if overlap <= 0 or len(text) <= overlap:
        return ""
    tail = text[-overlap:]
    space = tail.find(" ")
    return tail[space + 1 :] if space != -1 else tail


def chunk_text(text: str, size: int = 800, overlap: int = 120) -> list[str]:
    paragraphs: list[str] = []
    for para in (p.strip() for p in text.split("\n\n")):
        if not para:
            continue
        paragraphs.extend(_split_long(para, size) if len(para) > size else [para])
    chunks: list[str] = []
    current = ""
    for para in paragraphs:
        if current and len(current) + 2 + len(para) > size:
            chunks.append(current)
            prefix = _tail(current, overlap)
            current = f"{prefix} {para}".strip() if prefix else para
        else:
            current = f"{current}\n\n{para}" if current else para
    if current.strip():
        chunks.append(current)
    return [c for c in chunks if c.strip()]
