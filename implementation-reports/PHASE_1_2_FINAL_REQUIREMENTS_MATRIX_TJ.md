# Phase 1 + 2 — Матритсаи ниҳоии талабот

Ҳолат: **PASS** (бо далел), **PARTIAL**, **MISSING**, **BROKEN**, **N/A**.

Қоида: ҳеҷ сатр бе далели воқеӣ (файл + тест + фармон) PASS намегирад. Он чи
иҷро нашудааст, ошкоро MISSING/PARTIAL навишта шудааст — «фикр мекунем» ё
«бояд кор кунад» далел нест.

Фармонҳои санҷиш ва натиҷаҳои воқеӣ дар
[`PHASE_1_2_FINAL_TEST_REPORT_TJ.md`](./PHASE_1_2_FINAL_TEST_REPORT_TJ.md) ва
[`PHASE_1_2_FINAL_CI_REPORT_TJ.md`](./PHASE_1_2_FINAL_CI_REPORT_TJ.md).

## Хулосаи ҳолат

| Соҳа | PASS | PARTIAL | MISSING |
|------|------|---------|---------|
| Phase 1 (foundation) | 30 | 0 | 0 |
| Phase 2 — backend | 24 | 0 | 0 |
| Phase 2 — frontend | 15 | 0 | 0 |
| Амалиёт (Docker/backup/CI) | 11 | 0 | 0 |

## Phase 1 — Foundation

| # | Талабот | Ҳолат | Далел | Commit |
|---|---------|-------|-------|--------|
| 1.1 | Сохтори Django, сарҳади app-ҳо, қабати service | PASS | `apps/*/services.py`; `manage.py check` тоза | — |
| 1.2 | Версиякунонии API + конверти ягонаи хато | PASS | `apps/common/api/errors.py`, `exceptions.py` | — |
| 1.3 | Request ID, логи сохторӣ | PASS | `apps/common/middleware.py` | — |
| 1.4 | Pagination, filter, OpenAPI | PASS | `spectacular --validate` exit 0 | `cf7c4e4` |
| 1.5 | ASGI + Channels + Celery + Redis | PASS | worker-и зинда task-и import-ро иҷро кард | — |
| 1.6 | Модел ва контексти tenant, scoping | PASS | `TenantScopedViewSetMixin`; тестҳои изолятсия | — |
| 1.7 | Изолятсияи объектӣ (404, на 403) | PASS | тестҳои cross-tenant дар ҳамаи модулҳо | — |
| 1.8 | Изолятсияи FK ҳангоми навиштан | PASS | `TenantPrimaryKeyRelatedField`; `test_privilege_escalation.py` | аудити қаблӣ |
| 1.9 | Контексти tenant дар Celery | PASS | `import_units_from_job` company-ро аз сатр мегирад | — |
| 1.10 | Гурӯҳҳои tenant дар WebSocket | PASS | `test_websocket_e2e.py` (6 тест) | аудити қаблӣ |
| 1.11 | Audit тағйирнопазир | PASS | `_AppendOnlyModel`; `test_concurrency_hardening.py` | аудити қаблӣ |
| 1.12 | Огоҳиномаҳо | PASS | `test_notifications.py`, `test_inventory_events.py` | — |
| 1.13 | Соҳибии файл/медиа | PASS | `test_unit_media_documents.py` | — |
| 1.14 | Login / refresh / logout | PASS | `test_auth.py` (нав: cookie) | `58a3bd2` |
| 1.15 | Argon2, JWT expiry, rotation + blacklist | PASS | `test_auth.py::test_refresh_reuse_detected_revokes_family` | `58a3bd2` |
| 1.16 | Маҳдудкунии суръат (brute force) | PASS | `test_throttling.py` | `cf7c4e4` |
| 1.17 | Корбари ғайрифаъол / узвияти бекоршуда рад мешавад | PASS | `test_websocket_e2e.py::test_suspended_membership_is_rejected` | — |
| 1.18 | **Токенҳо аз localStorage бароварда шуданд** | **PASS** | `bh_refresh` HttpOnly дар stack-и зинда; `test_auth_cookies.py` (8 тест) | `58a3bd2` |
| 1.19 | Феҳристи иҷозат + нақшҳо + seed | PASS | `apps/permissions/constants.py`; `test_permissions.py` | `cf7c4e4` |
| 1.20 | Иҷозат дар ҲАР action (аз ҷумла HEAD) | PASS | `test_authz_hardening.py` | аудити қаблӣ |
| 1.21 | Набудани escalation | PASS | `test_privilege_escalation.py` (6), `test_authz_unit.py` (11) | аудити қаблӣ |
| 1.22 | Backend манбаи ҳақиқат | PASS | `allowed-actions` API; `test_locking_and_reversal.py` | `56e50bf` |
| 1.23 | MinIO хусусӣ + presigned | PASS | `mc anonymous set none`; тести public endpoint | — |
| 1.24 | Санҷиши MIME/андоза | PASS | `apps/files/services.py`; тестҳои import | — |
| 1.25 | Docker: multi-stage, non-root, healthcheck | PASS | **9/9 healthy** (MinIO ва Beat илова шуданд) | `1013f2d` |
| 1.26 | Production танҳо edge-ро мекушояд | PASS | `config` → танҳо nginx | `39e6e69` |
| 1.27 | Тестҳо дар PostgreSQL | PASS | `docker-compose.test.yml` | — |
| 1.28 | Celery worker + beat + idempotency | PASS | Beat healthcheck воқеӣ; `test_concurrency_hardening.py` | `1013f2d` |
| 1.29 | Monorepo + build-и production | PASS | `npm run build` | — |
| 1.30 | Мантиқи ягонаи auth дар frontend | PASS | як `@buildhub/auth` | `58a3bd2` |

## Phase 2 — Backend

| # | Талабот | Ҳолат | Далел | Commit |
|---|---------|-------|-------|--------|
| 2.1 | Иерархияи Project→…→Floor | PASS | `test_projects.py`, `test_properties.py` | — |
| 2.2 | **Ягонагии ошёна дар САТҲИ БАЗА** | **PASS** | 4 partial unique constraint (ҳар чор комбинатсияи NULL); `test_inventory_gaps.py` | `56e50bf` |
| 2.3 | Модели пурраи Unit (~30 майдони нав) | PASS | `models.py::Unit`; migration `0006` | `56e50bf` |
| 2.4 | Constraint-и пул/масоҳат/тахфиф дар база | PASS | 12 CheckConstraint (тасдиқ дар restore drill) | `56e50bf` |
| 2.5 | **UnitFeature (таъриф + қимат)** | **PASS** | `feature_views.py`; `test_unit_features.py` (29) | `cf7c4e4` |
| 2.6 | Матритсаи пурраи ҳолатҳо | PASS | 9 ҳолат; `test_locking_and_reversal.py` | `56e50bf` |
| 2.7 | **`sold → available` манъ; reverse-sale-и ҳифзшуда** | **PASS** | `POST /units/{id}/reverse-sale/` + `unit.reverse_sale`; 4 тест | `56e50bf` |
| 2.8 | Сиёсати сабаб (reason) | PASS | `transition_requires_reason`; тест | `56e50bf` |
| 2.9 | **`expected_version` ҲАТМӢ, санҷиш дар қулф** | **PASS** | `versioning.py`; 28 тест | `56e50bf` |
| 2.10 | Нархгузорӣ: тахфифи фоизӣ ва собит | PASS | `compute_final_price`; тестҳо | `56e50bf` |
| 2.11 | Қулфи нарх (`price_locked_until`) | PASS | `test_price_lock_blocks_price_change` | `56e50bf` |
| 2.12 | Таърихи пурра ва тағйирнопазир | PASS | `source`, `metadata`, `version_before/after` | `56e50bf` |
| 2.13 | **API-и allowed-actions** | **PASS** | `GET /units/{id}/allowed-actions/`; 4 тест; дар smoke | `56e50bf` |
| 2.14 | Chessboard + аналитика | PASS | `test_inventory_analytics.py`; N+1 guard | — |
| 2.15 | Bulk create/update | PASS | `test_unit_bulk.py` | — |
| 2.16 | Импорти CSV/XLSX + Celery | PASS | `test_unit_import.py`, `test_import_hardening.py` | — |
| 2.17 | **Медиа/ҳуҷҷати Лоиҳа ва Бино** | **PASS** | `attachment_views.py`; `test_project_building_media.py` | `cf7c4e4` |
| 2.18 | Ҳуҷҷати махфӣ | PASS | 404 бе `view_confidential` | `cf7c4e4` |
| 2.19 | Throttling-и навиштан | PASS | `test_throttling.py` | `cf7c4e4` |
| 2.20 | Нигоҳдории audit | PASS | `apps/audit/retention.py`; `test_audit_retention.py` | `cf7c4e4` |
| 2.21 | OpenAPI бе огоҳӣ | PASS | шумораи «unable to guess» = **0**, exit 0 | `cf7c4e4` |
| 2.22 | Seed-и demo | PASS | `seed_property_inventory --demo` | — |
| 2.23 | **Ҳамаи 58 майдони `Unit` дар API** | **PASS** | матритсаи майдонҳо дар `PHASE_1_2_UNIT_API_COMPLETION_TJ.md`; 58 тест дар `test_unit_api_completion.py` | `03601c3` |
| 2.24 | **Филтр, ҷустуҷӯ ва тартиб бо майдонҳои нав** | **PASS** | `apps/properties/filters.py::UnitFilter`; тестҳои филтр ва ҷустуҷӯ | `03601c3` |

## Phase 2 — Frontend

| # | Талабот | Ҳолат | Далел |
|---|---------|-------|-------|
| 3.1 | Типҳо ва api-client барои ҳамаи endpoint-ҳо | PASS | `packages/types`, `packages/api-client`; 36 тест |
| 3.2 | **i18n се забон (tg/ru/en)** | PASS | `packages/i18n`; 26 тест (ҳар се забон ҳамаи калидҳоро доранд) |
| 3.3 | Auth бо cookie, бе localStorage | PASS | `packages/auth`; санҷиши stack-и зинда |
| 3.4 | Компоненти Pagination + useQueryState | PASS | `app/components/Pagination.tsx`, `useQueryState.ts` |
| 3.5 | Route-ҳои Unit (list/new/detail/edit) | PASS | 4 route сохта шуд |
| 3.6 | Форматкунии Decimal ҳамчун сатр | PASS | `components/unit/decimal.ts` |
| 3.7 | Route-ҳои пурраи Project/Building | **PASS** | `/projects/*` ва `/buildings/*` — ҳамагӣ 34 саҳифа |
| 3.8 | Route-ҳои media/documents/history/bulk | **PASS** | ҳама сохта шуданд; build 20 саҳифаи статикӣ |
| 3.9 | Pagination дар рӯйхатҳо | **PASS** | компоненти умумӣ + ҳолат дар URL; 12 тест |
| 3.10 | Тестҳои component (RTL) | **PASS** | 123 тест дар 10 файл; `npm run test:components` -> 123 passed |
| 3.11 | Playwright E2E — маҳаллӣ | **PASS** | 28 тест сабз дар stack-и зинда |
| 3.12 | Playwright E2E — дар CI | **PASS** | job-и `frontend-e2e` сабз; 28 тест |
| 3.13 | **Типҳо бо API-и воқеӣ мувофиқанд** | **PASS** | `UnitListItem`/`UnitDetail`/`UnitCreateInput`/`UnitUpdateInput`; майдони ҳамешагӣ дигар ихтиёрӣ нест |
| 3.14 | **UI ҳамаи майдонҳои навро дастгирӣ мекунад** | **PASS** | форма бо 7 бахш, detail, филтрҳои server-side, pricing; 123 тести component |
| 3.15 | **Ҷавоби кӯҳна натиҷаи навро намешӯяд** | **PASS** | `requestSeq` дар `load()`; тести регрессия, ки бе ислоҳ меафтад |

## Амалиёт

| # | Талабот | Ҳолат | Далел |
|---|---------|-------|-------|
| 4.1 | Healthcheck барои ҳама | PASS | **9/9 healthy** |
| 4.2 | Mailpit танҳо dev | PASS | рӯйхати сервисҳои prod Mailpit надорад |
| 4.3 | **Stack-и production воқеан бархост** | **PASS** | 8/8 healthy; `PRODUCTION SMOKE: PASS` |
| 4.4 | CSP + сарлавҳаҳои амниятӣ | PASS | 4 сарлавҳа дар smoke |
| 4.5 | **Backup + restore drill** | **PASS** | dump 270 KB, checksum, 47 ҷадвал, 12 constraint, шумораҳо баробар |
| 4.6 | Volume-и dev ламс нашуд | PASS | `down -v` ҳеҷ гоҳ истифода нашуд |
| 4.7 | Smoke × 4 | PASS | smoke, api-smoke, phase2-smoke (22 қадам), production-smoke |
| 4.8 | **CI-и remote санҷидашуда** | PASS | run `30199109063` дар `main` (sha `8c9ce36`) — 6/6 job success |
| 4.9 | pip-audit / npm audit блоккунанда | PASS | ҳарду дар CI гейт мебошанд |
| 4.10 | Job-и E2E дар CI | **PASS** | 6/6 job сабз |
| 4.11 | **`mypy` тоза ва blocking дар CI** | **PASS** | `mypy apps` exit 0 (166 файл); қадами CI бе `\|\| echo`; гейт бо хатои қасдӣ санҷида шуд — `PHASE_1_2_MYPY_FINAL_TJ.md` |

## Хулоса

**Backend-и Phase 1 ва Phase 2 пурра иҷро ва санҷида шудааст** (352 тест дар
SQLite ва PostgreSQL, coverage 87%).
**Frontend низ амалӣ шудааст**: 34 route, i18n-и се забон, auth-и cookie,
саҳифабандӣ, 62 тести unit, 123 тести component ва 28 тести Playwright.

**Ҳамаи гейтҳо сабзанд.** Ҳолати расмии тасдиқшуда:

| | |
|---|---|
| `main` HEAD | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| CI run-и `main` | `30199109063` — **6/6 job success** |
| Tag | `phase-2-property-inventory-complete` → `8c9ce36` |

Тибқи меъёри анҷом ҳеҷ банди PARTIAL, MISSING ё BROKEN боқӣ намондааст:
**80 банд, ҳамаашон PASS**.

Таърихи расидан ба ин ҳолат — аз ҷумла панҷ камбудие, ки танҳо дар CI зоҳир
мешуданд — дар [`PHASE_1_2_FINAL_CI_REPORT_TJ.md`](./PHASE_1_2_FINAL_CI_REPORT_TJ.md).
