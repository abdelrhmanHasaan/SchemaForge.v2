"""Wire-protocol helpers shared by all AI providers.

The client consumes a single normalized SSE protocol regardless of provider:
    data: {"text": "..."}      <- markdown token chunk
    data: {"usage": {...}}     <- token counts + estimated cost
    data: {"error": "..."}     <- fatal error, stream ends after
"""

from __future__ import annotations

import json
import re
from typing import Any, AsyncIterator, Iterable, Mapping

# Rough USD pricing per 1M tokens: (input, output) per provider family.
COST_PER_MILLION: dict[str, tuple[float, float]] = {
    "gemini": (0.075, 0.30),
    "anthropic": (3.00, 15.00),
    "openai": (2.50, 10.00),
    "openrouter": (2.50, 10.00),
    "nvidia": (0.0, 0.0),
}


def collapse_messages(
    messages: list[Mapping[str, Any]],
) -> list[dict[str, str]]:
    """Merges consecutive same-role messages.

    Several providers (notably NVIDIA NIM) enforce strict role alternation;
    merging consecutive turns into one is the simplest compliant shape.
    Empty messages are dropped.
    """
    collapsed: list[dict[str, str]] = []
    for msg in messages:
        content = (msg.get("content") or "").strip()
        if not content:
            continue
        role = msg.get("role", "user")
        # Normalize Gemini's "model" alias onto the OpenAI-style "assistant".
        normalized_role = "assistant" if role == "model" else role
        if collapsed and collapsed[-1]["role"] == normalized_role:
            collapsed[-1]["content"] += "\n\n" + content
        else:
            collapsed.append({"role": normalized_role, "content": content})
    return collapsed


def sse_frame(payload: Mapping[str, Any]) -> bytes:
    return f"data: {json.dumps(payload)}\n\n".encode("utf-8")


def usage_event(
    provider: str,
    prompt_tokens: int,
    completion_tokens: int,
) -> dict[str, Any]:
    input_rate, output_rate = COST_PER_MILLION.get(provider, (0.0, 0.0))
    return {
        "usage": {
            "promptTokens": prompt_tokens,
            "completionTokens": completion_tokens,
            "totalTokens": prompt_tokens + completion_tokens,
            "cost": round(
                prompt_tokens / 1_000_000 * input_rate
                + completion_tokens / 1_000_000 * output_rate,
                6,
            ),
        }
    }


def extract_provider_error(message: str | None) -> str:
    """Pulls `error.message` out of an embedded JSON blob in an API error."""
    if not message:
        return "Unknown provider error"
    match = re.search(r"\{.*\}", message, re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(0))
            inner = parsed.get("error")
            if isinstance(inner, dict) and inner.get("message"):
                return str(inner["message"])
        except (json.JSONDecodeError, AttributeError):
            pass
    return message


async def parse_sse_data_lines(
    lines: AsyncIterator[bytes | str] | Iterable[bytes | str],
) -> AsyncIterator[dict[str, Any]]:
    """Yields JSON payloads from `data:` SSE lines.

    Accepts both byte and text line iterators (httpx's ``aiter_lines``
    yields decoded strings). Buffers across boundaries so frames split over
    TCP chunks are handled correctly; `[DONE]` terminators are skipped.
    """
    buffer = ""
    async for chunk in _aiter(lines):
        if isinstance(chunk, (bytes, bytearray)):
            chunk = bytes(chunk).decode("utf-8", errors="replace")
        buffer += chunk
        while "\n" in buffer:
            raw_line, buffer = buffer.split("\n", 1)
            payload = _decode_data_line(raw_line)
            if payload is not None:
                yield payload
    payload = _decode_data_line(buffer)
    if payload is not None:
        yield payload


async def _aiter(iterable: Any) -> AsyncIterator[Any]:
    # Allows both sync lists (tests) and async httpx streams.
    if hasattr(iterable, "__anext__"):
        async for item in iterable:
            yield item
    else:
        for item in iterable:
            yield item


def _decode_data_line(raw_line: str) -> dict[str, Any] | None:
    line = raw_line.strip()
    if not line.startswith("data:"):
        return None
    body = line[len("data:") :].strip()
    if not body or body == "[DONE]":
        return None
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None
