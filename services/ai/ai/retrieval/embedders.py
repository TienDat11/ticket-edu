"""Embedder dùng chung. `hash` tất định, không tải model, chạy được trong CI (chép từ P4 T7)."""

from hashlib import blake2b
from itertools import pairwise
from typing import Protocol

import numpy as np

from ai.textnorm import folded_tokens


class Embedder(Protocol):
    name: str
    dim: int

    def embed(self, texts: list[str]) -> np.ndarray: ...


class HashEmbedder:
    """Signed hashing trên token bỏ dấu + bigram, chuẩn hoá L2 (vector 0 giữ nguyên 0)."""

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim
        self.name = f"hash-{dim}"

    def _features(self, text: str) -> list[str]:
        toks = folded_tokens(text)
        return toks + [f"{a}_{b}" for a, b in pairwise(toks)]

    def embed(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), self.dim), dtype=np.float32)
        for row, text in enumerate(texts):
            for feat in self._features(text):
                digest = blake2b(feat.encode("utf-8"), digest_size=8).digest()
                value = int.from_bytes(digest, "little")
                sign = 1.0 if value >> 63 else -1.0
                out[row, value % self.dim] += sign
        norms = np.linalg.norm(out, axis=1, keepdims=True)
        np.divide(out, norms, out=out, where=norms > 0)
        return out


class FastEmbedder:
    """Model đa ngôn ngữ miễn phí; chỉ dùng khi đo cho README (EMBEDDER=fastembed)."""

    MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

    def __init__(self, cache_dir: str) -> None:
        from fastembed import TextEmbedding  # noqa: PLC0415 - import lười: fastembed là extra, CI không cài

        self._model = TextEmbedding(self.MODEL, cache_dir=cache_dir)
        self.name = "fastembed-minilm-384"
        self.dim = 384

    def embed(self, texts: list[str]) -> np.ndarray:
        vecs = np.asarray(list(self._model.embed(texts)), dtype=np.float32)
        norms = np.linalg.norm(vecs, axis=1, keepdims=True)
        np.divide(vecs, norms, out=vecs, where=norms > 0)
        return vecs


def get_embedder(name: str, cache_dir: str = "/data/models") -> Embedder:
    if name == "hash":
        return HashEmbedder()
    if name == "fastembed":
        return FastEmbedder(cache_dir)
    raise ValueError(f"unknown embedder: {name}")
