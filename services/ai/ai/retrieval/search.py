"""Tìm kho bài (T8): lọc theo khoa TRƯỚC khi xếp hạng BM25/vector/hybrid."""

from collections import defaultdict
from collections.abc import Sequence
from hashlib import sha256
from typing import Any

import bm25s  # type: ignore[import-untyped]
import numpy as np

from ai.retrieval.chunking import chunk_text
from ai.retrieval.docs import ArchiveDoc
from ai.retrieval.embedders import Embedder
from ai.textnorm import nfc, tokens

MODES = ("bm25", "vector", "hybrid")
K_RRF = 60
TOP_N = 50


class ArchiveIndex:
    """Chỉ mục bất biến của kho bài đã ẩn danh: chia đoạn, nhúng vector, ký nội dung."""

    def __init__(
        self,
        docs: Sequence[ArchiveDoc],
        embedder: Embedder,
        *,
        chunk_size: int = 800,
        overlap: int = 120,
    ) -> None:
        self.embedder = embedder
        self.chunks: list[dict[str, Any]] = []
        for doc in docs:
            for idx, text in enumerate(chunk_text(doc.text, chunk_size, overlap)):
                self.chunks.append(
                    {
                        "chunk_id": f"a{doc.archive_id}-{idx:03d}",
                        "archive_id": doc.archive_id,
                        "department_id": doc.department_id,
                        "course_code": doc.course_code,
                        "term": doc.term,
                        "title": doc.title,
                        "text": text,
                    }
                )
        self._row_of = {c["chunk_id"]: i for i, c in enumerate(self.chunks)}
        self.sha256 = self._signature(docs, embedder.name, chunk_size, overlap)
        if self.chunks:
            self._vectors = embedder.embed([c["text"] for c in self.chunks])
        else:
            self._vectors = np.zeros((0, embedder.dim), dtype=np.float32)

    @staticmethod
    def _signature(
        docs: Sequence[ArchiveDoc], embedder_name: str, chunk_size: int, overlap: int
    ) -> str:
        def line(d: ArchiveDoc) -> str:
            digest = sha256(nfc(d.title + "\n" + d.text).encode("utf-8")).hexdigest()
            return f"{d.archive_id}:{d.department_id}:{digest}"

        lines = sorted(line(d) for d in docs)
        payload = "\n".join(lines) + f"|{embedder_name}|{chunk_size}|{overlap}"
        return sha256(payload.encode("utf-8")).hexdigest()

    def search(
        self,
        query: str,
        *,
        department_ids: list[int],
        mode: str = "hybrid",
        k: int = 5,
    ) -> list[dict[str, Any]]:
        if mode not in MODES:
            raise ValueError(f"unknown mode: {mode}")
        allowed = set(department_ids)
        candidates = [c for c in self.chunks if c["department_id"] in allowed]
        if not candidates:
            return []
        if mode == "vector":
            ranking = self._rank_by(self._vector_scores(query, candidates))
        elif mode == "bm25":
            ranking = self._rank_by(self._bm25_scores(query, candidates))
        else:
            ranking = self._hybrid(query, candidates)
        by_id = _candidates_by_id(candidates)
        return [self._hit(by_id[cid], score) for cid, score in ranking[:k]]

    def _bm25_scores(self, query: str, candidates: list[dict[str, Any]]) -> dict[str, float]:
        q_tokens = tokens(query)
        if not q_tokens:
            return {}
        corpus = [tokens(c["text"]) for c in candidates]
        retriever = bm25s.BM25()
        retriever.index(corpus)
        ids, scores = retriever.retrieve([q_tokens], k=min(TOP_N, len(candidates)))
        return {
            candidates[int(doc_id)]["chunk_id"]: float(score)
            for doc_id, score in zip(ids[0], scores[0], strict=True)
        }

    def _vector_scores(self, query: str, candidates: list[dict[str, Any]]) -> dict[str, float]:
        rows = [self._row_of[c["chunk_id"]] for c in candidates]
        q = self.embedder.embed([query])[0]
        scores = self._vectors[rows] @ q
        return {c["chunk_id"]: float(s) for c, s in zip(candidates, scores, strict=True)}

    @staticmethod
    def _rank_by(scores: dict[str, float]) -> list[tuple[str, float]]:
        return sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))

    def _hybrid(self, query: str, candidates: list[dict[str, Any]]) -> list[tuple[str, float]]:
        bm25 = self._bm25_scores(query, candidates)
        vector = self._vector_scores(query, candidates)
        positive = {cid: score for cid, score in bm25.items() if score > 0}
        bm25_rank = [cid for cid, _ in self._rank_by(positive)][:TOP_N]
        vector_rank = [cid for cid, _ in self._rank_by(vector)][:TOP_N]
        rrf: dict[str, float] = defaultdict(float)
        for ranking in (bm25_rank, vector_rank):
            for rank, cid in enumerate(ranking, start=1):
                rrf[cid] += 1.0 / (K_RRF + rank)
        return self._rank_by(dict(rrf))

    @staticmethod
    def _hit(chunk: dict[str, Any], score: float) -> dict[str, Any]:
        return {**chunk, "score": round(float(score), 6)}


def _candidates_by_id(chunks: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {c["chunk_id"]: c for c in chunks}
