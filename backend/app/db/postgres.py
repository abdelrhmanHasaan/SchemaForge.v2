"""PostgreSQL access built on psycopg 3.

All helpers are synchronous and intended to run through FastAPI's
threadpool (sync route handlers), keeping the AI streaming path fully async.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Any, Iterator

import psycopg
from psycopg import Connection, sql

logger = logging.getLogger(__name__)

CONNECT_TIMEOUT_SECONDS = 10


@dataclass(frozen=True)
class PoolConfig:
    """Resolved libpq connection parameters."""

    conninfo: str
    kwargs: dict[str, Any]


def build_conninfo(config: Any) -> str:
    """Builds a libpq conninfo string from the frontend's connection payload.

    Mirrors the original node-postgres behavior:
      - ``connectionString`` wins when present; SSL is required unless the
        URI already carries an ``sslmode``.
      - Discrete fields fall back to sensible defaults (localhost:5432).
      - Truthy ``ssl`` (other than "disable") maps to ``sslmode=require``
        which encrypts without certificate verification.

    Uses psycopg's ``make_conninfo`` so credentials containing spaces or
    special characters are quoted per libpq rules.
    """
    from psycopg.conninfo import make_conninfo

    if getattr(config, "connectionString", None):
        uri = str(config.connectionString)
        if "sslmode=" not in uri:
            sep = "&" if "?" in uri else "?"
            uri = f"{uri}{sep}sslmode=require"
        return uri

    ssl_value = config.ssl
    require_ssl = bool(ssl_value) and ssl_value != "disable"

    return make_conninfo(
        "",
        host=config.host or "localhost",
        port=int(config.port or 5432),
        dbname=config.database or "postgres",
        user=config.user or "postgres",
        password=config.password or "",
        sslmode="require" if require_ssl else "disable",
        connect_timeout=CONNECT_TIMEOUT_SECONDS,
    )


def connect(conninfo: str) -> Connection:
    """Opens a short-lived connection. Caller must close it."""
    return psycopg.connect(conninfo)


def test_connection(config: Any) -> dict[str, Any]:
    """Verifies connectivity, returning the server version string."""
    conninfo = build_conninfo(config)
    try:
        with connect(conninfo) as conn, conn.cursor() as cur:
            cur.execute("SELECT version()")
            version = cur.fetchone()[0]
        return {"success": True, "version": version}
    except psycopg.Error as exc:
        logger.warning("Connection test failed: %s", exc)
        raise


def _map_column(row: Any) -> dict[str, Any]:
    name, data_type, is_nullable, column_default, max_length = row
    return {
        "name": name,
        "type": data_type,
        "nullable": is_nullable == "YES",
        "default": column_default,
        "maxLength": max_length,
        "isPrimaryKey": False,  # patched below
        "isUnique": False,
        "isIndex": False,
    }


def introspect_schema(config: Any) -> dict[str, Any]:
    """Reads the `public` schema into the ERD shape consumed by the frontend."""

    conninfo = build_conninfo(config)

    tables_sql = """
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ORDER BY table_name
    """
    columns_sql = """
        SELECT column_name, data_type, is_nullable, column_default,
               character_maximum_length
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = %s
        ORDER BY ordinal_position
    """
    pk_sql = """
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.constraint_schema = kcu.constraint_schema
        WHERE tc.table_schema = 'public' AND tc.table_name = %s
          AND tc.constraint_type = 'PRIMARY KEY'
    """
    fk_sql = """
        SELECT DISTINCT
            tc.constraint_name,
            kcu.column_name,
            ccu.table_name  AS foreign_table_name,
            ccu.column_name AS foreign_column_name,
            rc.update_rule,
            rc.delete_rule
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.constraint_schema = kcu.constraint_schema
        JOIN information_schema.constraint_column_usage ccu
          ON tc.constraint_name = ccu.constraint_name
         AND tc.constraint_schema = ccu.constraint_schema
        LEFT JOIN information_schema.referential_constraints rc
          ON tc.constraint_name = rc.constraint_name
         AND tc.constraint_schema = rc.constraint_schema
        WHERE tc.table_schema = 'public' AND tc.table_name = %s
          AND tc.constraint_type = 'FOREIGN KEY'
        ORDER BY tc.constraint_name, kcu.column_name
    """
    uq_sql = """
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.constraint_schema = kcu.constraint_schema
        WHERE tc.table_schema = 'public' AND tc.table_name = %s
          AND tc.constraint_type = 'UNIQUE'
    """
    index_sql = """
        SELECT a.attname AS column_name
        FROM pg_index i
        JOIN pg_class c ON c.oid = i.indrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY(i.indkey)
        WHERE n.nspname = 'public' AND c.relname = %s
          AND NOT i.indisprimary AND NOT i.indisunique
    """

    tables: list[dict[str, Any]] = []
    with connect(conninfo) as conn, conn.cursor() as cur:
        cur.execute(tables_sql)
        table_names = [row[0] for row in cur.fetchall()]

        for table_name in table_names:
            cur.execute(columns_sql, (table_name,))
            columns = [_map_column(r) for r in cur.fetchall()]

            cur.execute(pk_sql, (table_name,))
            primary_keys = {r[0] for r in cur.fetchall()}

            cur.execute(fk_sql, (table_name,))
            foreign_keys = [
                {
                    "constraintName": r[0],
                    "columnName": r[1],
                    "foreignTableName": r[2],
                    "foreignColumnName": r[3],
                    "onUpdate": r[4],
                    "onDelete": r[5],
                }
                for r in cur.fetchall()
            ]

            cur.execute(uq_sql, (table_name,))
            unique_columns = {r[0] for r in cur.fetchall()}

            cur.execute(index_sql, (table_name,))
            indexed_columns = {r[0] for r in cur.fetchall()}

            for col in columns:
                col["isPrimaryKey"] = col["name"] in primary_keys
                col["isUnique"] = col["name"] in unique_columns
                col["isIndex"] = col["name"] in indexed_columns

            tables.append(
                {"name": table_name, "columns": columns, "foreignKeys": foreign_keys}
            )

    return {"database": getattr(config, "database", None), "tables": tables}


def run_query(config: Any, sql_text: str) -> dict[str, Any]:
    """Executes arbitrary SQL (multi-statement safe), returning the last result set."""
    conninfo = build_conninfo(config)
    start = time.perf_counter()
    with connect(conninfo) as conn, conn.cursor() as cur:
        cur.execute(sql_text)  # simple query protocol allows multiple statements

        rows: list[dict[str, Any]] = []
        command = ""
        row_count = 0
        while True:
            description = cur.description
            if description:
                names = [d.name for d in description]
                fetched = cur.fetchall()
                rows = [dict(zip(names, values)) for values in fetched]
                row_count = len(rows)
            else:
                rows = []
                row_count = max(cur.rowcount, 0)
            command = (cur.statusmessage or "").split(" ", 1)[0] or command

            if not cur.nextset():
                break
    elapsed_ms = int((time.perf_counter() - start) * 1000)

    return {
        "rows": _json_safe(rows),
        "command": command,
        "rowCount": row_count,
        "time": elapsed_ms,
    }


def deploy_script(config: Any, script: str) -> None:
    """Runs a DDL script inside a single transaction — all or nothing."""
    conninfo = build_conninfo(config)
    with connect(conninfo) as conn:
        try:
            conn.execute(script)
            conn.commit()
        except psycopg.Error:
            conn.rollback()
            raise


def _json_safe(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Coerces driver-specific types (UUID, Decimal, datetime...) to JSON-safe ones."""

    def convert(value: Any) -> Any:
        if value is None or isinstance(value, (str, int, float, bool)):
            return value
        return str(value)

    return [{k: convert(v) for k, v in row.items()} for row in rows]
