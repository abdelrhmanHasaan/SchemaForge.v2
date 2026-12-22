"""E2E fixtures: boots the full stack (FastAPI serving built dist/) once."""

from __future__ import annotations

import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.getenv("E2E_PORT", "8014"))
BASE_URL = f"http://127.0.0.1:{PORT}"


def _wait_for_health(timeout: float = 30.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            response = httpx.get(f"{BASE_URL}/api/health", timeout=2)
            if response.status_code == 200 and response.json().get("status") == "ok":
                return
        except (httpx.HTTPError, socket.error):
            time.sleep(0.3)
    raise RuntimeError("Backend did not become healthy in time")


@pytest.fixture(scope="session")
def live_server():
    """Starts uvicorn serving the built SPA + API; yields the base URL."""
    env = os.environ.copy()
    env["PORT"] = str(PORT)
    env["DIST_DIR"] = str(ROOT / "dist")
    process = subprocess.Popen(
        [sys.executable, str(ROOT / "backend" / "run_prod.py")],
        cwd=str(ROOT / "backend"),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    try:
        _wait_for_health()
        yield BASE_URL
    finally:
        process.send_signal(signal.SIGTERM)
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()


@pytest.fixture(scope="session")
def browser_context_launch(browser, live_server):
    """Session-scoped chromium context pointed at the live server."""
    context = browser.new_context(viewport={"width": 1600, "height": 950}, base_url=BASE_URL)
    yield context
    context.close()


@pytest.fixture
def page(browser_context_launch):
    """Fresh page per test so localStorage state never leaks between tests."""
    page = browser_context_launch.new_page()
    yield page
    page.close()
