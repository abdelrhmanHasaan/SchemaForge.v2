"""Runtime configuration resolved from environment variables."""

from __future__ import annotations

import os
from functools import lru_cache


class Settings:
    """Immutable-at-runtime settings for the SchemaForge API."""

    def __init__(self) -> None:
        self.host: str = os.getenv("HOST", "0.0.0.0")
        self.port: int = int(os.getenv("PORT", "8000"))
        # Fallback Gemini key used when a request does not provide one.
        self.gemini_api_key: str | None = os.getenv("GEMINI_API_KEY") or None
        self.cors_origins: list[str] = [
            o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()
        ]
        # Directory containing the built frontend (production mode).
        self.dist_dir: str = os.getenv(
            "DIST_DIR",
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "dist")),
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
