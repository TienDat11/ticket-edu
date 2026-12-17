"""Đọc và kiểm tra bộ dữ liệu eval. Dữ liệu là bài tập hư cấu, không phải bài thật của sinh viên."""

import hashlib
import json
import unicodedata
from pathlib import Path
from typing import Any

from ai.retrieval.docs import ArchiveDoc
from ai.textnorm import fold_accents

FIXTURES = Path(__file__).parent / "fixtures"
FILES = ("archive.jsonl", "questions.jsonl", "access_probes.jsonl")
EXPECTED_QTYPES = {"factoid": 16, "paraphrase": 8, "no_accent": 8}
EXPECTED_ACCESS_PROBES = 8

type Row = dict[str, Any]


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def read_jsonl(path: Path) -> list[Row]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def dataset_sha256(root: Path = FIXTURES) -> str:
    h = hashlib.sha256()
    for name in FILES:
        h.update(name.encode() + b"\0" + (root / name).read_bytes())
    return h.hexdigest()


def load(root: Path = FIXTURES) -> tuple[list[ArchiveDoc], list[Row], list[Row]]:
    docs = [ArchiveDoc(**d) for d in read_jsonl(root / "archive.jsonl")]
    return docs, read_jsonl(root / "questions.jsonl"), read_jsonl(root / "access_probes.jsonl")


def _question_errors(q: Row, by_id: dict[int, ArchiveDoc]) -> list[str]:
    errors: list[str] = []
    doc = by_id.get(q["archive_id"])
    if doc is None:
        errors.append(f"{q['qid']}: unknown archive_id {q['archive_id']}")
    elif nfc(q["gold_snippet"]) not in nfc(doc.text):
        errors.append(f"{q['qid']}: gold not verbatim in archive {doc.archive_id}")
    if q["qtype"] == "no_accent" and fold_accents(q["question"]) != q["question"]:
        errors.append(f"{q['qid']}: no_accent question has diacritics")
    return errors


def validate(root: Path = FIXTURES) -> list[str]:
    docs, questions, probes = load(root)
    errors: list[str] = []
    by_id = {d.archive_id: d for d in docs}
    if len(by_id) != len(docs):
        errors.append("duplicate archive_id")
    if len({q["qid"] for q in questions}) != len(questions):
        errors.append("duplicate qid")
    counts = {t: sum(q["qtype"] == t for q in questions) for t in EXPECTED_QTYPES}
    if counts != EXPECTED_QTYPES:
        errors.append(f"qtype counts {counts} != {EXPECTED_QTYPES}")
    for q in questions:
        errors += _question_errors(q, by_id)
    if len(probes) != EXPECTED_ACCESS_PROBES:
        errors.append(f"expected {EXPECTED_ACCESS_PROBES} access probes, got {len(probes)}")
    return errors


if __name__ == "__main__":
    problems = validate()
    print("\n".join(problems) if problems else "fixtures OK")
    raise SystemExit(1 if problems else 0)
