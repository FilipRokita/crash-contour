#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "Missing .env. Create it first with: cp .env.example .env" >&2
  exit 1
fi

ready_file=/var/lib/crash-contour/devcontainer-ready
if [[ -f "$ready_file" && -x /usr/lib/postgresql/17/bin/postgres &&
      -x .venv/bin/python && -x node_modules/.bin/next ]] &&
   command -v uv >/dev/null 2>&1; then
  exit 0
fi

# Record completion only after all dependencies are installed.
rm -f "$ready_file"
bash .devcontainer/db-setup.sh

# Keep the tool isolated from the base Python interpreter.
python -m venv /opt/crash-contour-tools
/opt/crash-contour-tools/bin/pip install --quiet 'uv==0.13.9'
ln -sf /opt/crash-contour-tools/bin/uv /usr/local/bin/uv
uv sync --locked --group dev
npm ci
install -D /dev/null "$ready_file"
