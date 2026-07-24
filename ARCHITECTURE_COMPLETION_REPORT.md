# BuildHub — ARCHITECTURE COMPLETION REPORT (Гузориши анҷоми пакети архитектура)

> Санаи гузориш: **2026-07-25**. Версия: **0.1.0** (ниг. [CHANGELOG.md](CHANGELOG.md)).
> Ин гузориш ҳолати воқеии пакети ҳуҷҷатҳоро сабт мекунад. **Диққат:** ин пакети **архитектура/ҳуҷҷат** аст — код ҳанӯз навишта нашудааст. Ҳеҷ қисм «production-ready» эълон намешавад.

## 1. Хулосаи иҷро

Тамоми архитектураи техникӣ ва маҳсулотии BuildHub Core ҳамчун маҷмӯи ҳуҷҷатҳои муназзам, пайваста ва барои оғози development омода сохта шуд. Кор бо равиши **multi-agent** (даҳҳо агенти параллел) иҷро шуд ва баъд **валидатсияи марказонидашуда** (линк, Mermaid, consistency) гузаронида шуд.

## 2. Оморҳо (чанд folder / чанд file)

| Нишондиҳанда | Миқдор |
|---|---|
| Директорияҳо (folders) | **17** (15 гурӯҳи рақамдор `00-14` + `diagrams/` + `05-data/domain-diagrams/`) |
| Ҳамаи файлҳо | **192** |
| Файлҳои Markdown (`.md`) | **178** |
| Диаграммаҳои Mermaid (`.mmd`) | **14** |

### Тақсим аз рӯи папка

| Папка | Файл | Мазмун |
|---|---|---|
| `(root)` | 11 | README, INDEX, GLOSSARY, DECISIONS, ASSUMPTIONS, OPEN_QUESTIONS, CHANGELOG + 4 гузориши ниҳоӣ |
| `00-vision/` | 7 | Дурнамо, масъала, арзиш, персона, принсип, скоуп, метрика |
| `01-research/` | 5 | Discovery, интервю, рақибон, бозор, пилот |
| `02-product/` | 9 | Product map, модул, рол, permission-matrix, journey, business-rules, notification, reports, i18n |
| `03-domains/` | 24 | Ҳамаи 24 домени backend |
| `04-architecture/` | 15 | System/container/component, modular-monolith, multi-tenancy, isolation, event, realtime, files, caching, jobs, search, integration, scalability, extraction |
| `05-data/` | 11 | Overview, entity-catalog, relationships, transitions, invariants, indexing, migration, retention + 3 ER (Mermaid) |
| `06-api/` | 11 | Principles, endpoint-catalog, authn/authz, paging, errors, idempotency, concurrency, webhooks, ws-events, examples |
| `07-workflows/` | 13 | Lead-to-sale, booking, discount, contract, payment, expiry, progress, daily-report, material, procurement, stock, support, handover |
| `08-security/` | 10 | Overview, threat-model, authn/authz/tenant, file, data-protection, audit-policy, incident, checklist |
| `09-frontend/` | 11 | Architecture, app-structure, routes, design-system, state, forms, permissions-ui, responsive, a11y, screens, chessboard-ui |
| `10-infrastructure/` | 12 | Environments, docker, deploy, ci-cd, config, secrets, backup, monitoring, logging, alerting, DR, prod-readiness |
| `11-quality/` | 8 | Strategy, matrix, critical-scenarios, perf, security, migration, backup, DoD |
| `12-roadmap/` | 15 | Master, mvp + Phase 0..12 |
| `13-future/` | 9 | Mobile, AI, marketplace, suppliers, equipment, experts-crews, mortgage-banks, insurance, boundaries |
| `14-decisions/` | 10 | ADR-001..010 |
| `diagrams/` | 11 | C4 context/container, modules, tenant-isolation, 3 state, 3 flow, deployment (Mermaid) |

## 3. Кадом қисмҳо пурра шуданд

- ✅ **Vision & Product** — дурнамо, скоуп (MVP/Later/Future), персона, харитаи маҳсулот, рол ва **матрицаи пурраи permission**, business-rules, notification-matrix, reports-catalog, i18n.
- ✅ **Domain architecture** — ҳамаи 24 домен бо purpose, entity, status enum, service layer, event, permission, audit, invariant, failure scenario.
- ✅ **System/Data/API** — modular monolith + dependency rule; multi-tenancy (shared schema + `company_id`); event & realtime; entity-catalog, status-transitions, invariants; endpoint-catalog, error envelope, idempotency, concurrency, ws-events.
- ✅ **Workflows & Security** — 13 ҷараёни end-to-end; threat model (STRIDE-like) бо cross-tenant leakage ҳамчун CRITICAL; isolation, file, data-protection, audit, IR, checklist.
- ✅ **Frontend/Infra/Quality** — monorepo, chessboard-ui; docker/deploy/backup/monitoring/DR; testing-strategy, critical-scenarios, DoD.
- ✅ **Roadmap/ADR/Future** — Phase 0..12 бо DoD; ADR-001..010 (Accepted); mobile/AI/ecosystem ҳамчун future бо boundary, бе омехтагӣ ба MVP.
- ✅ **Диаграммаҳо** — 14 Mermaid (C4, ER, state machine, sequence, flow, deployment).

## 4. Assumption-ҳои муҳими истифодашуда

Пурра дар [ASSUMPTIONS.md](ASSUMPTIONS.md) (A-001..A-020). Муҳимтаринҳо:

- **A-005** валют: TJS (пешфарз) + USD, `Decimal`, multi-currency дар як Contract дар MVP нест.
- **A-007** timezone: Asia/Dushanbe (UTC+5), дар DB — UTC.
- **A-001/A-002/A-003** миқёс: ≤50 tenant соли 1, ≤300 staff, ≤200 000 Unit — асоси интихоби shared-schema.
- **A-012** RPO ≤ 24 соат, RTO ≤ 4 соат.
- **A-013** нигоҳдории audit ≥ 3 сол (то тасдиқи қонуни TJ).
- **A-009/A-020** OTP тавассути SMS gateway-и TJ; каналҳои MVP: in-app + email.

## 5. Open question-ҳои боқимонда

Пурра дар [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) (Q-001..Q-018). **Blocker-ҳои Phase Core:**

| ID | Мавзӯъ | Домен |
|---|---|---|
| Q-001 | Provisioning/onboarding-и tenant | Multi-tenancy |
| Q-002 | Курс/multi-currency дар Contract | Pricing |
| Q-003 | Интихоби SMS gateway-и TJ | Auth/Notify |
| Q-004 | Тафсили OTP (дарозӣ/TTL/rate-limit) | Auth |
| Q-007 | Стеки генератсияи PDF (кириллӣ) | Documents |
| Q-010 | Retention/PII мутобиқи қонуни TJ | Legal/Security |
| Q-011 | Модели нарх ва таърихи нарх | Pricing |
| Q-012 | Ҳадди тасдиқи тахфиф | Sales |
| Q-013 | Custom roles ё танҳо system roles | AuthZ |
| Q-017 | Virus scan-и файлҳо | Security |
| Q-018 | Экспорт/офбординги маълумоти tenant | Multi-tenancy |

## 6. Risk-ҳои Critical ва High

| Risk | Severity | Камкунӣ (дар ҳуҷҷат) |
|---|---|---|
| Cross-tenant data leakage | **Critical** | Tenant-scoped manager + middleware + тестҳои ҳатмии isolation → [08-security/tenant-isolation-security.md](08-security/tenant-isolation-security.md), [04-architecture/data-isolation.md](04-architecture/data-isolation.md) |
| Unit double-booking (race) | **High** | Optimistic lock + `SELECT FOR UPDATE` + partial unique index + Idempotency-Key → [06-api/concurrency.md](06-api/concurrency.md), [07-workflows/unit-booking.md](07-workflows/unit-booking.md) |
| Payment manipulation / silent edit | **High** | Immutable ledger + reversal-only + audit → [05-data/invariants.md](05-data/invariants.md), [03-domains/payments.md](03-domains/payments.md) |
| Price manipulation | **High** | Permission `unit.change_price` + audit → [02-product/business-rules.md](02-product/business-rules.md) |
| Broken access control / IDOR | **High** | Ҳатмии `company_id` filter + object-level perm → [08-security/authorization-security.md](08-security/authorization-security.md) |
| Insecure file upload / signed URL leak | **High** | Authz пеш аз signing + TTL кӯтоҳ + (future) virus scan → [08-security/file-security.md](08-security/file-security.md) |
| Вобастагии SMS/OTP барои Customer Portal | **High (operational)** | Q-003; fallback email/Telegram → [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) |
| Мутобиқати ҳуқуқии PII/retention (TJ) | **High** | Q-010; машварати ҳуқуқӣ пеш аз go-live |

## 7. Барои оғози implementation чӣ омода аст

- ✅ Скоуп ва тартиби Phase 1 → [12-roadmap/phase-1-foundation.md](12-roadmap/phase-1-foundation.md), [12-roadmap/mvp.md](12-roadmap/mvp.md)
- ✅ Модели маълумот ва invariant → [05-data/entity-catalog.md](05-data/entity-catalog.md), [05-data/invariants.md](05-data/invariants.md)
- ✅ Контракти API → [06-api/endpoint-catalog.md](06-api/endpoint-catalog.md), [06-api/errors.md](06-api/errors.md)
- ✅ Модели амният/tenancy → [04-architecture/multi-tenancy.md](04-architecture/multi-tenancy.md), [08-security/threat-model.md](08-security/threat-model.md)
- ✅ Checklist ва нақшаи 30 рӯз → [IMPLEMENTATION_START_CHECKLIST.md](IMPLEMENTATION_START_CHECKLIST.md), [FIRST_30_DAYS_PLAN.md](FIRST_30_DAYS_PLAN.md)

## 8. Хулоса: оё омода ба implementation аст?

**Ҳа — барои ОҒОЗИ implementation-и Phase 1 омода аст.** Пакет аз ҷиҳати ҳуҷҷат пурра, дохилан пайваста (линкҳо валидатсияшуда, Mermaid дуруст) ва барои developer амалӣ аст. Валидатсия → [ARCHITECTURE_VALIDATION.md](ARCHITECTURE_VALIDATION.md).

**Аммо** пеш аз go-live-и Phase 1 ҳадди ақал ин open question-ҳо бояд ҳал шаванд: **Q-003 (SMS), Q-007 (PDF), Q-010 (PII/retention TJ), Q-012 (discount threshold), Q-013 (custom roles)**. Инҳо blocker-и техникӣ/ҳуқуқӣ ҳастанд, на монеаи оғози coding.

## 9. Қадами якуми implementation

**Phase 1 — Foundation:** repo/monorepo setup → Django project + apps skeleton → **tenant middleware + `TenantScopedManager` + base models (`company_id`, audit, soft-delete)** → auth (JWT + OTP) → RBAC/permissions → CI + docker-compose → аввалин migrations. Тафсил → [FIRST_30_DAYS_PLAN.md](FIRST_30_DAYS_PLAN.md) (Ҳафтаи 1–2).
