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

# Second run on a fresh DB: the SQL the Next.js server code (web/) relies on.
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/stubs.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -f "$DIR/migrations/0005_moderation.sql"   # re-runnable (setup-0005.sql)
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/server_sql_test.sql"
dropdb "$DB"

# Third run: LIVE (0007) — re-runnable migration, seed-live.sql, grants / RLS, Realtime publication.
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/stubs.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/live_test.sql"
dropdb "$DB"

# Fourth run: community stats (0009) — re-runnable migration, ranking privacy (view), RLS / grants.
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/stubs.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/community_test.sql"
dropdb "$DB"

# Fifth run: site settings (0010) — re-runnable migration, public read / admin-only write.
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/stubs.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -f "$DIR/tests/site_settings_test.sql"
dropdb "$DB"
