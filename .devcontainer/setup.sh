#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# GDAL provides ogr2ogr for converting the traffic spreadsheets.
if [[ $(dpkg-query -W -f='${db:Status-Status}' postgresql-17 2>/dev/null) != installed ||
      $(dpkg-query -W -f='${db:Status-Status}' gdal-bin 2>/dev/null) != installed ]]; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql-17 gdal-bin
fi

bash .devcontainer/db-setup.sh

# Keep the tool isolated from the base Python interpreter.
python -m venv /opt/crash-contour-tools
/opt/crash-contour-tools/bin/pip install --quiet 'uv==0.13.9'
ln -sf /opt/crash-contour-tools/bin/uv /usr/local/bin/uv
uv sync --locked --group dev
npm ci
