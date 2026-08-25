"""End-to-end tests driving the real UI against the real Python backend.

Runs fully offline: uses "Start offline" mode so no PostgreSQL credentials
or AI API keys are required. Covers every major feature surface.
"""

from __future__ import annotations

import re

import pytest

pytestmark = pytest.mark.e2e


# --------------------------------------------------------------------------- #
# Helpers                                                                     #
# --------------------------------------------------------------------------- #
def go_offline(page):
    """Passes the connection modal via the offline escape hatch."""
    page.goto("/")
    page.get_by_role("button", name=re.compile("Start offline", re.I)).click()
    page.get_by_text("ERD Canvas").first.wait_for(state="visible", timeout=10_000)


def create_table(page, name: str, extra_columns=None, foreign_keys=None):
    """Drives the Table Wizard end-to-end."""
    page.get_by_text("New Table").click()
    page.get_by_text("Create New Table").wait_for(state="visible")

    page.get_by_placeholder("e.g. orders").fill(name)

    # Row 0 is the default uuid id column; extras start at row 1.
    for idx, (col_name, nn, uq, ix) in enumerate(extra_columns or []):
        page.get_by_text("Add Column").click()
        row = page.locator("tbody tr").nth(idx + 1)
        row.get_by_placeholder("column_name").fill(col_name)
        checkboxes = row.locator('input[type="checkbox"]')  # order: PK, NN, UQ, IX
        if nn:
            checkboxes.nth(1).check()
        if uq:
            checkboxes.nth(2).check()
        if ix:
            checkboxes.nth(3).check()

    for fk in foreign_keys or []:
        page.get_by_role("button", name="Add FK").click()
        trio = page.locator("div.grid.grid-cols-3").last.locator("select")
        trio.nth(0).select_option(fk["source_column"])
        trio.nth(1).select_option(fk["target_table"])
        trio.nth(2).select_option(fk["target_column"])
        if fk.get("on_delete"):
            pair = page.locator("div.grid.grid-cols-2").last.locator("select")
            pair.nth(0).select_option(fk["on_delete"])

    page.get_by_role("button", name="Create Table").click()


# --------------------------------------------------------------------------- #
# Tests                                                                       #
# --------------------------------------------------------------------------- #
def test_welcome_screen_and_connection_modal(page):
    page.goto("/")

    assert page.locator("main").get_by_role("heading", name="SchemaForge").is_visible()
    assert page.get_by_text("Connect to PostgreSQL").is_visible()

    # Tabs exist and are switchable
    page.get_by_role("button", name="Connection String").click()
    assert page.get_by_placeholder(
        "postgresql://user:password@host:port/database?sslmode=require"
    ).is_visible()
    page.get_by_role("button", name="Standard", exact=True).click()
    assert page.get_by_placeholder("e.g. orders").count() == 0  # standard tab has no SQL editor


def test_offline_mode_unlocks_full_workspace(page):
    go_offline(page)

    for label in ("Deploy", "Import SQL", "New Table", "History", "AI Assistant"):
        assert page.get_by_text(label).first.is_visible(), f"{label} missing"

    # React Flow canvas mounted
    page.locator(".react-flow").wait_for(state="visible")


def test_settings_modal_round_trip(page):
    go_offline(page)
    page.locator("header").get_by_text("Settings").click()
    page.get_by_text("AI Provider & Settings").wait_for(state="visible")

    # Theme switch flips the body class immediately
    theme_select = page.locator("select").nth(-1)
    theme_select.select_option("light")
    page.wait_for_function("document.body.classList.contains('light-mode')")

    page.get_by_role("button", name="Save & Close").click()
    assert page.get_by_text("AI Provider & Settings").is_visible() is False


def test_create_tables_via_wizard_render_on_canvas(page):
    go_offline(page)

    create_table(
        page,
        "users",
        extra_columns=[("email", True, True, False), ("display_name", False, False, False)],
    )
    page.locator(".react-flow__node", has_text="users").first.wait_for(timeout=10_000)

    create_table(
        page,
        "posts",
        extra_columns=[("user_id", True, False, True)],
        foreign_keys=[
            {"source_column": "user_id", "target_table": "users", "target_column": "id"}
        ],
    )
    page.locator(".react-flow__node", has_text="posts").first.wait_for(timeout=10_000)

    # The FK drawn in the wizard renders as a canvas edge
    edge = page.locator(".react-flow__edge")
    edge.first.wait_for(timeout=10_000)
    assert edge.count() >= 1


def test_code_view_shows_idempotent_ddl(page):
    go_offline(page)

    create_table(page, "users", extra_columns=[("email", True, True, False)])
    create_table(
        page,
        "posts",
        extra_columns=[("user_id", True, False, True)],
        foreign_keys=[
            {"source_column": "user_id", "target_table": "users", "target_column": "id"}
        ],
    )

    page.get_by_text("Code View").click()
    code = page.locator(".view-lines:visible")
    code.wait_for(state="visible", timeout=15_000)
    page.wait_for_timeout(500)  # let Monaco finish rendering

    content = code.inner_text().replace("\xa0", " ")  # Monaco renders NBSPs
    assert 'CREATE TABLE IF NOT EXISTS "users"' in content
    assert 'CREATE TABLE IF NOT EXISTS "posts"' in content
    assert "DO $$ BEGIN" in content  # guarded FK constraint block
    assert "fk_posts_user_id_users" in content


def test_history_sidebar_records_changes(page):
    go_offline(page)
    create_table(page, "history_test")

    page.get_by_text("History", exact=True).first.click()
    page.get_by_text("Version History").wait_for(state="visible")

    assert page.get_by_text("Add table history_test").first.is_visible()


def test_query_editor_loads_and_reports_missing_db(page):
    go_offline(page)

    page.get_by_text("Query Editor").click()
    page.locator(".monaco-editor").first.wait_for(state="visible", timeout=15_000)

    # Default query runs against no database -> structured backend error surfaces
    page.get_by_text("Run (Ctrl+Enter)").click()
    page.get_by_text(re.compile("Missing connection config or SQL")).first.wait_for(timeout=10_000)


def test_relationship_modal_opens_from_edge_click(page):
    go_offline(page)
    create_table(page, "users")
    create_table(
        page,
        "posts",
        extra_columns=[("user_id", True, False, True)],
        foreign_keys=[
            {"source_column": "user_id", "target_table": "users", "target_column": "id"}
        ],
    )
    edge = page.locator(".react-flow__edge").first
    edge.wait_for(timeout=10_000)
    edge.click(force=True)

    page.get_by_text("Edit Relationship").wait_for(state="visible", timeout=5_000)
    assert page.get_by_text("ON DELETE Action").is_visible()

    # Delete the relationship from inside the modal
    page.get_by_role("button", name="Delete Relationship").click()
    page.get_by_text("Edit Relationship").wait_for(state="hidden")
    # Edge disappears because deleting removes the FK from the schema model
    page.locator(".react-flow__edge").first.wait_for(state="detached", timeout=10_000)


def test_ai_panel_warns_without_api_key(page):
    go_offline(page)

    page.get_by_role("button", name="AI Assistant").click()
    page.get_by_text("SQLTRONE").first.wait_for(state="visible")

    composer = page.get_by_placeholder("Describe your database in plain words...")
    composer.fill("build me a blog schema")
    composer.press("Enter")

    # No key configured -> app pushes user into Settings with an error toast
    page.get_by_text("AI Provider & Settings").wait_for(state="visible", timeout=5_000)


def test_deploy_button_present_in_header(page):
    go_offline(page)
    assert page.get_by_text("Deploy", exact=True).first.is_visible()


