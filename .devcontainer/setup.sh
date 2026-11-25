#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "Missing .env. Create it first with: cp .env.example .env" >&2
  exit 1
fi

bash .devcontainer/db-setup.sh

# Keep the tool isolated from the Python interpreter managed by the feature.
python -m venv /opt/crash-contour-tools
/opt/crash-contour-tools/bin/pip install --quiet 'uv==0.13.9'
ln -sf /opt/crash-contour-tools/bin/uv /usr/local/bin/uv
uv sync --locked --group dev
npm ci
