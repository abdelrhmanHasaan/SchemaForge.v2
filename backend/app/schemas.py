"""Pydantic models mirroring the frontend's API contract."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

ProviderId = Literal["gemini", "anthropic", "openai", "openrouter", "nvidia"]


class ConnectionConfig(BaseModel):
    """PostgreSQL connection details — discrete fields or a full URI."""

    model_config = {"extra": "allow"}

    host: str | None = None
    port: str | int | None = None
    database: str | None = None
    user: str | None = None
    password: str | None = None
    ssl: str | bool | None = None
    connectionString: str | None = Field(default=None, alias="connectionString")


class ChatMessage(BaseModel):
    role: str = "user"
    content: str


class ChatRequest(BaseModel):
    prompt: str = ""
    tables: list[Any] = []
    apiKey: str | None = None
    provider: ProviderId = "gemini"
    baseUrl: str | None = None
    messages: list[ChatMessage] = []
    model: str | None = None
    appState: dict[str, Any] | None = None


class ProviderTestRequest(BaseModel):
    apiKey: str | None = None
    provider: ProviderId = "gemini"
    baseUrl: str | None = None
    model: str | None = None


class ModelsRequest(BaseModel):
    apiKey: str | None = None
    provider: ProviderId = "gemini"
    baseUrl: str | None = None
