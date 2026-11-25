#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

bash .devcontainer/setup.sh
bash .devcontainer/db-start.sh
npm run db:migrate
