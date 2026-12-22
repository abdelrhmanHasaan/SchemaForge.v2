"""Production entrypoint: serves the built SPA (dist/) + API on one port."""

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
ROOT = BACKEND_DIR.parent
os.chdir(BACKEND_DIR)
sys.path.insert(0, BACKEND_DIR)

# Production default: serve the built frontend from the repo's dist/
os.environ.setdefault("DIST_DIR", str(ROOT / "dist"))

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", "8000")),
        log_level="info",
    )
