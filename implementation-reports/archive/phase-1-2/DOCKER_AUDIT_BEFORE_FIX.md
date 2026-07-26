# DOCKER AUDIT — BEFORE FIX

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи: 2026-07-25 · Branch: `feat/phase-1-foundation`. Ҳолати Docker пеш аз ислоҳ (аудити воқеӣ аз файлҳо ва `du`/`docker`).

## 1. Service-ҳои мавҷуда (docker-compose.yml)
postgres, redis, minio, minio-init, mailpit, backend, celery-worker, celery-beat, frontend-dashboard, nginx. Project name = `buildhub`. `container_name` дар ҳеҷ ҷо set нашуда (хуб — auto-prefix).

## 2. Dockerfile-ҳо
- `infrastructure/docker/backend.Dockerfile` — **single-stage**; `build-essential`+`libpq-dev`+`curl` дар image-и ниҳоӣ мемонанд (bloat + security surface). `pip install` бе cache mount. non-root (appuser) ✓.
- `infrastructure/docker/frontend.Dockerfile` — **вайрон**: `deps` танҳо root `package.json`+lock-ро copy карда `npm install` мекунад → workspace manifest-ҳо (`apps/*`, `packages/*`) нестанд → `@buildhub/*` link намешаванд. `runner` `/app/.next` ва `npm run start`-ро истифода мебарад, ки бо monorepo path-ҳои воқеӣ (`apps/dashboard/.next`) мувофиқ нест. Ҳеҷ гоҳ бомуваффақият build нашудааст.

## 3. Хатогии маълуми frontend (root cause)
`Module not found: Can't resolve '@buildhub/auth' / '@buildhub/api-client'` (ва ҳамаи `@buildhub/*`).
**Сабаб:** deps stage workspace `package.json`-ҳоро пеш аз install copy намекунад; аз ин рӯ npm workspaces `@buildhub/*`-ро symlink намекунад. `transpilePackages` дар next.config ҳаст (дуруст), вале маҳз manifest-ҳои workspace дар image набуданд. `output: "standalone"` set нашуда → runner path-ҳо нодурустанд.

## 4. Build context
**`.dockerignore` вуҷуд надорад** (root/backend/frontend — ҳеҷ). Context (root) = **714 MB**:
- `frontend/` 382 MB (node_modules + .next),
- `backend/` 325 MB (.venv),
- `archi/` 5 MB (docs).
Ҳарду build `context: .` истифода мебаранд → тамоми 714 MB ба daemon фиристода мешавад.

## 5. Network-ҳо
Танҳо як network: `internal` (driver bridge, **на** `internal: true`). Ҷудокунии public/internal нест.

## 6. Volume-ҳо
`postgres_data`, `redis_data`, `minio_data` (named) ✓. Backend entrypoint аз host bind mount мешавад (`./infrastructure/scripts`).

## 7. Port mapping (мушкил)
Ҳама дар `0.0.0.0`:
- backend `8000:8000`, frontend `3000:3000`, nginx `8080:80`, minio `9000:9000`+`9001:9001`, mailpit `8025`+`1025`.
- Postgres/Redis host-ба expose нашудаанд ✓.
- **Configurable нест** → бо project-и дигар дар як ПК conflict мекунад. `127.0.0.1` bind нашудаанд.

## 8. Healthcheck-ҳо
- postgres `pg_isready` ✓, redis `redis-cli ping` ✓.
- minio `curl -f .../health/live` — **шубҳанок** (minio image `curl` надорад).
- backend `curl -f .../health/live/` — **вайрон эҳтимол**: runtime image `curl` дорад (дар build насб шуд), вале беҳтараш python-based.
- frontend — **healthcheck нест**.
- celery-worker/beat — healthcheck нест.

## 9. Dependency chain
backend `depends_on` postgres/redis/minio (healthy) ✓. celery-worker/beat `depends_on` postgres/redis (healthy) — вале **на** backend → эҳтимоли race бо migrations. frontend `depends_on` backend (бе condition). nginx `depends_on` backend+frontend.

## 10. Settings mismatch (муҳим)
Compose ба ҳар се backend-сервис `DJANGO_SETTINGS_MODULE=config.settings.production` медиҳад. `production.py`:
- `SECURE_SSL_REDIRECT=True` (default) → HTTP-и локалӣ 301 мекунад → healthcheck/nginx/API аз HTTP мешикананд.
- fail-fast барои secret-ҳо — `.env`-и dev метавонад рад шавад.
Ин барои стеки локалии dev нодуруст аст.

## 11. Backend entrypoint
`set -euo pipefail` ✓, wait-for-db бо timeout ✓, migrate ✓, `seed_foundation` (бе `--demo`, idempotent) ✓. Вале аз host bind mount (fragile) ва ҳар restart seed мекунад. Migration masъулият танҳо дар backend (worker/beat entrypoint надоранд) — вале race имконпазир.

## 12. Frontend workspace structure (тафтиш)
- root `frontend/package.json` — workspaces `apps/*`, `packages/*` ✓.
- ҳар app/package `package.json` дорад ✓; name-ҳо (`@buildhub/*`) ба import-ҳо мувофиқ ✓.
- dashboard `dependencies` ҳамаи `@buildhub/*`-ро эълон мекунад ✓.
- `package-lock.json` мавҷуд (workspace-aware) ✓.
- next.config `transpilePackages` ✓, вале `output: standalone`/`outputFileTracingRoot` нест.
Яъне манбаъ дуруст аст; танҳо **Dockerfile** manifest-ҳоро дуруст copy намекунад.

## 13. Security issue-ҳо (Docker)
- Build context секрет надорад (хуб), вале `.env` агар context-да бошад → бо `.dockerignore` бояд истисно шавад.
- Backend runtime дар image compiler-ҳо дорад (attack surface).
- Ҳама port дар `0.0.0.0` (LAN-exposure дар dev).
- minio API (`9000`) host-ба expose шуда.
- production settings дар compose бо secret-и dev.

## 14. npm audit (гузоришшуда)
Логи қаблӣ: 14 vulnerability (10 high, 3 moderate, 1 critical) — бояд воқеан `npm audit` карда, prod vs dev ва Next.js/eslint version тафтиш шавад.

## 15. Production vs development concern-ҳо
- Як compose-и омехта; dev/prod ҷудо нест.
- Mailpit дар profile-и prod набояд бошад.
- DB/Redis host exposure барои prod хатарнок.
- SSL/secure cookies танҳо дар prod.

## Хулосаи ислоҳи банақшагирифта
1. `.dockerignore` (root+backend+frontend) — context ба чанд MB.
2. Frontend Dockerfile аз нав: copy ҳамаи workspace manifest → `npm ci` → source → `next build` (standalone) → runtime-и минималии `node apps/dashboard/server.js`.
3. `next.config`: `output: standalone` + `outputFileTracingRoot`.
4. Backend Dockerfile multi-stage (venv builder → runtime бе compiler) + entrypoint дар image.
5. Compose: dev-settings (HTTP), network `internal(true)`+`public`, port-ҳои configurable дар `127.0.0.1`, healthcheck-ҳои воқеӣ (python/wget), depends_on-и дуруст; `docker-compose.prod.yml` барои overrides.
6. `.env.example`: `BUILDHUB_*_PORT`.
7. npm audit — safe fix.
8. Build + up + smoke-и воқеӣ.
