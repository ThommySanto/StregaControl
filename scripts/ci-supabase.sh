#!/usr/bin/env bash
set -euo pipefail

if [[ "${GITHUB_ACTIONS:-}" != "true" || -z "${RUNNER_TEMP:-}" ]]; then
  echo "This script is intended only for an ephemeral GitHub Actions runner." >&2
  exit 1
fi

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$(mktemp -d "$RUNNER_TEMP/strega-supabase.XXXXXX")"
cd "$work"
cleanup() {
  supabase stop --no-backup >/dev/null 2>&1 || true
}
trap cleanup EXIT

supabase init
# The CLI output can contain local credentials. Keep it out of CI logs.
if ! supabase start >"$work/start.log" 2>&1; then
  echo "Local Supabase failed to start. Check runner Docker availability." >&2
  exit 1
fi

# Always connect to the local database created above.
export PGPASSWORD=postgres
unset PGHOST PGPORT PGDATABASE PGUSER PGSERVICE PGSERVICEFILE
db() {
  psql -X -v ON_ERROR_STOP=1 -q -h 127.0.0.1 -p 54322 -U postgres -d postgres "$@"
}
db -c "insert into auth.users(id,email,email_confirmed_at,is_anonymous) values ('11111111-1111-4111-8111-111111111111','ci-bootstrap@example.invalid',now(),false);"

for migration in "$repo"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$migration")"
  if [[ "$(basename "$migration")" == 0005_* ]]; then
    # Set the bootstrap admin inside the migration's own transaction.
    python3 - "$migration" "$work/bootstrap.sql" <<'PY'
import pathlib
import sys
source = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8-sig")
if source.count("\nbegin;") != 1:
    raise SystemExit("Unexpected bootstrap migration format")
source = source.replace("\nbegin;", "\nbegin;\nselect set_config('stregacontrol.admin_user_id','11111111-1111-4111-8111-111111111111',true);", 1)
pathlib.Path(sys.argv[2]).write_text(source, encoding="utf-8")
PY
    db -f "$work/bootstrap.sql"
  else
    db -f "$migration"
  fi
done

# Remove only the synthetic bootstrap user from this disposable database.
db -c "delete from auth.users where id='11111111-1111-4111-8111-111111111111';"
db -c "select set_config('stregacontrol.allow_test_fixtures','yes',false);" -f "$repo/supabase/tests/access.sql"
echo "Local migration and access checks passed."
