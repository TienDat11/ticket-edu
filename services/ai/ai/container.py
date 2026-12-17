"""Composition root: gom phụ thuộc chạy thật vào một chỗ. Test thay bằng bản giả."""

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from functools import partial
from typing import Any

from ai.assess.providers import PROVIDERS, Provider
from ai.config import Settings
from ai.infra.archive_store import archive_signature, load_archive
from ai.infra.db import check_reader
from ai.retrieval.embedders import get_embedder
from ai.retrieval.search import ArchiveIndex


@dataclass(frozen=True, slots=True)
class Container:
    settings: Settings
    check_health: Callable[[], None]
    archive_index: Callable[[], ArchiveIndex]
    provider: Provider


@contextmanager
def build_container(settings: Settings | None = None) -> Iterator[Container]:
    s = settings or Settings()
    embedder = get_embedder(s.embedder, s.model_cache_dir)
    cached_sig: tuple[Any, ...] | None = None
    cached_idx: ArchiveIndex | None = None

    def get_archive_index() -> ArchiveIndex:
        nonlocal cached_sig, cached_idx
        sig = archive_signature(s)
        if cached_idx is None or sig != cached_sig:
            cached_idx = ArchiveIndex(load_archive(s), embedder)
            cached_sig = sig
        return cached_idx

    yield Container(
        settings=s,
        check_health=partial(check_reader, s),
        archive_index=get_archive_index,
        provider=PROVIDERS[s.llm_provider](s),
    )
