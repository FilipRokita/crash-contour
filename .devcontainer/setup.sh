#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Debian trixie ships PostgreSQL 17.
if [[ $(dpkg-query -W -f='${Status}' postgresql-17 2>/dev/null || true) != "install ok installed" ]]; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql-17
fi

bash .devcontainer/db-setup.sh

# Keep the tool isolated from the base Python interpreter.
python -m venv /opt/crash-contour-tools
/opt/crash-contour-tools/bin/pip install --quiet 'uv==0.13.9'
ln -sf /opt/crash-contour-tools/bin/uv /usr/local/bin/uv
uv sync --locked --group dev
npm ci
