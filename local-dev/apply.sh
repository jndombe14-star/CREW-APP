#!/usr/bin/env bash
# Builds the local database "crew_local" from the real migrations (see local-dev/README.md).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
DB=crew_local
PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"

dropdb --if-exists --force "$DB"
createdb "$DB"
$PSQL -f local-dev/shim.sql

mkdir -p local-dev/.build
for f in supabase/migrations/*.sql; do
  b=$(basename "$f")
  # Strip only what the shim replaces: PostGIS/pg_net extensions, typmods and GiST index.
  sed -E \
    -e '/create extension if not exists (postgis|pg_net)/Id' \
    -e 's/geography\([[:space:]]*point[[:space:]]*,[[:space:]]*4326[[:space:]]*\)/geography/Ig' \
    -e '/using gist/Id' \
    "$f" > "local-dev/.build/$b"
  echo "→ $b"
  $PSQL -f "local-dev/.build/$b"
done

echo "OK: $DB ready"
