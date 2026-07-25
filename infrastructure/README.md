# BuildHub Infrastructure

## Contents

```
docker/
  backend.Dockerfile     Django/DRF/Channels/Celery image (daphne ASGI)
  frontend.Dockerfile    Next.js dashboard (multi-stage build)
nginx/
  nginx.conf             dev reverse proxy: / -> frontend, /api -> backend, /ws -> backend (WS upgrade)
scripts/
  backend-entrypoint.sh  wait-for-db -> migrate -> seed -> serve
  dev.ps1                Windows PowerShell developer commands
```

## Compose

- `docker-compose.yml` — full dev stack: postgres, redis, minio, minio-init, mailpit, backend,
  celery-worker, celery-beat, frontend-dashboard, nginx. Health checks on postgres/redis/minio/backend.
- `docker-compose.test.yml` — throwaway Postgres + runs ruff/format/migration-check/pytest.

Validate without starting:

```bash
cp .env.example .env
docker compose config >/dev/null && echo OK
docker compose -f docker-compose.test.yml config >/dev/null && echo OK
```

## Environments

`local` / `development` / `staging` / `production` differ only by env vars (`.env`) and the
`DJANGO_SETTINGS_MODULE`. Secrets never live in the repo (see `.gitignore`, `.env.example`).
Production settings fail fast if required secrets are missing and force secure cookies/HSTS and
`TENANT_HEADER_TRUSTED=False`.
