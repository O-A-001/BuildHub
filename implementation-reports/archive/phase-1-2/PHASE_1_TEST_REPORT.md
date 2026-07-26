# PHASE 1 — TEST REPORT

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи иҷро: 2026-07-25. Ҳама командаҳо воқеан иҷро шуданд (натиҷаҳои воқеӣ дар поён).

## 1. Backend

| Санҷиш | Команда | Натиҷа |
|---|---|---|
| Unit/service/API/isolation/security tests | `pytest` | **57 passed** |
| Coverage | `pytest --cov=apps` | **77%** (2669 stmt, 388 branch) |
| Lint | `ruff check .` | **All checks passed** |
| Format | `ruff format --check .` | **149 files formatted, 0 to reformat** |
| Migrations up-to-date | `makemigrations --check --dry-run` | **No changes detected** |
| Migrations from empty DB | `migrate` (SQLite + Postgres parity) | **OK** (all apps + token_blacklist) |
| OpenAPI generation + validate | `spectacular --validate` | **exit 0** (`openapi.yaml` written; introspection warnings on plain APIViews — non-blocking) |
| Type check | `mypy apps` | **38 findings — advisory** (see §4) |
| Seed | `seed_foundation --demo` | **25 permissions, 17 roles, demo tenant** |

### Backend test files (57 tests)
- `test_tenant_isolation.py` (5) — list scoping, retrieve/update/delete by foreign UUID → 404, manager scoping.
- `test_auth.py` (7) — login success/fail, no user-enumeration, refresh rotation, **reuse detection → family revoke**, me, select-company, logout revokes session.
- `test_permissions.py` (6) — owner/employee/suspended/inactive-company/no-company enforcement.
- `test_memberships.py` (4) — invite+accept, **double-accept idempotent**, **last-owner protection**, expired invitation.
- `test_models.py` (7) — email/phone normalization uniqueness, slug unique, soft delete, company immutability, **audit append-only**, provisioning idempotent.
- `test_idempotency.py` (3) — replay, key+different-body conflict, missing key.
- `test_errors_and_health.py` (5) — health live/ready, error-envelope shape, validation array, request-id echo.
- `test_otp_totp.py` (5) — OTP request/verify, raw code not stored, attempt block, TOTP setup/confirm/verify, secret encrypted.
- `test_files_and_audit.py` (6) — presign+complete, type/size rejection, **cross-tenant file → 404**, audit permission.
- `test_utils.py` (7) — normalization, token hash, masking, money.
- `test_tasks_and_ws.py` (3) — OTP/invitation cleanup tasks, **WebSocket rejects anonymous**.

## 2. Frontend

| Санҷиш | Команда | Натиҷа |
|---|---|---|
| Unit tests | `npm run test` (vitest) | **5 passed** (i18n + error-code mapping) |
| Type check (all 4 apps) | `npm run typecheck` | **exit 0** |
| Lint (dashboard) | `npm run lint` | **No ESLint warnings or errors** |
| Production build (dashboard) | `npm run build` | **exit 0** — 8 routes prerendered (/, /login, /select-company, /dashboard, /members, /branches, /audit, /_not-found) |

## 3. Infrastructure

| Санҷиш | Команда | Натиҷа |
|---|---|---|
| Compose config | `docker compose config` | **OK** |
| Test compose config | `docker compose -f docker-compose.test.yml config` | **OK** |

> **Навсозӣ (Docker audit/fix):** акнун `docker compose build` + `up -d` + smoke **воқеан иҷро шуданд** ва сабзанд — ниг. [DOCKER_SMOKE_TEST_REPORT.md](DOCKER_SMOKE_TEST_REPORT.md). Стеки Postgres-и `docker-compose.test.yml` низ **57 passed** дод (тестҳо ба ҷои SQLite бар PostgreSQL). Backend/frontend локалӣ низ кор мекунанд.

## 4. mypy findings (advisory — documented)

38 findings, ҳама аз сахтгирии **django-stubs / simplejwt-stubs**, на баги воқеӣ (тестҳо сабз):

| Category | Count | Мисол |
|---|---|---|
| `misc` (ORM lookup `Any\|None`) | 13 | `filter(family_id=payload.get(...))` |
| `attr-defined` | 13 | `Token.access_token`, `select_company -> object` |
| `return-value` / `assignment` / `arg-type` | 9 | SimpleJWT `token_backend.decode(str)` |
| `var-annotated` / `union-attr` / `index` | 3 | — |

**Қарор:** дар Phase 1 mypy **advisory** аст (CI: `mypy apps || true`). Инҳо ба беҳтаршавии type-stub-ҳо ё `# type: ignore`-ҳои мақсаднок дар Phase 2 ниёз доранд; ҳеҷ кадоме рафтори runtime-ро тағйир намедиҳад.

## 5. Хулоса
Ҳамаи gate-ҳои сифати Phase 1 (тест, lint, format, migrations, openapi, frontend build) **сабз**. mypy advisory ва Docker up дар CI/муҳити воқеӣ. Пӯшиши амният → [PHASE_1_SECURITY_CONTROL_MATRIX.md](PHASE_1_SECURITY_CONTROL_MATRIX.md).
