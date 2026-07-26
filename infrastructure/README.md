# BuildHub Infrastructure

## Contents

```
nginx/
  nginx.conf             dev reverse proxy: / -> frontend, /api -> backend, /ws -> backend (WS upgrade),
                         /healthz (nginx health), security headers
scripts/
  dev.ps1                Windows PowerShell developer commands
  smoke.ps1              HTTP smoke test (reads host ports from .env)
  api-smoke.ps1          auth/API smoke (needs `seed_foundation --demo`; never logs tokens)
```

Dockerfiles live next to their build context (smallest context + own `.dockerignore`):
`backend/Dockerfile` (+ `backend/docker-entrypoint.sh`) and `frontend/Dockerfile`.

## Compose files

- `docker-compose.yml` — **base = local development** (HTTP, `config.settings.local`, Mailpit).
  Services: postgres, redis, minio, minio-init, mailpit, backend, celery-worker, celery-beat,
  frontend-dashboard, nginx. Backend image is shared by backend/worker/beat via a YAML anchor.
- `docker-compose.prod.yml` — production overrides (`config.settings.production`, COLLECTSTATIC,
  no host DB/MinIO/mailpit ports, `restart: always`). Requires real secrets + TLS at the edge.
- `docker-compose.tools.yml` — optional host exposure of Postgres/Redis for local DB tooling.
- `docker-compose.test.yml` — isolated Postgres-backed test stack (ruff + migration check + pytest).

```bash
docker compose up -d --build                                   # dev
docker compose -f docker-compose.yml -f docker-compose.prod.yml config   # prod (structure)
docker compose -f docker-compose.yml -f docker-compose.tools.yml up -d   # + DB/Redis host ports
docker compose -f docker-compose.test.yml up --build --exit-code-from backend-test
```

## Networking, ports, volumes

- **Networks:** `internal` (`internal: true` — Postgres/Redis/MinIO-init; no host/internet) and
  `public` (backend/frontend/nginx/minio/mailpit).
- **Host ports** bind `127.0.0.1` and are configurable via `.env`
  (`BUILDHUB_BACKEND_PORT=8001`, `FRONTEND=3001`, `NGINX=8081`, `MINIO_API=9002`,
  `MINIO_CONSOLE=9003`, `MAILPIT_UI=8026`, `MAILPIT_SMTP=1026`). Postgres/Redis are **not**
  exposed (use `docker-compose.tools.yml`). No fixed `container_name` — no cross-project clash.
- **Volumes:** named `postgres_data`, `redis_data`, `minio_data` (never `down -v` the base stack).

## Environments

`local` / `staging` / `production` differ by env (`.env`) + `DJANGO_SETTINGS_MODULE`. Secrets never
live in the repo (`.dockerignore` excludes `.env`; `.env.example` is placeholders). `production.py`
fails fast on dev/missing secrets and forces HSTS/secure cookies + `TENANT_HEADER_TRUSTED=False`.

Validation/security details:
[../implementation-reports/PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md](../implementation-reports/PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md) ва
[../implementation-reports/PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md](../implementation-reports/PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md).

Ҳисоботҳои таърихии Docker (аудити пеш аз ислоҳ, андозаи image, асосноккунии
контролҳои ба таъхир гузошташуда) дар
[../implementation-reports/archive/phase-1-2/](../implementation-reports/archive/phase-1-2/).
