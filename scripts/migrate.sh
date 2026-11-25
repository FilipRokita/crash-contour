#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if command -v uv >/dev/null 2>&1; then
  exec uv run --locked --no-default-groups --group migrate alembic upgrade head
fi

# The hosting build image may only provide system Python.
bootstrap=".migration-bootstrap"
python3 -m venv "$bootstrap"
"$bootstrap/bin/python" -m pip install --quiet --disable-pip-version-check "uv==0.13.9"
exec "$bootstrap/bin/uv" run --locked --no-default-groups --group migrate alembic upgrade head
