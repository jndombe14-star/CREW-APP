#!/usr/bin/env bash
# Rebuilds the local DB from migrations, seeds demo data, restarts the backend, runs the API e2e.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
./local-dev/start.sh --reset 2>&1 | grep -v NOTICE | tail -2
psql -X -q -d crew_local -f local-dev/seed-demo.sql 2>&1 | grep -v NOTICE || true
node local-dev/e2e-api.mjs
