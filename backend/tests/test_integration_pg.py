"""Integration tests against a real PostgreSQL — auto-skipped when unavailable.

Detection order: TEST_DATABASE_URL env var, then the app's documented
Quick Start defaults on localhost:5432.
"""

from __future__ import annotations

import os
import uuid

import psycopg
import pytest

CONNINFO_CANDIDATES = [
    os.getenv("TEST_DATABASE_URL"),
    "host=localhost port=5432 dbname=postgres user=postgres password='' connect_timeout=2",
    "host=localhost port=5432 dbname=postgres user=postgres password=postgres connect_timeout=2",
]


def _live_conninfo() -> str | None:
    for conninfo in CONNINFO_CANDIDATES:
        if not conninfo:
            continue
        try:
            conn = psycopg.connect(conninfo)
            conn.close()
            return conninfo
        except psycopg.Error:
            continue
    return None


@pytest.fixture(scope="module")
def live_pg() -> str:
    conninfo = _live_conninfo()
    if not conninfo:
        pytest.skip("no local PostgreSQL detected")
    return conninfo


class _Cfg:
    """Config object shaped like ConnectionConfig for direct service calls."""

    def __init__(self, conninfo: str):
        self.connectionString = conninfo


def test_full_roundtrip(live_pg):
    from app.db.postgres import deploy_script, introspect_schema, run_query, test_connection

    config = _Cfg(live_pg)
    table = f"sf_it_{uuid.uuid4().hex[:8]}"

    version = test_connection(config)
    assert "PostgreSQL" in version["version"]

    script = (
        f'CREATE TABLE IF NOT EXISTS "{table}" ("id" integer PRIMARY KEY, "name" varchar(50));'
    )
    deploy_script(config, script)

    result = run_query(config, f'SELECT * FROM "{table}";')
    assert result["command"] == "SELECT"
    assert result["rowCount"] == 0

    schema = introspect_schema(config)
    assert any(t["name"] == table for t in schema["tables"])

    # Idempotency: deploying the same script twice must not fail.
    deploy_script(config, script)

    cleanup = run_query(config, f'DROP TABLE IF EXISTS "{table}";')
    assert cleanup["command"] == "DROP"


def test_bad_credentials_fail_cleanly(live_pg):
    from app.db.postgres import test_connection

    bad = _Cfg(
        "host=localhost port=5432 dbname=nope user=nobody password=x connect_timeout=1"
    )
    with pytest.raises(psycopg.Error):
        test_connection(bad)


def test_deploy_rollback_on_error(live_pg):
    from app.db.postgres import deploy_script, run_query

    config = _Cfg(live_pg)
    table_a = f"sf_rb_a_{uuid.uuid4().hex[:8]}"

    # Second statement references a missing table -> first must be rolled back.
    broken = (
        f'CREATE TABLE "{table_a}" (id integer);'
        "CREATE TABLE sf_tmp_missing_ref (id integer REFERENCES definitely_missing_table_xyz(id));"
    )
    with pytest.raises(psycopg.Error):
        deploy_script(config, broken)

    probe = run_query(
        config,
        f"SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_name = '{table_a}'",
    )
    assert probe["rows"][0]["n"] == 0, "table_a should have been rolled back"
