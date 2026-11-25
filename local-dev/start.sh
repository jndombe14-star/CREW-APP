#!/usr/bin/env bash
# Starts the local backend (PostgREST + gateway). Add --reset to rebuild the DB from the migrations first.
cd "$(dirname "$0")/.."
pkill -f "postgrest local-dev" 2>/dev/null; pkill -f "local-dev/gateway.mjs" 2>/dev/null; sleep 1
[ "${1:-}" = "--reset" ] && ./local-dev/apply.sh
nohup postgrest local-dev/postgrest.conf > local-dev/.postgrest.log 2>&1 &
nohup node local-dev/gateway.mjs > local-dev/.gateway.log 2>&1 &
sleep 2; curl -s localhost:54321/health && echo " backend up on :54321"
