"""AI endpoints: streaming chat (SSE), provider test, model listing, file extraction."""

from __future__ import annotations

import io
import logging
from typing import AsyncIterator

import anyio
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse

from app.ai import providers
from app.ai.prompts import build_system_instruction
from app.ai.protocol import collapse_messages, extract_provider_error, sse_frame
from app.config import get_settings
from app.schemas import ChatRequest, ModelsRequest, ProviderTestRequest

logger = logging.getLogger(__name__)
router = APIRouter()

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_EXTRACTED_CHARS = 50_000

TEXT_EXTENSIONS = {"txt", "md", "json", "csv", "sql", "ts", "js"}


# --------------------------------------------------------------------------- #
# Dependencies (overridable in tests)                                         #
# --------------------------------------------------------------------------- #
_shared_client: httpx.AsyncClient | None = None


def get_http_client() -> httpx.AsyncClient:
    """Lazily shared AsyncClient; tests override this dependency."""
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        timeout = httpx.Timeout(connect=15.0, read=300.0, write=30.0, pool=300.0)
        _shared_client = httpx.AsyncClient(timeout=timeout, follow_redirects=True)
    return _shared_client


async def close_http_client() -> None:
    global _shared_client
    if _shared_client is not None and not _shared_client.is_closed:
        await _shared_client.aclose()
    _shared_client = None


# --------------------------------------------------------------------------- #
# Streaming chat                                                              #
# --------------------------------------------------------------------------- #
@router.post("/api/ai/chat")
async def chat(
    body: ChatRequest,
    client: httpx.AsyncClient = Depends(get_http_client),
) -> StreamingResponse:
    settings = get_settings()
    api_key = body.apiKey or settings.gemini_api_key
    if not api_key:
        return JSONResponse(status_code=400, content={"success": False, "error": "Missing API Key"})

    system_instruction = build_system_instruction(body.tables, body.appState)

    # Seed with the current prompt, then merge the conversation history.
    inbound = [{"role": m.role, "content": m.content} for m in body.messages]
    if body.prompt.strip():
        inbound.append({"role": "user", "content": body.prompt})
    messages = collapse_messages(inbound)

    async def event_stream() -> AsyncIterator[bytes]:
        async for event in providers.stream_chat(
            provider=body.provider,
            api_key=api_key,
            model=body.model,
            base_url=body.baseUrl,
            system_instruction=system_instruction,
            messages=messages,
            client=client,
        ):
            yield sse_frame(event)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
    )


# --------------------------------------------------------------------------- #
# Provider connectivity test                                                  #
# --------------------------------------------------------------------------- #
@router.post("/api/ai/test")
async def test_provider_endpoint(
    body: ProviderTestRequest,
    client: httpx.AsyncClient = Depends(get_http_client),
):
    settings = get_settings()
    api_key = body.apiKey or settings.gemini_api_key
    if not api_key:
        return JSONResponse(
            status_code=400,
            content={"success": False, "error": "API key not valid. Please pass a valid API key."},
        )
    try:
        await providers.verify_provider(body.provider, api_key, body.model, body.baseUrl, client)
        return {"success": True}
    except httpx.HTTPStatusError as exc:
        message = extract_provider_error(exc.response.text if exc.response is not None else str(exc))
        return JSONResponse(status_code=500, content={"success": False, "error": message})
    except Exception as exc:  # noqa: BLE001
        return JSONResponse(status_code=500, content={"success": False, "error": str(exc)})


# --------------------------------------------------------------------------- #
# Model listing                                                               #
# --------------------------------------------------------------------------- #
@router.post("/api/ai/models")
async def models_endpoint(
    body: ModelsRequest,
    client: httpx.AsyncClient = Depends(get_http_client),
):
    settings = get_settings()
    api_key = body.apiKey or settings.gemini_api_key
    try:
        models = await providers.list_models(body.provider, api_key or "", body.baseUrl, client)
        return {"success": True, "models": models}
    except Exception as exc:  # noqa: BLE001
        return JSONResponse(status_code=500, content={"success": False, "error": str(exc)})


# --------------------------------------------------------------------------- #
# Document text extraction                                                    #
# --------------------------------------------------------------------------- #
@router.post("/api/ai/extract-file")
async def extract_file(file: UploadFile):
    filename = file.filename or ""
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds the 10MB limit")

    try:
        if extension == "pdf":
            text = await anyio.to_thread.run_sync(_extract_pdf, data)
        elif extension == "docx":
            text = await anyio.to_thread.run_sync(_extract_docx, data)
        elif extension in TEXT_EXTENSIONS:
            text = data.decode("utf-8", errors="replace")
        else:
            return JSONResponse(
                status_code=400,
                content={
                    "success": False,
                    "error": "Unsupported file type. Please upload .pdf, .docx, .txt, .md, .sql, or .json",
                },
            )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        logger.exception("Extraction failed for %s", filename)
        return JSONResponse(status_code=500, content={"success": False, "error": str(exc)})

    if len(text) > MAX_EXTRACTED_CHARS:
        text = text[:MAX_EXTRACTED_CHARS] + "\n...[truncated]"

    return {"success": True, "text": text}


def _extract_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def _extract_docx(data: bytes) -> str:
    import docx

    document = docx.Document(io.BytesIO(data))
    parts = [p.text for p in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            parts.append("\t".join(cell.text for cell in row.cells))
    return "\n".join(parts)

