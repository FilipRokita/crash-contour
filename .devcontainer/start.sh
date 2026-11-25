#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

bash .devcontainer/db-start.sh
npm run db:migrate
