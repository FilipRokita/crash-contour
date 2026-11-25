"""Expose the FastAPI application to Uvicorn and Vercel."""

import sys
from pathlib import Path

# A function host can load this file directly with api/ as its import root.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.crash_contour.entrypoints.http import create_app  # noqa: E402

app = create_app()
