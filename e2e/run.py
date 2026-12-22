"""E2E runner: builds nothing, assumes `npm run build` already ran.

Usage:
    .venv/Scripts/python -m pytest e2e -q
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

if __name__ == "__main__":
    raise SystemExit(
        subprocess.call([sys.executable, "-m", "pytest", "e2e", "-q", "--rootdir=e2e"], cwd=ROOT)
    )
