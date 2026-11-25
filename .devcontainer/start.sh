#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "Missing .env. Create it first with: cp .env.example .env" >&2
  exit 1
fi

bash .devcontainer/db-start.sh
npm run db:migrate
