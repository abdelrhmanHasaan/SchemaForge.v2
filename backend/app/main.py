"""SchemaForge API — FastAPI application factory.

Development: run Vite on :3000 (proxies /api here) alongside
    uvicorn app.main:app --reload --port 8000

Production: `npm run build` produces dist/, which this app serves statically
with an SPA fallback, so a single process hosts the whole product.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.routes.ai_routes import close_http_client, router as ai_router
from app.routes.db_routes import router as db_router
from app.routes.schema_routes import router as schema_router

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("schemaforge")


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await close_http_client()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="SchemaForge API", version="2.0.0", lifespan=lifespan)

    origins = None if settings.cors_origins == ["*"] else settings.cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins or ["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(schema_router)
    app.include_router(db_router)
    app.include_router(ai_router)

    @app.get("/api/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    _mount_frontend(app, Path(settings.dist_dir))
    return app


def _mount_frontend(app: FastAPI, dist_dir: Path) -> None:
    """Serves the built SPA in production; no-op when dist/ doesn't exist."""
    index_file = dist_dir / "index.html"
    if not index_file.exists():
        logger.info("dist/ not found at %s — API-only mode", dist_dir)
        return

    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False, response_model=None)
    async def spa_fallback(full_path: str) -> FileResponse | JSONResponse:
        # Never shadow API routes or local files that actually exist.
        candidate = (dist_dir / full_path).resolve()
        if (
            not full_path.startswith("api/")
            and candidate.is_file()
            and dist_dir.resolve() in candidate.parents
        ):
            return FileResponse(candidate)
        return FileResponse(index_file)

    logger.info("Serving frontend from %s", dist_dir)


app = create_app()
