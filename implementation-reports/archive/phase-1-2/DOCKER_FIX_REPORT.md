# DOCKER FIX REPORT

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи: 2026-07-25 · Branch: `feat/phase-1-foundation`. Ҳамаи натиҷаҳо аз build/up/smoke-и **воқеӣ** гирифта шудаанд. Аудити пеш аз ислоҳ → [DOCKER_AUDIT_BEFORE_FIX.md](DOCKER_AUDIT_BEFORE_FIX.md); smoke → [DOCKER_SMOKE_TEST_REPORT.md](DOCKER_SMOKE_TEST_REPORT.md); амният → [DOCKER_SECURITY_REVIEW.md](DOCKER_SECURITY_REVIEW.md).

## 1. Сабаби аслии frontend Docker failure
`deps` stage танҳо root `package.json`+lock-ро copy карда `npm install` мекард — **workspace manifest-ҳо (`apps/*`, `packages/*`) дар image набуданд**, аз ин рӯ npm workspaces `@buildhub/*`-ро symlink намекард ва `next build` бо `Module not found: Can't resolve '@buildhub/auth'` меафтод. Илова бар ин `output: "standalone"` set нашуда буд ва `runner` path-ҳои нодуруст (`/app/.next`, `npm run start`) дошт — image ҳеҷ гоҳ бомуваффақият build нашуда буд.

**Ислоҳ:** ҳамаи workspace `package.json`-ҳо **пеш аз `npm ci`** copy мешаванд → npm symlink-ҳои `@buildhub/*`-ро месозад; баъд source copy ва `next build` бо `output: standalone` + `outputFileTracingRoot` (monorepo root). Runtime = `node apps/dashboard/server.js` (path-и воқеии standalone, тафтишшуда).

## 2. Кадом файлҳо тағйир ёфтанд
- **Нав:** `backend/Dockerfile`, `backend/.dockerignore`, `backend/docker-entrypoint.sh`, `frontend/Dockerfile`, `frontend/.dockerignore`, `.dockerignore` (root), `docker-compose.prod.yml`, `docker-compose.tools.yml`, `infrastructure/scripts/smoke.ps1`, `infrastructure/scripts/api-smoke.ps1`, `frontend/apps/dashboard/public/.gitkeep`.
- **Тағйир:** `docker-compose.yml` (пурра аз нав), `docker-compose.test.yml`, `.env.example`, `infrastructure/nginx/nginx.conf`, `frontend/apps/dashboard/next.config.js`, `frontend/package.json` (next 14.2.35 + postcss override), `backend/config/settings/test.py` (Postgres агар `DATABASE_URL`), `.github/workflows/ci.yml`.
- **Ҳазф (кӯчонида):** `infrastructure/docker/backend.Dockerfile`, `infrastructure/docker/frontend.Dockerfile`, `infrastructure/scripts/backend-entrypoint.sh`.

## 3. Dockerfile чӣ гуна ислоҳ шуд
- **Frontend:** multi-stage `deps → builder → runner`. deps = manifest-ҳо + `npm ci`; builder = source + `next build` (standalone) + build-arg `NEXT_PUBLIC_API_BASE_URL` (NEXT_PUBLIC дар build-time inline мешавад); runner = минималии standalone, non-root (`nextjs`).
- **Backend:** multi-stage `builder (venv) → runtime → test`. Runtime **бе compiler/build-essential** (ҳамаи wheel-ҳо binary). Non-root (`appuser` uid 10001). `ENTRYPOINT` дар image (bind mount нест). `test` stage dev deps-ро илова мекунад (барои docker-compose.test.yml).

## 4. Workspace dependency чӣ гуна ислоҳ шуд
Ҳамаи 10 workspace `package.json` пеш аз `npm ci` copy мешаванд; `next.config` `transpilePackages` + `outputFileTracingRoot`. Локалӣ тасдиқ: `npm run typecheck` (4 app) ✓, `npm run build` ✓; Docker: image build ✓.

## 5. Build context пеш ва баъд
| | Пеш | Баъд |
|---|---|---|
| Root context | **714 MB** (венв+node_modules+.next) | — (context-ҳои алоҳида) |
| Frontend transferred context | ~382 MB | **≈ 575 kB** |
| Backend transferred context | ~325 MB | **≈ чанд MB** (source-only) |

Сабаб: `.dockerignore` (backend/frontend/root) + context-ҳои per-service (`./backend`, `./frontend`).

## 6. Compose structure пеш ва баъд
- Пеш: як compose; ҳама `context: .`; production settings барои dev (SSL-redirect HTTP-ро мешикаст); порт-ҳо дар `0.0.0.0`; як network `bridge`; backend entrypoint bind-mount.
- Баъд: base = **dev (HTTP, local settings)**; `docker-compose.prod.yml` (production overrides), `docker-compose.tools.yml` (DB/Redis host ports), `docker-compose.test.yml` (Postgres-backed tests). YAML anchor `x-backend` → як image (`buildhub-backend:local`) барои backend/worker/beat. Ҳамаи 4 config **valid**.

## 7. Network/volume/port strategy
- **Networks:** `internal` (`internal: true` — Postgres/Redis/MinIO-init; бе internet/host), `public` (backend/frontend/nginx/minio/mailpit). Тасдиқ: `buildhub_internal internal=true`, `buildhub_public internal=false`.
- **Volumes:** named `postgres_data`, `redis_data`, `minio_data` (нигоҳ дошта шуданд; ҳеҷ `down -v` рӯи стеки асосӣ).
- **Ports:** ҳама `127.0.0.1:${BUILDHUB_*_PORT}` — backend 8001, frontend 3001, nginx 8081, minio 9002/9003, mailpit 8026/1026. Postgres/Redis **host-ба expose нашудаанд**. Ҳеҷ `0.0.0.0` binding. Ҳама configurable → бе conflict бо project-ҳои дигар.

## 8. Backend image optimization
Multi-stage: build-essential/compiler дар runtime **нест**; venh аз builder copy; non-root; `PYTHONDONTWRITEBYTECODE/UNBUFFERED`; TZ=Asia/Dushanbe. Андоза: **656 MB** (Python-slim + venv-и channels/celery/boto3/cryptography + app). backend/worker/beat як image.

## 9. Frontend image optimization
Standalone runtime, non-root, `NODE_ENV=production`, `NEXT_TELEMETRY_DISABLED=1`, танҳо traced `node_modules` + `.next/standalone`+`static`. Андоза: **223 MB**.

## 10. Security fix-ҳо
`127.0.0.1`-only порт-ҳо; Postgres/Redis бе host exposure; `internal: true` барои datastore-ҳо; non-root ҳарду image; runtime бе compiler; секрет дар image bake намешавад (`.dockerignore` `.env`); nginx security headers; MinIO bucket **private**; dev/prod ҷудо (prod = secure cookies/HSTS/no host DB). Тафсил → [DOCKER_SECURITY_REVIEW.md](DOCKER_SECURITY_REVIEW.md).

## 11. npm audit натиҷа
- Пеш: 21 (1 critical, 17 high, 3 moderate) — аксар dev.
- **Production (`--omit=dev`):** 2 high → **Next DoS** (GHSA-mwv6/GHSA-5j59) бо bump ба **next 14.2.35** (non-breaking) ислоҳ шуд; боқӣ **1 high = postcss@8.4.31 bundled дар Next 14** (танҳо build-time; runtime-и standalone онро иҷро намекунад). Ислоҳи пурра next@16-и breaking мехоҳад → **deferred ва documented**. `npm audit fix --force` истифода нашуд.
- Frontend баъди bump: vitest 5 ✓, typecheck ✓, lint ✓, build ✓.

## 12. Docker build натиҷа
`docker compose build` → **PASS** (`buildhub-backend:local`, `buildhub-frontend:local` Built). Frontend context 575 kB, image 223 MB; backend image 656 MB.

## 13. Docker up натиҷа
`docker compose up -d` → **PASS**. Тартиби migration: postgres healthy → backend (migrate+seed) healthy → celery/nginx. Ҳеҷ crash loop.

## 14. Service health status
9/9 running; **healthy:** postgres, redis, backend, celery-worker, frontend-dashboard, mailpit, nginx; celery-beat running (бе healthcheck); minio running + `minio-init` "bucket ready" (private).

## 15. PostgreSQL migration/test натиҷа
Дар container: `check` (no issues), `makemigrations --check` (No changes), `migrate` (OK), `seed_foundation --demo` (25 perms, 17 roles, demo tenant), `spectacular --validate` (exit 0). Стеки `docker-compose.test.yml` (Postgres): ruff clean, migrations clean, **57 passed** (5.46s).

## 16. API smoke натиҷа
`api-smoke.ps1`: login (demo owner) → select-company (Demo Construction LLC) → me (25 perms) → branches (1) → notifications (0) → audit (2). **PASS**. Token-ҳо log нашуданд.

## 17. Celery smoke натиҷа
`health_check_task.delay()` → worker → result `ok`. Broker→worker→result-backend кор мекунад. **PASS**.

## 18. MinIO smoke натиҷа
Backend boto3 `put/get/delete` (internal endpoint `minio:9000`) → read-back `hello-buildhub`, cleanup ok. **PASS**.

## 19. WebSocket smoke натиҷа
Anonymous handshake ба `ws://127.0.0.1:8081/ws/notifications/` (аз nginx) → **rejected**. nginx WS upgrade + Channels auth кор мекунанд. **PASS**.

## 20. Restart/recovery натиҷа
`docker compose restart redis postgres backend celery-worker` → backend ~7s healthy; `ready`=200 (DB+Redis reconnect); demo login OK (data persisted; volume-ҳо даст нахӯрданд). **PASS**.

## 21. Git commit hash-ҳо
Ниг. §пас аз commit (дар terminal summary). Commit-ҳо дар `feat/phase-1-foundation`, бе `Co-Authored-By`.

## 22. Remaining risks
- **postcss high (build-time)** дар Next 14 — deferred (Next 16 breaking).
- Presigned MinIO URL host = `minio:9000` (internal) → browser-и host бе public endpoint override download карда наметавонад (Phase-2 enhancement; server-side smoke кор мекунад).
- Backend image 656 MB — метавон боз slim кард (масалан жудо кардани `qrcode`/dev-only extras).
- Celery Beat schedule дар `/tmp` (ephemeral) — барои dev кофӣ; prod-да django-celery-beat тавсия.
- mypy advisory (аз Phase 1).

## 23. Оё Phase 1 Docker acceptance пурра иҷро шуд
**Ҳа (аз рӯи меъёрҳои §28).** Frontend workspace resolve + `npm ci` clean + build (local & Docker) + container healthy + login 200; backend image build + non-root + migrations + health live/ready + Postgres-backed tests + OpenAPI validate; compose config valid + unique project name + no container_name conflict + no DB/Redis public exposure + configurable 127.0.0.1 ports + separate volumes + correct networks + services healthy + no restart loop; Celery/MinIO/nginx/WS smoke green; no secrets; prod Critical vulns resolved (Next), боқимонда documented.

## 24. Оё Phase 2-ро оғоз кардан мумкин аст
**Ҳа.** Docker stack воқеан runnable ва тестшуда аст (dev up + Postgres tests + smoke). Foundation барои модулҳои бизнеси Phase 2 тайёр.
