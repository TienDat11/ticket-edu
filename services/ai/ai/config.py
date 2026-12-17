"""Cấu hình duy nhất của service ai. Code khác nhận Settings qua Container, không đọc os.environ."""

from typing import Literal, Self

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Trong docker, compose truyền biến qua env_file; chạy ngoài docker thì đọc .env ở thư mục chạy.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Bắt buộc, không mặc định. Role ai_reader chỉ SELECT được archive_entries (migration 0002).
    reader_database_url: str
    # Cùng biến AI_INTERNAL_TOKEN mà api dùng để gọi sang; so bằng hmac.compare_digest.
    ai_internal_token: SecretStr

    # Tham số vận hành: có mặc định an toàn, đổi được bằng env.
    embedder: Literal["hash", "fastembed"] = "hash"
    model_cache_dir: str = "/data/models"
    llm_provider: Literal["stub", "ollama"] = "stub"
    llm_timeout_s: float = 60.0
    ollama_base_url: str | None = None
    ollama_model: str | None = None

    @model_validator(mode="after")
    def _ollama_needs_url_and_model(self) -> Self:
        if self.llm_provider == "ollama" and not (self.ollama_base_url and self.ollama_model):
            raise ValueError("LLM_PROVIDER=ollama cần OLLAMA_BASE_URL và OLLAMA_MODEL")
        return self
