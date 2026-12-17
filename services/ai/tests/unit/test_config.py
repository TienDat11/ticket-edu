import pytest
from pydantic import ValidationError

from ai.config import Settings

REQUIRED = {"reader_database_url", "ai_internal_token"}


def test_settings_require_db_url_and_token(monkeypatch):
    for name in REQUIRED:
        monkeypatch.delenv(name.upper(), raising=False)
    with pytest.raises(ValidationError) as exc:
        Settings(_env_file=None)
    assert {e["loc"][0] for e in exc.value.errors()} == REQUIRED


def test_token_is_hidden_in_repr(settings: Settings):
    assert settings.ai_internal_token.get_secret_value() not in repr(settings)


def test_ollama_needs_url_and_model(settings: Settings):
    with pytest.raises(ValidationError, match="OLLAMA_BASE_URL"):
        Settings(**{**settings.model_dump(), "llm_provider": "ollama"}, _env_file=None)
