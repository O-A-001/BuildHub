#!/usr/bin/env bash
# Backend entrypoint. Deterministic, idempotent, no infinite waits.
#
# Env flags:
#   RUN_MIGRATIONS=1   run `migrate` before starting (backend service only; workers set 0)
#   SEED_ON_START=1    run idempotent `seed_foundation` (permissions/roles only; never --demo)
#   COLLECTSTATIC=1    run `collectstatic --noinput` (production/static-serving setups)
#   DB_WAIT_RETRIES=60 max DB connection attempts (2s apart) before failing
set -euo pipefail

RUN_MIGRATIONS="${RUN_MIGRATIONS:-0}"
SEED_ON_START="${SEED_ON_START:-0}"
COLLECTSTATIC="${COLLECTSTATIC:-0}"
DB_WAIT_RETRIES="${DB_WAIT_RETRIES:-60}"

echo "[entrypoint] waiting for database (max ${DB_WAIT_RETRIES} attempts)..."
python - "$DB_WAIT_RETRIES" <<'PY'
import os, sys, time
import psycopg
url = os.environ.get("DATABASE_URL", "")
retries = int(sys.argv[1])
if not url:
    print("[entrypoint] no DATABASE_URL set; skipping DB wait")
    sys.exit(0)
for attempt in range(1, retries + 1):
    try:
        psycopg.connect(url, connect_timeout=3).close()
        print(f"[entrypoint] database is up (attempt {attempt})")
        sys.exit(0)
    except Exception as exc:  # noqa: BLE001
        print(f"[entrypoint] db not ready ({attempt}/{retries}): {exc}")
        time.sleep(2)
print("[entrypoint] database never became ready", file=sys.stderr)
sys.exit(1)
PY

if [ "$RUN_MIGRATIONS" = "1" ]; then
  echo "[entrypoint] applying migrations..."
  python manage.py migrate --noinput
fi

if [ "$SEED_ON_START" = "1" ]; then
  echo "[entrypoint] seeding foundation (idempotent, no demo)..."
  python manage.py seed_foundation || echo "[entrypoint] seed skipped/failed (non-fatal)"
fi

if [ "$COLLECTSTATIC" = "1" ]; then
  echo "[entrypoint] collecting static..."
  python manage.py collectstatic --noinput
fi

echo "[entrypoint] exec: $*"
exec "$@"
