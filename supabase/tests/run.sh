#!/usr/bin/env bash
# TEST ONLY: apply stubs + migrations to a throwaway local PostgreSQL DB and run the behaviour tests.
# Usage: PGUSER=postgres ./supabase/tests/run.sh   (needs psql + a local superuser)
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB="${TEST_DB:-vct_supabase_test}"
PSQL=(psql -X -v ON_ERROR_STOP=1 -q)

dropdb --if-exists "$DB"
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/stubs.sql"
for f in "$DIR"/migrations/*.sql; do
  echo "applying $(basename "$f")"
  "${PSQL[@]}" -d "$DB" -f "$f"
done
# Migrations must be re-runnable for the storage part at least; check 0004 idempotency.
"${PSQL[@]}" -d "$DB" -f "$DIR/migrations/0004_storage.sql"
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/rls_test.sql"
dropdb "$DB"
