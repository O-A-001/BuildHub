# BuildHub — Docker Architecture (контейнерҳо)

> Тавсифи контейнерҳои BuildHub ва compose-и муҳити dev. Топологияи умумии runtime
> дар [04-architecture/container-architecture.md](../04-architecture/container-architecture.md);
> ин файл ба **қабати Docker/compose** тамаркуз мекунад.

Файлҳои ҳамсоя:
- [environments.md](./environments.md) — тафовути муҳитҳо ва config.
- [deployment.md](./deployment.md) — deploy, migration, TLS, rollback.
- [04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md) — Channels/ASGI/WebSocket.
- [04-architecture/background-jobs.md](../04-architecture/background-jobs.md) — Celery worker/beat.

---

## 1. Purpose

BuildHub як **modular monolith** аст (Django app-ҳо=domain, [04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md)),
вале дар runtime ба чанд **process type** тақсим мешавад, ки ҳар кадом дар контейнери алоҳида кор мекунад:
web (HTTP/WSGI), asgi (WebSocket), worker (Celery), beat (scheduler). Мақсади ин файл:
муайян кардани ҳар контейнер, масъулият, image ва compose-и dev.

**Муҳим:** ҳама контейнерҳои application аз **як codebase / як image** сохта мешаванд; фарқ фақат
дар **command**-и оғоз. Ин dependency-и версияро як хел нигоҳ медорад.

## 2. Scope

Дар доира: рӯйхати контейнерҳо, масъулият, порт, healthcheck, тартиби вобастагӣ, `docker-compose` dev.
Берун аз доира: Kubernetes manifest / orchestration-и prod → **Open Question OQ-INFRA-05** ([OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

## 3. Containers (контейнерҳо)

| Контейнер | Роль | Command (тавзеҳ) | Порт (дохилӣ) | Аз чӣ image |
|---|---|---|---|---|
| `nginx` | reverse proxy, TLS termination (prod), static/media serve | nginx | 80/443 | nginx:alpine |
| `web` | HTTP API (DRF) — sync | `gunicorn` бо `uvicorn.workers.UvicornWorker` | 8000 | app image |
| `asgi` | WebSocket / realtime (Channels) | `uvicorn config.asgi:application` | 8001 | app image |
| `worker` | Celery worker — таскҳои async | `celery -A config worker` | — | app image |
| `beat` | Celery Beat — таскҳои ҷадвалӣ | `celery -A config beat` | — | app image |
| `postgres` | пойгоҳи асосӣ (shared DB/schema) | postgres | 5432 | postgres:16 |
| `redis` | cache + broker + Channels layer | redis | 6379 | redis:7 |
| `minio` | S3-мувофиқ object storage (файлҳо) | minio server | 9000/9001 | minio |

Эзоҳҳо:

- **web (gunicorn + uvicorn worker):** барои HTTP API истифода мешавад. Gunicorn process manager,
  uvicorn worker ба ASGI (Django async-capable) имкон медиҳад. Танҳо HTTP; WebSocket ба `asgi` меравад.
  > **Rationale:** gunicorn management + uvicorn ASGI = ҳам stability ҳам async.
  > **Trade-off:** ду абзор ба ҷои як. **Alternative:** uvicorn танҳо (камтар process control) — рад.

- **asgi:** WebSocket-ҳои Channels (нотификатсия, chessboard realtime — [04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md)).
  Ҷудо аз `web` то бори long-lived connection ба HTTP throughput таъсир нарасонад.

- **worker & beat:** Celery ([04-architecture/background-jobs.md](../04-architecture/background-jobs.md)).
  Beat **фақат як нусха** (singleton) — вагарна task дубора иҷро мешавад. Worker scalable.

- **postgres:** shared DB + shared schema, ҳар сатр `company_id` ([04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).
  Дар prod → managed Postgres (нигаред [environments.md](./environments.md)), контейнер фақат барои dev.

- **redis:** се вазифа — cache ([04-architecture/caching.md](../04-architecture/caching.md)),
  Celery broker, Channels layer. Дар prod persistence фаъол.

- **minio:** private bucket + signed URL, authorization ПЕШ аз signing ([04-architecture/file-storage.md](../04-architecture/file-storage.md)).
  Дар prod → S3 ё MinIO managed.

## 4. Топология (диаграмма)

```mermaid
flowchart LR
  client([Browser / Portal / API client]) --> cf[Cloudflare]
  cf --> nginx
  nginx -->|/api HTTP| web[web: gunicorn+uvicorn]
  nginx -->|/ws WebSocket| asgi[asgi: uvicorn Channels]
  nginx -->|/static /media| static[(static/media)]
  web --> pg[(postgres)]
  web --> redis[(redis)]
  asgi --> redis
  web -->|enqueue| redis
  worker[worker: celery] --> redis
  worker --> pg
  beat[beat: celery beat] --> redis
  web --> minio[(minio/S3)]
  worker --> minio
```

## 5. Image build (тавзеҳ)

- **Як `Dockerfile`** (multi-stage): stage-1 build (deps, `pip install`), stage-2 runtime slim.
- Ҳама application контейнерҳо (`web`, `asgi`, `worker`, `beat`) аз **ҳамон image**, фарқ дар `command`.
- Non-root user дар runtime (амният).
- `collectstatic` дар build-time ё entrypoint (нигаред [deployment.md](./deployment.md) § static/media).

```
# Dockerfile (тавзеҳ, на пурра)
FROM python:3.12-slim AS build
# deps + pip install -r requirements.txt
FROM python:3.12-slim AS runtime
COPY --from=build ...
USER app
ENTRYPOINT ["/entrypoint.sh"]   # migrate-check, collectstatic, sipas command
```

## 6. docker-compose (dev) — сохтори кӯтоҳ

```yaml
# docker-compose.yml (dev) — тавзеҳ, арзишҳо аз .env.local
services:
  postgres:
    image: postgres:16
    environment: [POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD]
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck: {test: ["CMD","pg_isready","-U","$POSTGRES_USER"], interval: 5s}

  redis:
    image: redis:7
    healthcheck: {test: ["CMD","redis-cli","ping"], interval: 5s}

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment: [MINIO_ROOT_USER, MINIO_ROOT_PASSWORD]
    volumes: [miniodata:/data]

  web:
    build: .
    command: gunicorn config.asgi:application -k uvicorn.workers.UvicornWorker -b 0.0.0.0:8000
    env_file: .env.local
    depends_on:
      postgres: {condition: service_healthy}
      redis: {condition: service_healthy}
    ports: ["8000:8000"]

  asgi:
    build: .
    command: uvicorn config.asgi:application --host 0.0.0.0 --port 8001
    env_file: .env.local
    depends_on: [redis, postgres]

  worker:
    build: .
    command: celery -A config worker -l info
    env_file: .env.local
    depends_on: [redis, postgres]

  beat:
    build: .
    command: celery -A config beat -l info
    env_file: .env.local
    depends_on: [redis]

  nginx:
    image: nginx:alpine
    volumes: [./nginx/dev.conf:/etc/nginx/conf.d/default.conf:ro]
    ports: ["80:80"]
    depends_on: [web, asgi]

volumes: {pgdata: {}, miniodata: {}}
```

> **Эзоҳ (dev):** дар dev метавон `web`-ро бо ҳамон ASGI worker истифода бурд ё ба runserver
> иваз кард барои hot-reload. Frontend monorepo (Next.js apps) одатан ҷудо (`pnpm dev`), на дар
> ин compose — [09-frontend](../09-frontend/).

## 7. Тартиби вобастагӣ (startup order)

`postgres`, `redis`, `minio` → healthy → баъд `web`/`asgi`/`worker`/`beat` → баъд `nginx`.
`depends_on` бо `condition: service_healthy` дар dev; дар prod (orchestrator) readiness probe.

## 8. Edge cases / Failure

| Ҳолат | Оқибат | Митигатсия |
|---|---|---|
| Ду нусхаи `beat` | task-ҳо дубора | beat singleton; leader lock |
| `web` пеш аз postgres healthy | crash-loop | healthcheck + depends_on condition |
| MinIO volume гум | файлҳо нест | dev-only; prod = managed + backup |
| Redis reset | cache + queue гум | cache regen; task idempotent ([06-api/idempotency.md](../06-api/idempotency.md)) |
| Image drift байни контейнерҳо | рафтори ноусувор | як image барои ҳама app контейнер |

## 9. Security

- Ҳама контейнери app non-root.
- Postgres/Redis/MinIO **порт-ро ба берун publish намекунанд** дар prod (фақат шабакаи дохилӣ).
- Секретҳо аз `env_file`/secret store, на дар image.
- MinIO private bucket, дастрасӣ фақат тавассути signed URL ([08-security/file-security.md](../08-security/file-security.md)).

## 10. Performance

- `web`: worker count ≈ CPU-based (gunicorn `--workers`).
- `asgi`/`worker` мустақилона scale мешаванд (нигаред [04-architecture/scalability.md](../04-architecture/scalability.md)).
- Redis як instance дар dev; prod = managed бо persistence.

## 11. Open Questions

- **OQ-INFRA-05** — Orchestration-и prod: Docker Compose (single host) vs Kubernetes vs ECS?
- **OQ-INFRA-06** — MinIO self-host vs S3 managed дар prod.
- **OQ-INFRA-07** — Registry барои image (Docker Hub / GHCR / cloud registry).

## 12. Acceptance criteria

- [ ] Ҳар process type (web/asgi/worker/beat) контейнери алоҳида, як image.
- [ ] `docker-compose up` муҳити dev-и пурраро (postgres, redis, minio, app, nginx) боло мекунад.
- [ ] Healthcheck барои postgres/redis; startup order дуруст.
- [ ] Beat singleton.
- [ ] Порт-ҳои backing service дар prod public не.
