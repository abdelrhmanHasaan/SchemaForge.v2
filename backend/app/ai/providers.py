"""Provider adapters normalizing Gemini / Anthropic / OpenAI-compatible
streaming into a single async-iterator event protocol.

Events yielded:
    {"text": str}
    {"usage": {promptTokens, completionTokens, totalTokens, cost}}
    {"error": str}

Each adapter receives its own httpx.AsyncClient so tests can inject a
MockTransport-backed client.
"""

from __future__ import annotations

import logging
from typing import Any, AsyncIterator

import httpx

from app.ai.protocol import parse_sse_data_lines, usage_event

logger = logging.getLogger(__name__)

GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"
ANTHROPIC_BASE = "https://api.anthropic.com/v1"

DEFAULT_OPENAI_COMPAT_BASES: dict[str, str] = {
    "openrouter": "https://openrouter.ai/api/v1",
    "nvidia": "https://integrate.api.nvidia.com/v1",
}

DEFAULT_MODELS: dict[str, str] = {
    "gemini": "gemini-2.5-flash",
    "anthropic": "claude-3-7-sonnet-20250219",
    "openai": "gpt-4o",
    "openrouter": "anthropic/claude-3.5-sonnet",
    "nvidia": "meta/llama-3.3-70b-instruct",
}

MAX_OUTPUT_TOKENS = 8192


class ProviderHTTPError(Exception):
    """Carries a human-readable message extracted from a provider error body."""


async def _ensure_success(response: httpx.Response) -> None:
    """Raises ProviderHTTPError with the provider's message on HTTP errors.

    Must be called INSIDE the streaming context so the error body is
    still readable (streaming responses cannot be decoded after close).
    """
    if response.is_success:
        return
    body = (await response.aread()).decode("utf-8", errors="replace")
    from app.ai.protocol import extract_provider_error

    raise ProviderHTTPError(extract_provider_error(body) or f"HTTP {response.status_code}")


def resolve_openai_model(provider: str, model: str | None) -> str:
    return model or DEFAULT_MODELS.get(provider, "gpt-4o")


async def stream_chat(
    provider: str,
    api_key: str,
    model: str | None,
    base_url: str | None,
    system_instruction: str,
    messages: list[dict[str, str]],
    client: httpx.AsyncClient,
) -> AsyncIterator[dict[str, Any]]:
    """Dispatches to the right adapter. Raises nothing — errors are events."""
    try:
        if provider == "gemini":
            gen = _stream_gemini(api_key, model, system_instruction, messages, client)
        elif provider == "anthropic":
            gen = _stream_anthropic(api_key, model, system_instruction, messages, client)
        else:
            gen = _stream_openai_compat(
                provider, api_key, model, base_url, system_instruction, messages, client
            )
        async for event in gen:
            yield event
    except httpx.HTTPStatusError as exc:
        yield {"error": await _http_error_message(exc)}
    except Exception as exc:  # noqa: BLE001 - surfaced to the client as a frame
        logger.exception("Provider stream failed")
        yield {"error": str(exc)}


async def _http_error_message(exc: httpx.HTTPStatusError) -> str:
    from app.ai.protocol import extract_provider_error

    body = ""
    if exc.response is not None:
        try:
            body = exc.response.text
        except httpx.ResponseNotRead:
            # Streaming responses must be drained before decoding.
            body = (await exc.response.aread()).decode("utf-8", errors="replace")
    return extract_provider_error(body or str(exc))


# --------------------------------------------------------------------------- #
# Gemini                                                                      #
# --------------------------------------------------------------------------- #
async def _stream_gemini(
    api_key: str,
    model: str | None,
    system_instruction: str,
    messages: list[dict[str, str]],
    client: httpx.AsyncClient,
) -> AsyncIterator[dict[str, Any]]:
    use_model = model or DEFAULT_MODELS["gemini"]
    url = f"{GEMINI_BASE}/models/{use_model}:streamGenerateContent?alt=sse&key={api_key}"

    contents = [
        {
            "role": "model" if m["role"] == "assistant" else m["role"],
            "parts": [{"text": m["content"]}],
        }
        for m in messages
    ]
    payload = {
        "contents": contents,
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "generationConfig": {"maxOutputTokens": MAX_OUTPUT_TOKENS},
    }

    async with client.stream("POST", url, json=payload) as response:
        await _ensure_success(response)
        prompt_tokens = completion_tokens = 0
        async for data in parse_sse_data_lines(response.aiter_bytes()):
            candidates = data.get("candidates") or []
            parts = (
                candidates[0].get("content", {}).get("parts", [])
                if candidates
                else []
            )
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
            if text:
                yield {"text": text}

            usage = data.get("usageMetadata")
            if usage:
                prompt_tokens = usage.get("promptTokenCount", prompt_tokens)
                completion_tokens = usage.get("candidatesTokenCount", completion_tokens)

        if prompt_tokens or completion_tokens:
            yield usage_event("gemini", prompt_tokens, completion_tokens)


# --------------------------------------------------------------------------- #
# Anthropic                                                                   #
# --------------------------------------------------------------------------- #
async def _stream_anthropic(
    api_key: str,
    model: str | None,
    system_instruction: str,
    messages: list[dict[str, str]],
    client: httpx.AsyncClient,
) -> AsyncIterator[dict[str, Any]]:
    url = f"{ANTHROPIC_BASE}/messages"
    headers = {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
    payload = {
        "model": model or DEFAULT_MODELS["anthropic"],
        "max_tokens": MAX_OUTPUT_TOKENS,
        "system": system_instruction,
        # Anthropic requires strict alternation starting with user.
        "messages": [
            {"role": "user" if m["role"] != "assistant" else "assistant", "content": m["content"]}
            for m in messages
        ],
        "stream": True,
    }

    async with client.stream("POST", url, json=payload, headers=headers) as response:
        await _ensure_success(response)
        prompt_tokens = completion_tokens = 0
        async for data in parse_sse_data_lines(response.aiter_bytes()):
            event_type = data.get("type")

            if event_type == "message_start":
                message = data.get("message") or {}
                prompt_tokens = (message.get("usage") or {}).get(
                    "input_tokens", prompt_tokens
                )

            elif event_type == "content_block_delta":
                delta = data.get("delta") or {}
                if delta.get("type") == "text_delta" and delta.get("text"):
                    yield {"text": delta["text"]}

            elif event_type == "message_delta":
                usage = data.get("usage") or {}
                if "output_tokens" in usage:
                    completion_tokens = usage["output_tokens"]
                    yield usage_event("anthropic", prompt_tokens, completion_tokens)


# --------------------------------------------------------------------------- #
# OpenAI-compatible (openai / openrouter / nvidia)                            #
# --------------------------------------------------------------------------- #
async def _stream_openai_compat(
    provider: str,
    api_key: str,
    model: str | None,
    base_url: str | None,
    system_instruction: str,
    messages: list[dict[str, str]],
    client: httpx.AsyncClient,
) -> AsyncIterator[dict[str, Any]]:
    base = (base_url or DEFAULT_OPENAI_COMPAT_BASES.get(provider, "")).rstrip("/")
    if not base:
        base = "https://api.openai.com/v1"
    url = f"{base}/chat/completions"
    is_nvidia = provider == "nvidia"

    chat_messages: list[dict[str, str]] = []
    if is_nvidia:
        # NVIDIA NIM rejects standalone system messages; prepend instead.
        prepended = False
        for m in messages:
            if not prepended and m["role"] != "assistant":
                chat_messages.append(
                    {"role": m["role"], "content": f"{system_instruction}\n\n{m['content']}"}
                )
                prepended = True
            else:
                chat_messages.append(m)
        if not prepended:
            chat_messages.append({"role": "user", "content": system_instruction})
    else:
        chat_messages.append({"role": "system", "content": system_instruction})
        chat_messages.extend(messages)

    payload: dict[str, Any] = {
        "model": resolve_openai_model(provider, model),
        "messages": chat_messages,
        "stream": True,
        "max_tokens": 4096 if is_nvidia else MAX_OUTPUT_TOKENS,
    }
    if not is_nvidia:
        payload["stream_options"] = {"include_usage": True}

    headers = {"Authorization": f"Bearer {api_key}"}

    async with client.stream("POST", url, json=payload, headers=headers) as response:
        await _ensure_success(response)
        prompt_tokens = completion_tokens = 0
        async for data in parse_sse_data_lines(response.aiter_bytes()):
            choices = data.get("choices") or []
            if choices:
                text = (choices[0].get("delta") or {}).get("content") or ""
                if text:
                    yield {"text": text}

            usage = data.get("usage")
            if usage:
                prompt_tokens = usage.get("prompt_tokens", prompt_tokens)
                completion_tokens = usage.get("completion_tokens", completion_tokens)

        if prompt_tokens or completion_tokens:
            yield usage_event(provider, prompt_tokens, completion_tokens)


# --------------------------------------------------------------------------- #
# Non-streaming helpers used by /ai/test and /ai/models                       #
# --------------------------------------------------------------------------- #
async def verify_provider(
    provider: str,
    api_key: str,
    model: str | None,
    base_url: str | None,
    client: httpx.AsyncClient,
) -> None:
    """Raises on failure; returns silently on success."""
    if provider == "gemini":
        use_model = model or DEFAULT_MODELS["gemini"]
        url = f"{GEMINI_BASE}/models/{use_model}:generateContent?key={api_key}"
        resp = await client.post(
            url, json={"contents": [{"role": "user", "parts": [{"text": "Hello"}]}]}
        )
        resp.raise_for_status()
        return

    if provider == "anthropic":
        resp = await client.post(
            f"{ANTHROPIC_BASE}/messages",
            json={
                "model": model or DEFAULT_MODELS["anthropic"],
                "max_tokens": 5,
                "messages": [{"role": "user", "content": "Hello"}],
            },
            headers={"x-api-key": api_key, "anthropic-version": "2023-06-01"},
        )
        resp.raise_for_status()
        return

    base = (base_url or DEFAULT_OPENAI_COMPAT_BASES.get(provider, "")).rstrip("/")
    if not base:
        base = "https://api.openai.com/v1"
    resp = await client.post(
        f"{base}/chat/completions",
        json={
            "model": resolve_openai_model(provider, model),
            "messages": [{"role": "user", "content": "Hello"}],
            "max_tokens": 5,
        },
        headers={"Authorization": f"Bearer {api_key}"},
    )
    resp.raise_for_status()


STATIC_MODEL_CATALOGS: dict[str, list[dict[str, Any]]] = {
    "gemini": [
        {
            "id": "gemini-2.5-flash",
            "name": "Gemini 2.5 Flash",
            "contextWindow": 1048576,
            "capabilities": {"vision": True, "functionCalling": True, "reasoning": False, "audio": True},
        },
        {
            "id": "gemini-2.5-pro",
            "name": "Gemini 2.5 Pro",
            "contextWindow": 2097152,
            "capabilities": {"vision": True, "functionCalling": True, "reasoning": True, "audio": True},
        },
    ],
    "anthropic": [
        {
            "id": "claude-3-7-sonnet-20250219",
            "name": "Claude 3.7 Sonnet",
            "contextWindow": 200000,
            "capabilities": {"vision": True, "functionCalling": True, "reasoning": True, "audio": False},
        },
        {
            "id": "claude-3-5-haiku-20241022",
            "name": "Claude 3.5 Haiku",
            "contextWindow": 200000,
            "capabilities": {"vision": False, "functionCalling": True, "reasoning": False, "audio": False},
        },
    ],
}


async def list_models(
    provider: str,
    api_key: str,
    base_url: str | None,
    client: httpx.AsyncClient,
) -> list[dict[str, Any]]:
    """Static catalog for Gemini/Anthropic; live listing for OpenAI-compatible."""
    if provider in STATIC_MODEL_CATALOGS:
        return STATIC_MODEL_CATALOGS[provider]

    base = (base_url or DEFAULT_OPENAI_COMPAT_BASES.get(provider, "")).rstrip("/")
    if not base:
        base = "https://api.openai.com/v1"

    resp = await client.get(
        f"{base}/models", headers={"Authorization": f"Bearer {api_key}"}
    )
    resp.raise_for_status()
    data = resp.json()

    models = []
    for item in data.get("data", []):
        models.append(
            {
                "id": item.get("id"),
                "name": item.get("name") or item.get("id"),
                "contextWindow": item.get("context_length") or 128000,
                "pricing": item.get("pricing"),
                "capabilities": {
                    "vision": True,
                    "functionCalling": True,
                    "reasoning": False,
                    "audio": False,
                },
            }
        )
    return models




