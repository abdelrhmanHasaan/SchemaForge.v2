"""Unit tests for the normalized AI wire protocol helpers."""

import json

import pytest

from app.ai.protocol import (
    collapse_messages,
    extract_provider_error,
    parse_sse_data_lines,
    sse_frame,
    usage_event,
)


def test_collapse_merges_consecutive_same_role():
    merged = collapse_messages(
        [
            {"role": "user", "content": "a"},
            {"role": "user", "content": "b"},
            {"role": "model", "content": "c"},
        ]
    )
    assert merged == [
        {"role": "user", "content": "a\n\nb"},
        {"role": "assistant", "content": "c"},
    ]


def test_collapse_drops_empty_and_strips():
    merged = collapse_messages(
        [
            {"role": "user", "content": "  "},
            {"role": "user", "content": "hello "},
        ]
    )
    assert merged == [{"role": "user", "content": "hello"}]


def test_sse_frame_wire_format():
    assert sse_frame({"text": "hi"}) == b'data: {"text": "hi"}\n\n'


def test_usage_event_cost_math():
    event = usage_event("gemini", 1_000_000, 2_000_000)
    assert event["usage"]["promptTokens"] == 1_000_000
    assert event["usage"]["completionTokens"] == 2_000_000
    assert event["usage"]["totalTokens"] == 3_000_000
    # gemini pricing: 0.075 input / 0.30 output per million
    assert event["usage"]["cost"] == round(0.075 + 0.60, 6)


def test_extract_error_from_json_blob():
    message = 'Error: {"error": {"message": "API key expired", "status": "PERMISSION_DENIED"}}'
    assert extract_provider_error(message) == "API key expired"


def test_extract_error_passthrough_plain_text():
    assert extract_provider_error("connection refused") == "connection refused"
    assert extract_provider_error(None) == "Unknown provider error"


@pytest.mark.anyio
async def test_parse_sse_lines_basic():
    lines = iter([b'data: {"text": "a"}\n', b'data: {"text": "b"}\n\n'])
    events = [e async for e in parse_sse_data_lines(lines)]
    assert events == [{"text": "a"}, {"text": "b"}]


@pytest.mark.anyio
async def test_parse_sse_handles_split_frames():
    chunks = [b"data: {\"tex", b"t\": \"split\"}\n\ndata: [DONE]\n"]
    events = [e async for e in parse_sse_data_lines(iter(chunks))]
    assert events == [{"text": "split"}]


@pytest.mark.anyio
async def test_parse_sse_skips_garbage_lines():
    chunks = [b"event: ping\n", b'data: {"ok": true}\n', b"data: not-json\n"]
    events = [e async for e in parse_sse_data_lines(iter(chunks))]
    assert events == [{"ok": True}]


def test_json_serializable_frames_roundtrip():
    payload = usage_event("anthropic", 10, 20)
    frame = sse_frame(payload).decode()
    assert frame.startswith("data: ") and frame.endswith("\n\n")
    decoded = json.loads(frame.removeprefix("data: "))
    assert decoded == payload
