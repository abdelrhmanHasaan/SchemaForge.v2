"""Tests for the SQLTRONE system prompt builder."""

from app.ai.prompts import SYSTEM_INSTRUCTION, build_system_instruction


def test_base_prompt_defines_action_catalog():
    for action in (
        "create_table",
        "create_relationship",
        "drop_table",
        "execute_sql",
        "deploy_to_db",
        "recommendation",
    ):
        assert f"**{action}**" in SYSTEM_INSTRUCTION


def test_builder_injects_schema_and_state():
    tables = [{"name": "users", "columns": [], "foreignKeys": []}]
    state = {"isConnected": True, "connectionConfig": {"host": "db"}}
    prompt = build_system_instruction(tables, state)

    assert '"users"' in prompt
    assert "CONNECTED to live PostgreSQL" in prompt


def test_builder_reports_offline_when_no_connection():
    prompt = build_system_instruction([], {"isConnected": False})
    assert "OFFLINE (ERD only mode)" in prompt


def test_builder_counts_tables():
    tables = [{"name": f"t{i}", "columns": [], "foreignKeys": []} for i in range(7)]
    assert "(7 tables)" in build_system_instruction(tables, None)
