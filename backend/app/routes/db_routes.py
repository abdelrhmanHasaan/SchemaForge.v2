"""Arbitrary SQL execution endpoint."""

from __future__ import annotations

import logging

import anyio
from fastapi import APIRouter
from pydantic import BaseModel
from fastapi.responses import JSONResponse

from app.db import postgres
from app.schemas import ConnectionConfig

logger = logging.getLogger(__name__)
router = APIRouter()


class QueryRequest(BaseModel):
    config: ConnectionConfig | None = None
    sql: str = ""


@router.post("/api/db/query")
async def run_query(body: QueryRequest):
    if body.config is None or not body.sql.strip():
        return JSONResponse(
            status_code=400,
            content={"success": False, "error": "Missing connection config or SQL"},
        )
    try:
        result = await anyio.to_thread.run_sync(postgres.run_query, body.config, body.sql)
        return {"success": True, **result}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Query failed: %s", exc)
        return JSONResponse(status_code=400, content={"success": False, "error": str(exc)})
