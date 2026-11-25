#!/usr/bin/env bash
set -euo pipefail

if ! pg_ctlcluster 17 main status >/dev/null 2>&1; then
  pg_ctlcluster 17 main start
fi
