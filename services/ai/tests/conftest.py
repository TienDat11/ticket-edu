from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic_settings import BaseSettings, SettingsConfigDict

from ai.assess.providers import Provider, StubProvider
from ai.config import Settings
from ai.container import Container
from ai.main import create_app
from ai.retrieval.embedders import HashEmbedder
from ai.retrieval.search import ArchiveIndex

TEST_TOKEN = "test-internal-token"


class TestEnv(BaseSettings):
    """Địa chỉ cho test tích hợp (stack đang chạy). Đọc từ .env; không có mặc định."""

    __test__ = False
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    api_base: str
    ai_base: str


def pytest_collection_modifyitems(config: Any, items: list[Any]) -> None:
    for item in items:
        if "/integration/" in str(item.fspath).replace("\\", "/"):
            item.add_marker(pytest.mark.integration)


@pytest.fixture(scope="session")
def test_env() -> TestEnv:
    return TestEnv()


@pytest.fixture
def ai_http(test_env: TestEnv) -> Iterator[Any]:
    import httpx

    with httpx.Client(base_url=test_env.ai_base, timeout=30) as client:
        yield client


def ok() -> None:
    return None


def _empty_index() -> ArchiveIndex:
    return ArchiveIndex([], HashEmbedder())


@pytest.fixture
def settings() -> Settings:
    """Settings cho test unit: không đọc .env, không cần DB."""
    return Settings(  # type: ignore[call-arg]
        _env_file=None,
        reader_database_url="postgresql://ai_reader:x@db.invalid:5432/app",
        ai_internal_token=TEST_TOKEN,
    )


@pytest.fixture
def make_client(settings: Settings) -> Callable[..., TestClient]:
    """Dựng app với Container giả."""

    def _make(
        check_health: Callable[[], None] = ok,
        archive_index: Callable[[], ArchiveIndex] = _empty_index,
        provider: Provider | None = None,
    ) -> TestClient:
        @contextmanager
        def factory() -> Iterator[Container]:
            yield Container(
                settings=settings,
                check_health=check_health,
                archive_index=archive_index,
                provider=provider or StubProvider(),
            )

        return TestClient(create_app(factory))

    return _make
