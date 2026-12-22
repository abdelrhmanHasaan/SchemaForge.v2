"""Test entrypoint used by `npm run test:api`.

Runs the backend pytest suite from the backend/ directory so `pytest.ini`
(testpaths, pythonpath) applies. Uses the interpreter running this script, and
falls back to the repo virtualenv when that interpreter has no pytest — so the
command works whether or not the venv is activated.
"""

import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
ROOT = BACKEND_DIR.parent
VENV_CANDIDATES = (
    ".venv/bin/python",
    ".venv/Scripts/python.exe",
    "venv/bin/python",
    "venv/Scripts/python.exe",
)


def _has_pytest(python: str) -> bool:
    return (
        subprocess.call(
            [python, "-c", "import pytest"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        == 0
    )


def _resolve_python() -> str:
    if _has_pytest(sys.executable):
        return sys.executable
    for relative in VENV_CANDIDATES:
        candidate = ROOT / relative
        if candidate.exists() and _has_pytest(str(candidate)):
            return str(candidate)
    sys.exit(
        f"pytest is not installed for {sys.executable}.\n"
        "Set up the backend environment first:\n"
        "  python -m venv .venv\n"
        "  .venv/bin/pip install -r backend/requirements-dev.txt\n"
    )


if __name__ == "__main__":
    raise SystemExit(
        subprocess.call([_resolve_python(), "-m", "pytest", *sys.argv[1:]], cwd=BACKEND_DIR)
    )
