# DOCKER SMOKE TEST REPORT

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи: 2026-07-25. Ҳамаи натиҷаҳо аз иҷрои **воқеӣ** дар Docker (Windows host, Docker 29.5.3). Стек: `docker compose up -d` (project `buildhub`).

## 1. Build & up
| Қадам | Команда | Натиҷа |
|---|---|---|
| Config (base) | `docker compose config` | OK |
| Config (prod) | `-f docker-compose.yml -f docker-compose.prod.yml config` | OK |
| Config (tools) | `-f docker-compose.tools.yml config` | OK |
| Config (test) | `-f docker-compose.test.yml config` | OK |
| Build | `docker compose build` | **PASS** (backend+frontend) |
| Up | `docker compose up -d` | **PASS** |

## 2. Service health (`docker compose ps`)
| Service | State | Health |
|---|---|---|
| postgres | running | healthy |
| redis | running | healthy |
| minio | running | (gated by minio-init) |
| minio-init | exited 0 | "minio bucket ready" (private) |
| mailpit | running | healthy |
| backend | running | **healthy** |
| celery-worker | running | **healthy** (inspect ping) |
| celery-beat | running | up (no healthcheck) |
| frontend-dashboard | running | **healthy** |
| nginx | running | **healthy** |

Ҳеҷ crash/restart loop.

## 3. Backend manage.py (дар container)
| Команда | Натиҷа |
|---|---|
| `manage.py check` | System check identified no issues |
| `makemigrations --check --dry-run` | No changes detected |
| `migrate` | OK (idempotent) |
| `seed_foundation --demo` | 25 permissions, 17 roles, demo tenant ready |
| `spectacular --validate` | exit 0 (schema valid; APIView introspection warnings non-blocking) |

## 4. HTTP smoke (`infrastructure/scripts/smoke.ps1`) — **9/9 PASS**
```
PASS backend live      http://127.0.0.1:8001/api/v1/health/live/  -> 200
PASS backend ready     http://127.0.0.1:8001/api/v1/health/ready/ -> 200
PASS backend schema    http://127.0.0.1:8001/api/schema/          -> 200
PASS frontend login    http://127.0.0.1:3001/login                -> 200
PASS nginx health      http://127.0.0.1:8081/healthz              -> 200
PASS nginx->frontend   http://127.0.0.1:8081/login                -> 200
PASS nginx->api live   http://127.0.0.1:8081/api/v1/health/live/  -> 200
PASS minio health      http://127.0.0.1:9002/minio/health/live    -> 200
PASS mailpit ui        http://127.0.0.1:8026/                     -> 200
SMOKE: PASS
```
`ready` = 200 → backend аз container DB + Redis-ро мебинад.

## 5. API/auth smoke (`infrastructure/scripts/api-smoke.ps1`) — **PASS**
login (owner@demo.buildhub.local, 1 company) → select-company (Demo Construction LLC) → me (current_company set, **25 permissions**) → branches (count=1) → notifications (count=0) → audit-events (count=2). Token-ҳо **log нашуданд**.

## 6. Celery smoke — **PASS**
`health_check_task.delay()` → worker → `result: ok`. Broker (Redis) → worker → result-backend.

## 7. MinIO smoke — **PASS**
Backend boto3 (endpoint `minio:9000`): `put_object` → `get_object` read-back `hello-buildhub` → `delete_object` cleanup. Credentials + private bucket кор мекунанд.

## 8. WebSocket smoke — **PASS**
`ws://127.0.0.1:8081/ws/notifications/` бе token → **handshake rejected** (nginx WS upgrade + Channels JWT auth + anonymous reject).

## 9. Restart / recovery — **PASS**
`docker compose restart redis postgres backend celery-worker` → backend ~7s healthy; `ready`=200 (DB+Redis reconnect); demo login OK → **data persisted** (volume-ҳо даст нахӯрданд).

## 10. PostgreSQL-backed test stack — **PASS**
`docker compose -f docker-compose.test.yml up --build --exit-code-from backend-test`:
- ruff check: All checks passed
- migrations: No changes detected
- **pytest: 57 passed** (real PostgreSQL, 5.46s)
- exit 0. Стек баъд бо `down -v` тоза шуд (isolated, tmpfs — маълумоти воқеӣ даст нахӯрд).

## 11. Иҷронашуда (бо сабаб)
- **Browser-и воқеӣ** барои frontend→API (client-side fetch) дастӣ санҷида нашуд; ба ҷои он server-rendered `/login` (200) ва API-и мустақим санҷида шуд. NEXT_PUBLIC_API_BASE_URL дар build-time inline мешавад (build-arg = nginx URL).
- MinIO presigned **download аз host-и browser** — endpoint `minio:9000` танҳо дохили network аст (Phase-2 public endpoint override).

## Хулоса
Ҳамаи smoke-ҳои асосӣ (HTTP, API/auth, Celery, MinIO, WebSocket, restart, Postgres tests) **PASS**. Docker stack воқеан runnable ва тестшуда аст.
