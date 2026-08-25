"""Provider adapter tests using respx-mocked HTTP (no network access)."""

import json

import httpx
import pytest
import respx

from app.ai.providers import (
    DEFAULT_OPENAI_COMPAT_BASES,
    STATIC_MODEL_CATALOGS,
    _stream_anthropic,
    _stream_gemini,
    _stream_openai_compat,
    list_models,
    resolve_openai_model,
    verify_provider,
)

SYS = "You are a DB architect."


def sse_bytes(*payloads: dict) -> bytes:
    return b"".join(f"data: {json.dumps(p)}\n\n".encode() for p in payloads)


def make_client() -> httpx.AsyncClient:
    return httpx.AsyncClient()


# --------------------------------------------------------------------------- #
# Gemini                                                                      #
# --------------------------------------------------------------------------- #
@respx.mock
@pytest.mark.anyio
async def test_gemini_stream_emits_text_and_usage():
    respx.post(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent"
    ).respond(
        200,
        content=sse_bytes(
            {
                "candidates": [{"content": {"parts": [{"text": "Hello"}], "role": "model"}}],
                "usageMetadata": {"promptTokenCount": 10, "candidatesTokenCount": 3},
            },
            {
                "candidates": [{"content": {"parts": [{"text": " world"}], "role": "model"}}],
                "usageMetadata": {"promptTokenCount": 10, "candidatesTokenCount": 5},
            },
        ),
    )

    events = [
        e
        async for e in _stream_gemini(
            "key", None, SYS, [{"role": "user", "content": "hi"}], make_client()
        )
    ]

    texts = [e["text"] for e in events if "text" in e]
    usages = [e["usage"] for e in events if "usage" in e]
    assert "".join(texts) == "Hello world"
    assert usages[-1]["promptTokens"] == 10
    assert usages[-1]["completionTokens"] == 5


# --------------------------------------------------------------------------- #
# Anthropic                                                                   #
# --------------------------------------------------------------------------- #
@respx.mock
@pytest.mark.anyio
async def test_anthropic_stream_parses_typed_events():
    raw = b"".join(
        [
            b'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12}}}\n\n',
            b'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n',
            b'event: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":4}}\n\n',
        ]
    )
    route = respx.post("https://api.anthropic.com/v1/messages").respond(200, content=raw)

    events = [
        e
        async for e in _stream_anthropic(
            "key", None, SYS, [{"role": "user", "content": "hi"}], make_client()
        )
    ]

    texts = [e["text"] for e in events if "text" in e]
    usages = [e["usage"] for e in events if "usage" in e]
    assert texts == ["Hi"]
    assert usages[0]["totalTokens"] == 16

    sent = json.loads(route.calls.last.request.content)
    assert sent["system"] == SYS
    assert sent["messages"] == [{"role": "user", "content": "hi"}]


# --------------------------------------------------------------------------- #
# OpenAI-compatible                                                           #
# --------------------------------------------------------------------------- #
@respx.mock
@pytest.mark.anyio
async def test_openai_compat_sends_system_and_reads_usage():
    raw = sse_bytes(
        {"choices": [{"delta": {"content": "Hey"}}]},
        {"choices": [{"delta": {}}]},
        {"usage": {"prompt_tokens": 8, "completion_tokens": 2}},
        {},  # [DONE]-like trailing frame is skipped by parser only if literal
    )
    route = respx.post(f"{DEFAULT_OPENAI_COMPAT_BASES['openrouter']}/chat/completions").respond(
        200, content=raw
    )

    events = [
        e
        async for e in _stream_openai_compat(
            "openrouter",
            "key",
            None,
            None,
            SYS,
            [{"role": "user", "content": "yo"}],
            make_client(),
        )
    ]

    texts = [e["text"] for e in events if "text" in e]
    usages = [e["usage"] for e in events if "usage" in e]
    assert "".join(texts) == "Hey"
    assert usages[-1]["completionTokens"] == 2

    sent = json.loads(route.calls.last.request.content)
    assert sent["messages"][0] == {"role": "system", "content": SYS}
    assert sent["model"] == "anthropic/claude-3.5-sonnet"


@respx.mock
@pytest.mark.anyio
async def test_nvidia_prepends_system_into_user_message():
    raw = sse_bytes({"choices": [{"delta": {"content": "ok"}}]})
    route = respx.post(f"{DEFAULT_OPENAI_COMPAT_BASES['nvidia']}/chat/completions").respond(
        200, content=raw
    )

    _ = [
        e
        async for e in _stream_openai_compat(
            "nvidia",
            "key",
            None,
            None,
            SYS,
            [{"role": "user", "content": "q"}],
            make_client(),
        )
    ]

    sent = json.loads(route.calls.last.request.content)
    roles = [m["role"] for m in sent["messages"]]
    assert "system" not in roles
    assert sent["messages"][0]["content"].startswith(SYS)
    assert sent["max_tokens"] == 4096
    assert "stream_options" not in sent


@respx.mock
@pytest.mark.anyio
async def test_http_error_surfaces_provider_message():
    respx.post(f"{DEFAULT_OPENAI_COMPAT_BASES['openrouter']}/chat/completions").respond(
        401,
        json={"error": {"message": "Invalid API key"}},
    )
    client = make_client()
    from app.ai.providers import stream_chat

    events = [
        e
        async for e in stream_chat(
            "openrouter", "bad", None, None, SYS, [{"role": "user", "content": "x"}], client
        )
    ]
    await client.aclose()
    assert events and events[0]["error"] == "Invalid API key"


# --------------------------------------------------------------------------- #
# Helpers                                                                     #
# --------------------------------------------------------------------------- #
@respx.mock
@pytest.mark.anyio
async def test_test_provider_openai_success_is_silent():
    respx.post("https://api.openai.com/v1/chat/completions").respond(
        200, json={"choices": []}
    )
    await verify_provider("openai", "key", None, None, make_client())


@respx.mock
@pytest.mark.anyio
async def test_test_provider_failure_raises():
    respx.post("https://api.openai.com/v1/chat/completions").respond(401)
    with pytest.raises(httpx.HTTPStatusError):
        await verify_provider("openai", "bad", None, None, make_client())


def test_static_catalogs_cover_gemini_and_anthropic():
    assert len(STATIC_MODEL_CATALOGS["gemini"]) == 2
    assert len(STATIC_MODEL_CATALOGS["anthropic"]) == 2


def test_resolve_model_defaults():
    assert resolve_openai_model("openai", None) == "gpt-4o"
    assert resolve_openai_model("nvidia", None) == "meta/llama-3.3-70b-instruct"
    assert resolve_openai_model("openai", "custom") == "custom"


@respx.mock
@pytest.mark.anyio
async def test_list_models_live_for_openai_compatible():
    respx.get(f"{DEFAULT_OPENAI_COMPAT_BASES['openrouter']}/models").respond(
        200,
        json={"data": [{"id": "m1"}, {"id": "m2", "context_length": 32000}]},
    )
    models = await list_models("openrouter", "k", None, make_client())
    assert [m["id"] for m in models] == ["m1", "m2"]
    assert models[1]["contextWindow"] == 32000

