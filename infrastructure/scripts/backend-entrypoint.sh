#!/usr/bin/env bash
# Backend web entrypoint: wait for DB, migrate, seed, then serve ASGI (HTTP+WS).
set -euo pipefail

echo "[entrypoint] waiting for database..."
python - <<'PY'
import os, time
import psycopg
url = os.environ.get("DATABASE_URL", "")
for attempt in range(60):
    try:
        psycopg.connect(url, connect_timeout=3).close()
        print("[entrypoint] database is up")
        break
    except Exception as exc:
        print(f"[entrypoint] db not ready ({attempt}): {exc}")
        time.sleep(2)
else:
    raise SystemExit("database never became ready")
PY

echo "[entrypoint] applying migrations..."
python manage.py migrate --noinput

echo "[entrypoint] seeding foundation (idempotent)..."
python manage.py seed_foundation || echo "[entrypoint] seed skipped/failed (non-fatal)"

echo "[entrypoint] starting: $*"
exec "$@"
