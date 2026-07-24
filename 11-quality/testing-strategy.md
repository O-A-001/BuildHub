# Testing Strategy — Стратегияи тестикунонии BuildHub

> Статус: Draft v1 · Марҳила: Core (MVP) · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Модул: `11-quality/` · Ниг. низ: [test-matrix.md](./test-matrix.md), [critical-scenarios.md](./critical-scenarios.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат стратегияи ягонаи тестикунонии BuildHub-ро муайян мекунад: кадом намуди тестҳо, дар кадом сатҳ, бо кадом абзор, бо кадом ҳадафи фарогирӣ (coverage) ва бо кадом критерияи қабул. Мақсади асосӣ — **исботи риояи invariant-ҳои муҳимми бизнес** (multi-tenant isolation, money integrity, concurrency, permission enforcement), на танҳо баланд кардани рақами coverage.

Се хатари стратегӣ, ки тест бояд онҳоро пеш аз production бартараф кунад:
1. **Cross-tenant утечка (утечка байни ширкатҳо)** — вайроншавии `company_id` isolation.
2. **Double-sell / oversell (як Unit ба ду харидор)** — вайроншавии concurrency дар Booking/Contract.
3. **Money corruption (вайроншавии ҳисоби пул)** — float, дубора-қабул (double payment), сторнои нодуруст.

## 2. Scope (Доира)

**Дар доира:**
- Backend: Django apps (domains), DRF API, Celery tasks, Channels/WS, Excel import, PDF generation.
- Multi-tenancy isolation, RBAC + scope, JWT auth, audit log.
- Money/ledger, booking/stock concurrency, idempotency, optimistic locking.
- Frontend E2E-и критикӣ (web-dashboard, customer-portal), backup/restore ва migration.

**Берун аз доира (ин марҳила):** AI, ecosystem/marketplace, mobile (Flutter), нагрузочное нагрузочный тести пурраи миқёси калон (танҳо smoke-perf дар MVP). Ниг. [ASSUMPTIONS.md](../ASSUMPTIONS.md).

## 3. Actors (Иштирокчиён)

| Actor | Нақш дар тест |
|---|---|
| Backend developer | Unit/service/permission/tenant/concurrency/idempotency тестҳо ҳамроҳи PR |
| QA engineer | Integration, E2E (Playwright), regression suite, критикӣ сценарияҳо |
| DevOps/SRE | Backup/restore drill, migration test, perf smoke, CI pipeline |
| Security engineer | Security test suite, tenant-isolation audit, threat-driven тестҳо |
| Reviewer | Талаб мекунад, ки ҳар PR тести мувофиқ дошта бошад (gate) |

## 4. Definitions (Таърифҳо)

Истилоҳот аз [GLOSSARY.md](../GLOSSARY.md). Дар ин ҷо танҳо истилоҳи тест:

- **Test pyramid** — таносуби unit (зиёд, тез) → integration → E2E (кам, суст).
- **Fixture / factory** — маълумоти тайёр барои тест (assumption: `factory_boy` + `pytest fixtures`).
- **Tenant-isolation test** — тесте, ки исбот мекунад як Company маълумоти Company-и дигарро НЕ мебинад/тағйир намедиҳад.
- **Golden test (PDF/Excel)** — муқоиса бо файли эталонӣ (byte/structure-level).
- **Flaky test** — тести ноустувор; дар CI quarantine мешавад, вале ислоҳаш majburӣ.

## 5. Business rules (Қоидаҳои тестӣ — gate rules)

1. **Ҳар PR** бояд ҳадди ақал як тести автоматӣ дошта бошад, агар код domain logic-ро тағйир диҳад.
2. **Tenant-isolation ва money invariant** — ҳатмӣ бо тест пӯшонида шаванд; PR бе онҳо merge намешавад (blocking gate).
3. **Ҳеҷ тест ба DB-и production намезанад.** Тест = DB-и алоҳида (ephemeral / transactional rollback).
4. **Concurrency ва idempotency** тестҳо dependency-и махсус доранд — ниг. §7.9, §7.10.
5. **Flaky test** дар CI сабз ҳисоб намешавад; се маротиба flakiness → issue + ислоҳ то release.
6. **Coverage** — рақами ҳадаф assumption (§16), вале **critical path 100%** (Assumption A-TEST-01).

## 6. Data model (Тест-инфраструктура)

Схемаи қабатҳо (танҳо барои фаҳмиш):

```
┌─────────────────────────────────────────────┐
│ E2E (Playwright)  — browser, real stack       │  ← кам, суст
├─────────────────────────────────────────────┤
│ Integration / API (pytest + DRF APIClient)    │
│  + WS (Channels) + Celery + import + PDF      │
├─────────────────────────────────────────────┤
│ Service / domain-logic (pytest, no HTTP)      │
├─────────────────────────────────────────────┤
│ Unit (pytest, pure functions)                 │  ← зиёд, тез
└─────────────────────────────────────────────┘
   Cross-cutting: permission · tenant-isolation ·
   concurrency · idempotency · security · perf ·
   backup/restore · migration
```

**Test data стратегия:**
- `factory_boy` factories барои ҳар entity, ҳамеша бо `company` explicit (то cross-tenant баробарӣ тасодуфан пинҳон намонад).
- Ду tenant стандартӣ дар fixture: `company_a`, `company_b` — барои ҳар isolation тест.
- Money: ҳамеша `Decimal`, ҳеҷ гоҳ `float` дар factory (тести махсус float-ро манъ мекунад — ниг. §7.1).

## 7. Test types / pyramid (Намудҳои тест — қалби ҳуҷҷат)

Ҳар namud: **ҳадаф · абзор · миқдор · мисоли асосӣ**. Приоритет дар [test-matrix.md](./test-matrix.md).

### 7.1 Unit tests
- **Ҳадаф:** функсияҳои соф — pricing calc, discount%, money rounding, status guard, validator.
- **Абзор:** `pytest`, бе DB агар мумкин.
- **Намунаи ҳатмӣ:**
  - `Decimal` rounding TJS/USD; исботи он ки float ҳеҷ ҷо ба money роҳ намеёбад.
  - Discount% → сумма; ҳадди max discount пеш аз approval.
  - Guard-и status transition (masalan Booking `active→converted` танҳо).
- **Assumption:** нисбати >60% тестҳо unit бошанд (тез, арзон).

### 7.2 Service / domain-logic tests
- **Ҳадаф:** service layer-и ҳар domain (cross-domain фақат тавассути service + events — reach-in ORM манъ).
- **Абзор:** `pytest` + DB (transactional).
- **Намуна:** `bookings.services.create_booking()` — Unit-ро lock мекунад, event `booking.created` мебарорад; тест исбот мекунад event бароварда шуд ва ORM-и domain-и бегона даст нахӯрд.
- **Architecture-fitness тест:** static/import-linter тест, ки dependency rule-ро тафтиш мекунад (domain X `import`-и domain Y-и ҳамсатҳ накунад). Ниг. [modular-monolith.md](../04-architecture/modular-monolith.md).

### 7.3 Permission tests (RBAC + scope)
- **Ҳадаф:** ҳар endpoint/action танҳо бо permission дурусти `domain.action` ва scope (company/branch/project/own) иҷозат медиҳад.
- **Абзор:** `pytest` + DRF `APIClient`, matrix-driven (parametrize аз [permissions-matrix.md](../02-product/permissions-matrix.md)).
- **Намуна:** parametrize `(role, endpoint, expected_status)` — Sales manager `discount.approve`-ро НЕ дорад → `403`; scope=own → фақат сатрҳои худ.
- **Gate:** ҳар permission нав дар matrix → тести мувофиқ ҳатмӣ.

### 7.4 Tenant-isolation tests (КРИТИКӢ)
- **Ҳадаф:** исботи он ки Company A ба маълумоти Company B **дастрасӣ, тағйир, ё ҳатто мавҷудияти онро** намебинад.
- **Абзор:** `pytest` + APIClient бо ду tenant.
- **Намунаҳои ҳатмӣ:**
  - `GET /api/v1/units/{id_of_B}` бо token-и A → `404` (на `403` — то мавҷудият ошкор нашавад). Ниг. [errors.md](../06-api/errors.md).
  - List endpoint бо A → ҳеҷ сатри B.
  - Direct `Model.objects` бе tenant scope дар тест → бояд `TenantScopedManager` онро филтр кунад; тест исбот мекунад default manager scoped аст.
  - Cross-tenant FK injection (masalan `project_id` аз B дар body ҳангоми create дар A) → validation error.
- **Ниг.** [data-isolation.md](../04-architecture/data-isolation.md), [multi-tenancy.md](../04-architecture/multi-tenancy.md). Сценарияи пурра: [critical-scenarios.md](./critical-scenarios.md).

### 7.5 API tests (contract)
- **Ҳадаф:** unified error envelope, pagination, filtering, status codes, schema мутобиқи OpenAPI (drf-spectacular).
- **Абзор:** `pytest` + APIClient; schema-validation бо `openapi-core`/`schemathesis` (assumption).
- **Намуна:** ҳар endpoint error envelope-и ягона бармегардонад; pagination meta дуруст; фильтр injection-safe.

### 7.6 State-transition tests
- **Ҳадаф:** ҳар FSM (Lead, Booking, Contract, Payment schedule, Unit stock-status) танҳо transition-и иҷозатдодашуда мегузарад; invalid → error + audit.
- **Абзор:** `pytest`, state-table driven.
- **Намуна:** state-table аз status-transitions; parametrize ҳар (from,to) → allowed/denied. Ниг. [invariants.md](../05-data/invariants.md), workflow-ҳо дар [07-workflows/](../07-workflows/).

### 7.7 Concurrency tests (КРИТИКӢ)
- **Ҳадаф:** ду транзаксияи ҳамзамон ба як Unit → танҳо якто ғолиб; optimistic lock (`row_version`) ва `SELECT FOR UPDATE` кор мекунанд.
- **Абзор:** `pytest` + threads/processes ё DB-level `SELECT FOR UPDATE` бо ду connection; `django.test.TransactionTestCase` (на atomic wrapper).
- **Намунаҳо:**
  - Two-users-one-unit: ду `create_booking` ҳамзамон → якто `201`, дигар `409 Conflict`.
  - `row_version` mismatch дар update → `409` (optimistic lock).
- **Ниг.** [concurrency.md](../06-api/concurrency.md). Пурра дар [critical-scenarios.md](./critical-scenarios.md).

### 7.8 Idempotency tests
- **Ҳадаф:** такрори як `Idempotency-Key` дар unsafe op → як натиҷа, як side-effect (як payment, як booking).
- **Абзор:** `pytest` + APIClient; ду POST бо ҳамон key.
- **Намуна:** POST payment ду маротиба бо ҳамон key → як Payment сабт, ҷавоби дуюм ҳамон resource (на дубликат). Ниг. [idempotency.md](../06-api/idempotency.md).

### 7.9 Integration tests
- **Ҳадаф:** якчанд domain дар як flow — Lead→Client→Booking→Contract→Payment schedule→Payment→Receipt.
- **Абзор:** `pytest` + DB + Redis (broker) + Celery eager/worker.
- **Намуна:** flow-и пурраи фурӯш; исботи он ки events паҳн шуданд, notification queue шуд, audit сабт шуд.

### 7.10 WebSocket / Channels tests
- **Ҳадаф:** realtime event (chessboard update, notification) фақат ба tenant/room-и дуруст мерасад; auth дар WS handshake иҷро мешавад.
- **Абзор:** `pytest` + `channels.testing.WebsocketCommunicator`.
- **Намунаҳо:**
  - Handshake бе JWT → reject.
  - Company A ба room-и B subscribe карда наметавонад (tenant isolation дар WS).
  - Booking дар A → фақат client-ҳои A `chessboard.updated` мегиранд. Ниг. [realtime-architecture.md](../04-architecture/realtime-architecture.md), [event-architecture.md](../04-architecture/event-architecture.md).

### 7.11 Celery / background-job tests
- **Ҳадаф:** task retry, failure isolation, at-least-once + idempotent handler, Beat schedule.
- **Абзор:** `pytest` + `celery` (eager барои logic, real worker барои retry/ack).
- **Намунаҳо:**
  - Failed task → retry policy (backoff) кор мекунад; баъд аз max retry → dead-letter/alert.
  - Task idempotent: дубора иҷро → як side-effect.
  - Notification task fail → booking/payment транзаксия rollback НЕ мешавад (decoupled). Ниг. [background-jobs.md](../04-architecture/background-jobs.md).

### 7.12 Import tests (Excel)
- **Ҳадаф:** Excel import (Units, price list) — validation, дубликат, атомият (ҳама ё ҳеҷ / row-level report).
- **Абзор:** `pytest` + фикстур-файлҳои `.xlsx`.
- **Намунаҳо:**
  - Файли дуруст → сатрҳо сохта; count дуруст.
  - Дубликат (ҳамон Unit code) → rejected + report, бе partial corruption.
  - Cross-tenant: import ба company-и token → ҳамаи сатрҳо `company_id`-и дуруст мегиранд. Ниг. [imports-exports.md](../03-domains/imports-exports.md).

### 7.13 PDF tests (Contract, Receipt)
- **Ҳадаф:** PDF-и Contract/Receipt маълумоти дуруст, забони дуруст (TJ/RU), сумма/`Decimal` дуруст.
- **Абзор:** `pytest` + text-extraction assertion (на pixel-diff); golden-structure тест.
- **Намуна:** Receipt PDF → сумма, currency, contract №, sana; исботи он ки money формат TJS-и дуруст. Assumption: PDF engine (WeasyPrint/ReportLab) — OPEN QUESTION дар [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

### 7.14 Security tests
- **Ҳадаф:** authZ пеш аз signing файл, signed URL expiry, JWT rotation/refresh, TOTP, OTP brute-force, SQL injection/XSS, audit tamper-resistance.
- **Абзор:** `pytest` + targeted; `bandit` (SAST) + `pip-audit` дар CI.
- **Намунаҳо:**
  - Signed URL пас аз expiry → deny; authorization ПЕШ аз signing (нобаробар → 403, URL сохта намешавад).
  - Refresh token reuse (пас аз rotation) → deny + revoke chain.
  - Customer OTP: >N кӯшиши нодуруст → rate-limit/lock.
  - Audit log append-only: UPDATE/DELETE-и сатр → манъ (тест исбот). Ниг. [file-security.md](../08-security/file-security.md), [audit-policy.md](../08-security/audit-policy.md), [security-checklist.md](../08-security/security-checklist.md).

### 7.15 E2E tests (Playwright — assumption)
- **Ҳадаф:** flow-и критикии корбар дар browser: login → project → chessboard → book unit → discount request → contract → payment.
- **Абзор:** **Playwright (assumption A-TEST-02)** — TS, ба monorepo мувофиқ. Алтернатива: Cypress.
- **Намуна:** Sales manager unit-ро book мекунад, chessboard realtime нав мешавад; customer portal login бо OTP.

### 7.16 Performance / load tests (smoke дар MVP)
- **Ҳадаф:** chessboard load, list pagination, concurrent booking — latency/throughput baseline.
- **Абзор:** `locust`/`k6` (assumption); дар MVP танҳо smoke + regression дар критикӣ endpoint.
- **Намуна:** 50 concurrent booking ба як building → ҳеҷ oversell, p95 latency зери ҳадафи baseline (Open Question: рақами SLA).

### 7.17 Backup / restore tests
- **Ҳадаф:** backup ба ҳақиқат restorable аст; RPO/RTO риоя мешавад; multi-tenant яклухт.
- **Абзор:** drill дар staging — restore аз snapshot, integrity check.
- **Намуна:** restore аз snapshot-и дирӯза → row-count ва checksum-и tenant-ҳо мувофиқ. Ниг. [backup-restore.md](../10-infrastructure/backup-restore.md).

### 7.18 Migration tests
- **Ҳадаф:** Django migration — forward + backward (агар reversible), бе data loss, бе tenant leak, дар DB-и калон бехатар.
- **Абзор:** `pytest` + `makemigrations --check`; тести migration бо маълумоти намунавӣ.
- **Намунаҳо:**
  - `--check` дар CI → migration-и фаромӯшшуда gate мекунад.
  - Data migration → `company_id` дар ҳама сатрҳои нав пур; ҳеҷ сатри бе tenant.

## 8. Permissions (Дастрасӣ ба тест-муҳит)

- Тест-DB ва staging дастрасии махдуд; ҳеҷ credential-и production дар CI.
- Playwright/E2E корбарони тестӣ бо роль-ҳои реалӣ (seed), на superuser доимӣ.
- Security suite дар CI бо secret-ҳои алоҳида; натиҷа танҳо ба security engineer. Ниг. [permissions-matrix.md](../02-product/permissions-matrix.md).

## 9. API (Тест-абзорҳои API)

- `drf-spectacular` schema → `schemathesis`/`openapi-core` барои contract fuzz (assumption).
- DRF `APIClient` барои ҳама API/permission/tenant тест.
- WS: `channels.testing.WebsocketCommunicator`.

## 10. Events (Тести event-driven)

- Ҳар domain event (`booking.created`, `payment.recorded`, ...) тест: **produced** (service онро мебарорад) ва **consumed** (handler-и мувофиқ реаксия мекунад).
- Тести idempotent handler: як event ду маротиба → як side-effect. Ниг. [event-architecture.md](../04-architecture/event-architecture.md).

## 11. Validation (Тести валидатсия)

- Ҳар serializer/validator: boundary, null, ноҷоиз enum, cross-tenant FK, money precision.
- Property-based (assumption: `hypothesis`) барои money math ва pricing.

## 12. Edge cases (Ҳолатҳои канорӣ дар тест)

- Expiry дар лаҳзаи convert (booking expire ҳангоми ба contract табдил).
- Timezone/date boundary дар payment schedule.
- Empty/огромный Excel import.
- WS reconnect ҳангоми event.
- Concurrent discount approval. Ҳамаи инҳо → [critical-scenarios.md](./critical-scenarios.md).

## 13. Failure scenarios (Тести хатоӣ)

- DB connection loss дар транзаксия → rollback, ҳеҷ partial write.
- Redis down → WS/cache graceful degrade; booking (DB-lock) боз кор мекунад.
- Celery worker crash → task ack нашуда, дубора (idempotent).
- S3/MinIO down → upload fail тоза, метадата бе файл сабт намешавад.

## 14. Security (Тести амният — ниг. §7.14)

Хулоса: authZ-before-signing, JWT rotation, OTP limit, audit immutability, injection. Driven аз [security-checklist.md](../08-security/security-checklist.md).

## 15. Audit (Тести audit log)

- Ҳар mutating action → сатри `audit_log` бо `actor, company, action, entity, old, new, request_id, ip, ts`.
- Append-only: тест исбот UPDATE/DELETE манъ.
- `reason` барои discount/сторно ҳатмӣ. Ниг. [audit-policy.md](../08-security/audit-policy.md).

## 16. Performance (Ҳадафҳои coverage & sur'at)

- **Coverage ҳадаф (Assumption A-TEST-03):** умумӣ ~80% line, вале **critical path 100%** (tenant isolation, money, concurrency, idempotency, permission). Рақами дақиқ — [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Unit suite < 60s локалӣ (assumption); full CI < ~15 мин.
- Perf танҳо smoke дар MVP; SLA-и латентӣ Open Question.

## 17. Testing (Абзор ва CI — ҷамъбаст)

| Қабат | Абзор | Статус |
|---|---|---|
| Unit/service/API/permission/tenant/state/idempotency | `pytest` + `pytest-django` | Accepted-assumption |
| Factories | `factory_boy`, `faker` | Assumption |
| Property-based | `hypothesis` | Assumption |
| Concurrency | `TransactionTestCase` + threads / `SELECT FOR UPDATE` | Accepted |
| WS | `channels.testing` | Accepted |
| Celery | `celery` eager + real worker | Accepted |
| Import | `openpyxl` fixtures | Accepted |
| API contract | `schemathesis` / `openapi-core` | Assumption |
| SAST/deps | `bandit`, `pip-audit` | Assumption |
| E2E | **Playwright (TS)** | Assumption A-TEST-02 |
| Perf | `k6`/`locust` | Assumption |
| CI | GitHub Actions / GitLab CI | Open Question |

**CI gates (blocking):** lint → `makemigrations --check` → unit/service → API/permission/**tenant-isolation** → concurrency/idempotency → security SAST → coverage-threshold. E2E ва perf дар pipeline-и алоҳида (nightly).

## 18. Risks (Хатарҳо — бо rationale/trade-off/alternative)

| Хатар | Rationale | Trade-off | Alternative |
|---|---|---|---|
| Concurrency тестҳо flaky | Threading + DB timing ноустувор | Сустӣ ва нигоҳдорӣ баланд | DB-level advisory-lock тест, ё deterministic barrier |
| Coverage-и баланд ≠ сифат | Рақам метавонад invariant-ро пинҳон кунад | Вақти зиёд | Mutation testing (`mutmut`) дар критикӣ модул |
| Tenant leak дар тести нав | Factory бе `company` explicit | Verbosity | Lint-rule: factory ҳатмӣ `company` талаб кунад |
| E2E flaky/суст | Browser + realtime | CI суст | Танҳо smoke-E2E, боқӣ API-level |
| PDF/engine номуайян | Engine ҳанӯз интихоб нашуд | Golden test дубора нависӣ | Structure-level assertion то интихоб қатъӣ |

## 19. Open questions

- Рақами дақиқи coverage threshold? → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- E2E: Playwright ё Cypress? (Assumption Playwright).
- PDF engine (WeasyPrint/ReportLab)?
- CI platform (GitHub Actions ва ғ.)?
- Perf SLA (p95 latency, concurrent booking target)?
- Mutation testing дохил мешавад ё не?

## 20. Acceptance criteria (Критерияи қабули стратегия)

- [ ] Ҳар test type-и §7 ҳадди ақал як мисоли иҷрошаванда дар repo дорад.
- [ ] Tenant-isolation ва money-invariant suite сабз ва blocking gate.
- [ ] Ҳар критикӣ сценарияи [critical-scenarios.md](./critical-scenarios.md) тести автоматӣ дорад.
- [ ] CI gate-ҳои §17 фаъол (migration check, coverage, SAST).
- [ ] Матрица дар [test-matrix.md](./test-matrix.md) бо ин ҳуҷҷат мувофиқ.
- [ ] Assumptions A-TEST-01..03 дар [ASSUMPTIONS.md](../ASSUMPTIONS.md) сабт.

---
_Ниг. низ:_ [test-matrix.md](./test-matrix.md) · [critical-scenarios.md](./critical-scenarios.md) · [concurrency.md](../06-api/concurrency.md) · [idempotency.md](../06-api/idempotency.md) · [data-isolation.md](../04-architecture/data-isolation.md)
