"""Schema + connection endpoints (thin wrappers over the db service)."""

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


class DeployRequest(BaseModel):
    config: ConnectionConfig
    sql: str


@router.post("/api/connections/test")
async def test_connection(config: ConnectionConfig):
    try:
        result = await anyio.to_thread.run_sync(postgres.test_connection, config)
        return result
    except Exception as exc:  # noqa: BLE001 - surfaced as structured JSON
        logger.warning("Connection test failed: %s", exc)
        return JSONResponse(status_code=400, content={"success": False, "error": str(exc)})


@router.post("/api/schema/introspect")
async def introspect(config: ConnectionConfig):
    try:
        schema = await anyio.to_thread.run_sync(postgres.introspect_schema, config)
        return {"success": True, "schema": schema}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Introspection failed: %s", exc)
        return JSONResponse(status_code=400, content={"success": False, "error": str(exc)})


@router.post("/api/schema/deploy")
async def deploy(body: DeployRequest):
    """Deploys generated DDL inside a single transaction (all or nothing)."""
    if not body.sql.strip():
        return JSONResponse(
            status_code=400,
            content={"success": False, "error": "Missing connection config or SQL"},
        )
    try:
        await anyio.to_thread.run_sync(postgres.deploy_script, body.config, body.sql)
        return {"success": True}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Deploy failed: %s", exc)
        return JSONResponse(status_code=400, content={"success": False, "error": str(exc)})
