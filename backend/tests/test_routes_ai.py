"""Route tests for AI endpoints: SSE chat, provider test, models, extraction."""

import io
import json

import respx
from fastapi.testclient import TestClient

from app.ai.providers import DEFAULT_OPENAI_COMPAT_BASES


def post_chat(client: TestClient, **overrides):
    payload = {
        "prompt": "build users table",
        "tables": [],
        "apiKey": "test-key",
        "provider": "openai",
        "messages": [{"role": "user", "content": "hello"}],
        "appState": {"isConnected": False},
    }
    payload.update(overrides)
    return client.post("/api/ai/chat", json=payload)


def parse_sse(raw: str) -> list[dict]:
    events = []
    for line in raw.splitlines():
        if line.startswith("data: "):
            body = line[len("data: ") :].strip()
            if body and body != "[DONE]":
                try:
                    events.append(json.loads(body))
                except json.JSONDecodeError:
                    pass
    return events


@respx.mock
def test_chat_streams_normalized_frames(api_client, override_http_client):
    override_http_client(lambda request: httpx_ok(request))

    def httpx_ok(request):
        import httpx

        return httpx.Response(
            200,
            content=(
                b'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n'
                b'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n'
                b'data: {"usage":{"prompt_tokens":7,"completion_tokens":2}}\n\n'
            ),
            headers={"content-type": "text/event-stream"},
            request=request,
        )

    with api_client.stream("POST", "/api/ai/chat", json={
        "prompt": "hi",
        "tables": [],
        "apiKey": "k",
        "provider": "openrouter",
        "messages": [],
        "appState": {},
    }) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        raw = "".join(response.iter_text())

    events = parse_sse(raw)
    texts = [e["text"] for e in events if "text" in e]
    usages = [e["usage"] for e in events if "usage" in e]
    assert "".join(texts) == "Hello"
    assert usages[0]["totalTokens"] == 9
    assert "cost" in usages[0]


@respx.mock
def test_chat_system_prompt_includes_live_schema(api_client, override_http_client):
    captured = {}

    def handler(request):
        import httpx

        captured["body"] = json.loads(request.content)
        return httpx.Response(200, content=b'data: {"choices":[{"delta":{"content":"ok"}}]}\n\n',
                              request=request)

    override_http_client(handler)

    with api_client.stream("POST", "/api/ai/chat", json={
        "prompt": "go",
        "tables": [{"name": "users"}],
        "apiKey": "k",
        "provider": "openai",
        "messages": [],
        "appState": {"isConnected": True, "connectionConfig": {"host": "h"}},
    }) as response:
        "".join(response.iter_text())

    system = captured["body"]["messages"][0]
    assert system["role"] == "system"
    assert '"users"' in system["content"]
    assert "CONNECTED to live PostgreSQL" in system["content"]


def test_chat_requires_api_key(api_client):
    res = post_chat(api_client, apiKey=None)
    assert res.status_code == 400
    assert res.json()["error"] == "Missing API Key"


@respx.mock
def test_chat_provider_error_becomes_error_frame(api_client, override_http_client):
    override_http_client(lambda request: _unauthorized(request))
    raw = ""
    with api_client.stream("POST", "/api/ai/chat", json={
        "prompt": "hi",
        "apiKey": "bad",
        "provider": "openai",
        "messages": [],
    }) as response:
        raw = "".join(response.iter_text())

    events = parse_sse(raw)
    assert events and events[-1]["error"] == "Invalid key"


def _unauthorized(request):
    import httpx

    return httpx.Response(
        401,
        json={"error": {"message": "Invalid key"}},
        request=request,
    )


def test_models_gemini_static_catalog(api_client):
    body = api_client.post("/api/ai/models", json={"provider": "gemini", "apiKey": "k"}).json()
    assert body["success"] is True
    assert [m["id"] for m in body["models"]] == ["gemini-2.5-flash", "gemini-2.5-pro"]


@respx.mock
def test_models_openai_compatible_live(api_client, override_http_client):
    base = DEFAULT_OPENAI_COMPAT_BASES["openrouter"]
    respx.get(f"{base}/models").respond(
        200, json={"data": [{"id": "m1"}, {"id": "m2"}]}
    )
    body = api_client.post(
        "/api/ai/models",
        json={"provider": "openrouter", "apiKey": "k"},
    ).json()
    assert [m["id"] for m in body["models"]] == ["m1", "m2"]


@respx.mock
def test_provider_test_failure_maps_message(api_client, override_http_client):
    override_http_client(_unauthorized)
    body = api_client.post("/api/ai/test", json={"provider": "openai", "apiKey": "bad"}).json()
    assert body["success"] is False
    assert body["error"] == "Invalid key"


@respx.mock
def test_provider_test_success(api_client, override_http_client):
    import httpx

    override_http_client(
        lambda request: httpx.Response(200, json={"choices": []}, request=request)
    )
    body = api_client.post("/api/ai/test", json={"provider": "openai", "apiKey": "good"}).json()
    assert body == {"success": True}


# --------------------------------------------------------------------------- #
# File extraction                                                             #
# --------------------------------------------------------------------------- #
def test_extract_txt(api_client: TestClient):
    files = {"file": ("notes.txt", b"CREATE TABLE x ();", "text/plain")}
    body = api_client.post("/api/ai/extract-file", files=files).json()
    assert body["success"] is True
    assert body["text"] == "CREATE TABLE x ();"


def test_extract_unsupported_extension(api_client: TestClient):
    files = {"file": ("virus.exe", b"MZ...", "application/octet-stream")}
    res = api_client.post("/api/ai/extract-file", files=files)
    assert res.status_code == 400
    assert "Unsupported file type" in res.json()["error"]


def test_extract_pdf_blank_page(api_client: TestClient):
    from pypdf import PdfWriter

    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    buffer = io.BytesIO()
    writer.write(buffer)

    files = {"file": ("doc.pdf", buffer.getvalue(), "application/pdf")}
    body = api_client.post("/api/ai/extract-file", files=files).json()
    assert body["success"] is True
    assert isinstance(body["text"], str)


def test_extract_docx_roundtrip(api_client: TestClient):
    import docx

    document = docx.Document()
    document.add_paragraph("Schema requirements")
    document.add_paragraph("Users and orders tables")
    buffer = io.BytesIO()
    document.save(buffer)

    files = {"file": ("req.docx", buffer.getvalue(), "application/vnd...")}
    body = api_client.post("/api/ai/extract-file", files=files).json()
    assert body["success"] is True
    assert "Users and orders tables" in body["text"]


def test_extract_truncates_long_text(api_client: TestClient):
    files = {"file": ("big.sql", b"A" * 60_000, "text/plain")}
    body = api_client.post("/api/ai/extract-file", files=files).json()
    assert body["success"] is True
    # 50k chars cap + "\n...[truncated]" marker (15 chars)
    assert len(body["text"]) == 50_015
    assert body["text"].endswith("[truncated]")
