"""Application settings, read from environment variables (or a local .env file).

Nothing secret is hard-coded here. In production SECRET_KEY must be supplied;
in development a random key is generated per process, which simply means
demo sessions end when the server restarts.
"""

from __future__ import annotations

import logging
import secrets
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from typing_extensions import Annotated

BACKEND_DIR = Path(__file__).resolve().parents[2]

log = logging.getLogger("councilconnect")


def _split_csv(value: object) -> object:
    if isinstance(value, str):
        return [item.strip() for item in value.split(",") if item.strip()]
    return value


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    app_name: str = "CouncilConnect API"

    # Comma-separated in the environment, e.g. "http://localhost:5173". Not needed when the website is served from here
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    allowed_hosts: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["localhost", "127.0.0.1", "testserver"]
    )

    render_external_hostname: str = ""  # Render sets this to the address it gave the service
    website_dir: Path | None = None  # the built website to serve, normally ../frontend/dist; empty for the API alone

    secret_key: str = ""
    session_minutes: int = Field(default=60, ge=5, le=12 * 60)
    cookie_name: str = "cc_session"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    # Without a database the API runs on sample records in memory, with demo sign-in.
    # With one, people sign in with their own accounts and demo sign-in is always off.
    database_url: str = ""
    supabase_url: str = ""
    supabase_secret_key: str = ""  # server only: it can do anything in the Supabase project
    supabase_bucket: str = "papers"

    # Used once by app/prepare.py, when there are no accounts yet.
    first_admin_email: str = ""
    first_admin_name: str = "System Administrator"
    first_admin_password: str = ""
    load_sample_records: bool = False

    demo_login_enabled: bool = True
    # Per network address. A whole council chamber can share one address, so keep it generous;
    # repeated wrong passwords are limited per account (see api/v1/auth.py).
    login_rate_limit_per_minute: int = Field(default=60, ge=1, le=1000)

    max_upload_mb: int = Field(default=15, ge=1, le=100)
    upload_dir: Path = BACKEND_DIR / "uploads"

    @field_validator("cors_origins", "allowed_hosts", mode="before")
    @classmethod
    def _csv(cls, value: object) -> object:
        return _split_csv(value)

    @model_validator(mode="after")
    def _check_secrets(self) -> "Settings":
        if not self.secret_key:
            if self.environment == "production":
                raise ValueError("SECRET_KEY must be set in production")
            self.secret_key = secrets.token_urlsafe(48)
            log.warning("SECRET_KEY not set: using a random per-process key (development only)")
        elif len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        if self.render_external_hostname and self.render_external_hostname not in self.allowed_hosts:
            self.allowed_hosts.append(self.render_external_hostname)
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("COOKIE_SAMESITE=none requires COOKIE_SECURE=true")
        if "*" in self.cors_origins:
            raise ValueError("CORS_ORIGINS must list exact origins, not '*'")
        if self.database_url:
            if not (self.supabase_url and self.supabase_secret_key):
                raise ValueError("DATABASE_URL needs SUPABASE_URL and SUPABASE_SECRET_KEY for accounts and papers")
            self.demo_login_enabled = False
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
