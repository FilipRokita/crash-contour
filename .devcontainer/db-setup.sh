#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Debian trixie ships PostgreSQL 17. The cluster lives in the container.
if [[ $(dpkg-query -W -f='${Status}' postgresql-17 2>/dev/null || true) != "install ok installed" ]]; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql-17
fi

# Match .env.example and the optional host-side Compose port.
cluster_port=$(pg_lsclusters -h | awk '$1 == 17 && $2 == "main" {print $3}')
if [[ -z "$cluster_port" ]]; then
  pg_createcluster --port=55432 17 main
elif [[ "$cluster_port" != 55432 ]]; then
  if pg_ctlcluster 17 main status >/dev/null 2>&1; then
    pg_ctlcluster 17 main stop
  fi
  pg_conftool 17 main set port 55432
fi
bash .devcontainer/db-start.sh

if [[ $(runuser -u postgres -- psql -p 55432 -tAc   "SELECT 1 FROM pg_roles WHERE rolname = 'crash_contour'") != 1 ]]; then
  runuser -u postgres -- psql -p 55432 -v ON_ERROR_STOP=1     -c "CREATE ROLE crash_contour LOGIN PASSWORD 'crash_contour';"
fi

for database in crash_contour crash_contour_test; do
  if [[ $(runuser -u postgres -- psql -p 55432 -tAc     "SELECT 1 FROM pg_database WHERE datname = '$database'") != 1 ]]; then
    runuser -u postgres -- createdb -p 55432 -O crash_contour "$database"
  fi
done
