from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ folder (config.py is in backend/app/core/)
BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database
    database_url: str
    test_database_url: str | None = None

    # Auth
    jwt_secret: str = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    @field_validator("jwt_secret")
    @classmethod
    def reject_placeholder_secret(cls, v: str) -> str:
        if v.startswith("change-me"):
            raise ValueError("JWT_SECRET is still the placeholder; set a real random value")
        return v

    # CORS
    frontend_url: str = "http://localhost:5173"

    # Logging (a typo like "INFOO" stops the app at startup instead of being ignored)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
