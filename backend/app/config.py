from functools import lru_cache
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

DEV_SECRET = "dev-only-change-me"  # noqa: S105 - placeholder; production refuses to start with it


class Settings(BaseSettings):
    """All settings come from environment variables prefixed EVERWELL_ (see .env.example)."""

    model_config = SettingsConfigDict(env_prefix="EVERWELL_", env_file=".env", extra="ignore")

    env: str = "development"
    database_url: str = "postgresql+psycopg://everwell:everwell@localhost:5432/everwell"
    secret_key: str = DEV_SECRET
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]
    cookie_secure: bool = False
    session_days: int = 14
    auth_rate_limit_per_minute: int = 10

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, v: object) -> object:
        if isinstance(v, str) and not v.startswith("["):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    def check_production(self) -> None:
        """Refuse to start in production with unsafe defaults."""
        if self.env != "production":
            return
        problems = []
        if self.secret_key == DEV_SECRET or len(self.secret_key) < 32:
            problems.append("EVERWELL_SECRET_KEY must be a random value of at least 32 characters")
        if not self.cookie_secure:
            problems.append("EVERWELL_COOKIE_SECURE must be true")
        if any(o == "*" for o in self.cors_origins):
            problems.append("EVERWELL_CORS_ORIGINS cannot be *")
        if problems:
            raise RuntimeError("Unsafe production settings: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
