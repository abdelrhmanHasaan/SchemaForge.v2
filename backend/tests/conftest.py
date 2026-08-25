"""Shared fixtures: FastAPI TestClient, fake DB layer, mock HTTP transports."""

from __future__ import annotations

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes.ai_routes import get_http_client


# anyio pytest plugin (ships with anyio, installed via fastapi/starlette).
@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
def api_client() -> TestClient:
    """TestClient against the real app with no external services touched."""
    with TestClient(app) as c:
        yield c


class FakePostgres:
    """In-memory stand-in for app.db.postgres used by route tests."""

    def __init__(self) -> None:
        self.version = "PostgreSQL 16.3 (Debian) on x86_64"
        self.tables: list[dict] = []
        self.query_result: list[dict] = [{"version": self.version}]
        self.deployed_scripts: list[str] = []
        self.executed_sql: list[str] = []
        self.raise_on: dict[str, Exception] = {}

    # --- service-shaped methods mirroring app.db.postgres ---
    def test_connection(self, config):
        self._maybe_raise("test_connection")
        return {"success": True, "version": self.version}

    def introspect_schema(self, config):
        self._maybe_raise("introspect_schema")
        return {"database": config.database, "tables": self.tables}

    def run_query(self, config, sql):
        self._maybe_raise("run_query")
        self.executed_sql.append(sql)
        return {"rows": self.query_result, "command": "SELECT", "rowCount": len(self.query_result), "time": 5}

    def deploy_script(self, config, script):
        self._maybe_raise("deploy_script")
        self.deployed_scripts.append(script)

    def _maybe_raise(self, op: str) -> None:
        exc = self.raise_on.get(op)
        if exc:
            raise exc


@pytest.fixture
def fake_pg(monkeypatch) -> FakePostgres:
    """Swaps every DB call behind the routers for the in-memory fake."""
    fake = FakePostgres()
    from app.db import postgres

    monkeypatch.setattr(postgres, "test_connection", fake.test_connection)
    monkeypatch.setattr(postgres, "introspect_schema", fake.introspect_schema)
    monkeypatch.setattr(postgres, "run_query", fake.run_query)
    monkeypatch.setattr(postgres, "deploy_script", fake.deploy_script)
    return fake


def make_mock_client(handler) -> httpx.AsyncClient:
    """AsyncClient bound to a MockTransport for provider tests."""
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture
def override_http_client(api_client):
    """Registers a dependency override returning an AsyncClient over MockTransport."""

    def register(handler) -> httpx.AsyncClient:
        client = make_mock_client(handler)
        app.dependency_overrides[get_http_client] = lambda: client
        return client

    yield register
    app.dependency_overrides.pop(get_http_client, None)


STANDARD_CONFIG = {
    "host": "localhost",
    "port": "5432",
    "database": "app",
    "user": "postgres",
    "password": "",
}
