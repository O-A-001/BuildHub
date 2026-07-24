# DECISIONS — Регистри қарорҳои архитектурӣ (ADR Index)

## Purpose

Ин файл **регистри марказӣ** (index) барои ҳама қарорҳои муҳими архитектурии BuildHub аст. Ҳар қарор ҳамчун **ADR** (Architecture Decision Record) дар папкаи [`14-decisions/`](14-decisions/) нигоҳ дошта мешавад; ин ҷадвал танҳо ҷамъбаст ва навигация медиҳад — **матни пурраи rationale/trade-off/risk/alternative дар худи ADR** аст, дар ин ҷо такрор карда намешавад.

- Changelog-и версияҳо → [CHANGELOG.md](CHANGELOG.md)
- Assumption-ҳо → [ASSUMPTIONS.md](ASSUMPTIONS.md)
- Open questions → [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)
- Терминология → [GLOSSARY.md](GLOSSARY.md)

## Scope

Танҳо қарорҳое, ки ба **сохтори система, интегратсия ё маҳдудияти дарозмуддат** таъсир мерасонанд, ADR мегиранд (масалан: architecture style, multi-tenancy, auth, storage). Қарорҳои хурди коддарунӣ (нейминг, formatting) ADR намегиранд.

---

## Status lifecycle (гардиши статус)

| Статус | Маъно |
| --- | --- |
| **Proposed** | Пешниҳод шудааст, дар баррасӣ; ҳанӯз ҳатмӣ нест. |
| **Accepted** | Қабул шуд; барои Phase 1 ҳатмӣ ва амалкунанда. |
| **Deprecated** | Дигар тавсия намешавад, вале ҳанӯз пурра иваз нашудааст. |
| **Superseded** | Бо ADR-и навтар иваз шуд (link ба ҷойгузин ҳатмӣ). |
| **Rejected** | Баррасӣ шуд ва рад карда шуд (сабаб дар ADR). |

**Қоида:** ҳангоми `Superseded`/`Deprecated` кардани ADR — статусро дар ин ҷадвал нав кунед, дар [CHANGELOG.md](CHANGELOG.md) сабт кунед ва дар худи ADR ба ҷойгузин link гузоред. ADR-ҳо **immutable-and-append** мебошанд: қарори кӯҳнаро нест накунед, балки статусашро иваз кунед.

---

## Регистри қарорҳо (Decision Register)

Ҳама қарорҳои зерин барои **Phase 1 (BuildHub Core)** мебошанд. Санаи баррасӣ = санаи қабул дар пакети ибтидоӣ (2026-07-25).

| ID | Мавзӯъ | Статус | Санаи баррасӣ |
| --- | --- | --- | --- |
| [ADR-001](14-decisions/ADR-001-modular-monolith.md) | Architecture style — Modular Monolith | Accepted | 2026-07-25 |
| [ADR-002](14-decisions/ADR-002-multi-tenancy.md) | Multi-tenancy — Shared DB + Shared Schema (`company_id`) | Accepted | 2026-07-25 |
| [ADR-003](14-decisions/ADR-003-postgresql.md) | Primary datastore — PostgreSQL | Accepted | 2026-07-25 |
| [ADR-004](14-decisions/ADR-004-django-drf.md) | Backend framework — Django + DRF (+ Channels) | Accepted | 2026-07-25 |
| [ADR-005](14-decisions/ADR-005-nextjs.md) | Frontend — Next.js/React/TS monorepo | Accepted | 2026-07-25 |
| [ADR-006](14-decisions/ADR-006-object-storage.md) | File storage — S3/MinIO object storage + signed URL | Accepted | 2026-07-25 |
| [ADR-007](14-decisions/ADR-007-authentication.md) | Authentication — JWT rotation; staff password / customer OTP | Accepted | 2026-07-25 |
| [ADR-008](14-decisions/ADR-008-background-jobs.md) | Background jobs — Celery + Redis (+ Beat) | Accepted | 2026-07-25 |
| [ADR-009](14-decisions/ADR-009-realtime.md) | Realtime — Django Channels (WebSocket) + Redis | Accepted | 2026-07-25 |
| [ADR-010](14-decisions/ADR-010-audit-log.md) | Audit — application-level append-only audit log | Accepted | 2026-07-25 |

> **Эзоҳ.** Матни пурраи ҳар 10 ADR дар [`14-decisions/`](14-decisions/) навишта шудааст (Context → Decision → Alternatives → Consequences → Risks → Mitigations → Review date).

### Қарорҳои трансверсалӣ (сабтшуда, вале ADR-и алоҳида надоранд)

Ин қарорҳо дар ADR-ҳои боло ва ҳуҷҷатҳои домен ҷойгиранд, на дар ADR-и мустақил:

- **Money & ledger** — Decimal currency-aware (TJS default, USD), reversal-only correction, immutable ledger-like payment/stock → [`05-data/invariants.md`](05-data/invariants.md), [`03-domains/payments.md`](03-domains/payments.md). (Пайваст бо ADR-010 барои audit.)
- **Authorization (RBAC + scope)** — permission `"domain.action"`, scope company/branch/project/own → [`02-product/permissions-matrix.md`](02-product/permissions-matrix.md), [`06-api/authorization.md`](06-api/authorization.md). (Пайваст бо ADR-007.)
- **API idempotency & concurrency** — `Idempotency-Key`, optimistic locking + `SELECT FOR UPDATE` → [`06-api/idempotency.md`](06-api/idempotency.md), [`06-api/concurrency.md`](06-api/concurrency.md).

---

## Ҷамъбасти қарорҳо (2–3 сатр ба ҳар як)

### ADR-001 — Modular Monolith
Backend як **modular monolith** дар Django аст: домен-ҳо ҳамчун Django app бо **dependency rule қатъӣ** (домен танҳо ба `common` ва поёнтар вобаста; cross-domain фақат тавассути **service layer + domain events**; direct ORM reach-in манъ). Микросервис **рад** шуд барои Phase 1 — сабаб: тими хурд, deployment оддӣ, transaction-и ягона. Ҷузъиёт → [ADR-001](14-decisions/ADR-001-modular-monolith.md), меъмории домен → [`04-architecture/modular-monolith.md`](04-architecture/modular-monolith.md).

### ADR-002 — Multi-tenancy: Shared DB + Shared Schema
`Company` = **Tenant**; ҳар сатри ба ширкат тааллуқдошта `company_id` (FK→Company) дорад; изолятсия тавассути **tenant-scoped base manager + middleware**, ки company-и ҷориро аз membership/JWT мегузорад. **Cross-tenant query = CRITICAL risk, манъи қатъӣ.** Alternative-ҳои schema-per-tenant / db-per-tenant рад шуданд. Ҷузъиёт → [ADR-002](14-decisions/ADR-002-multi-tenancy.md); таҳдид → [`08-security/threat-model.md`](08-security/threat-model.md).

### ADR-003 — PostgreSQL primary datastore
**PostgreSQL** = data store ягона (транзаксия, JSONB, partial unique index, `SELECT FOR UPDATE`, FTS/trigram, partitioning). Сабаб: як РСУБД-и қавӣ барои ledger-integrity ва tenant-isolation; MySQL/дигарҳо рад. Ҷузъиёт → [ADR-003](14-decisions/ADR-003-postgresql.md); [`05-data/data-model-overview.md`](05-data/data-model-overview.md).

### ADR-004 — Django + DRF backend
**Python + Django + DRF** (REST) + **Django Channels** (realtime, ниг. ADR-009). Сабаб: экосистемаи баркамол, ORM қавӣ, суръати рушд, admin; FastAPI/Node рад. Ҷузъиёт → [ADR-004](14-decisions/ADR-004-django-drf.md).

### ADR-005 — Frontend monorepo (Next.js)
**Next.js + React + TypeScript** дар **monorepo**; apps: `web-dashboard`, `customer-portal`, `public-website`, `super-admin`; packages муштарак: `ui, api-client, auth, permissions, i18n, types, forms, validation, charts, utils, config`. Flutter mobile = future, ҳамин API. Ҷузъиёт → [ADR-005](14-decisions/ADR-005-nextjs.md); [`09-frontend/app-structure.md`](09-frontend/app-structure.md).

### ADR-006 — File storage (S3/MinIO)
**S3-compatible / MinIO**: metadata дар Postgres, binary дар object storage; **private bucket + signed URL**; **authorization ПЕШ аз signing**. Virus scan = recommended/future. Blob дар DB / FS рад. Ҷузъиёт → [ADR-006](14-decisions/ADR-006-object-storage.md); [`04-architecture/file-storage.md`](04-architecture/file-storage.md).

### ADR-007 — Authentication (JWT + OTP)
**JWT access+refresh бо rotation.** Staff: email/username + password (+optional **TOTP 2FA**); Customer: **phone + OTP**; session/device management, refresh-reuse detection. Session-based рад барои API. Ҷузъиёт → [ADR-007](14-decisions/ADR-007-authentication.md); [`06-api/authentication.md`](06-api/authentication.md).

### ADR-008 — Background jobs (Celery + Redis)
**Celery + Celery Beat** бо **Redis** ҳамчун broker; queue design, tenant context propagation, retry/backoff, idempotency, scheduled jobs (booking expiry, overdue follow-up, payment due). RQ/Dramatiq рад. Ҷузъиёт → [ADR-008](14-decisions/ADR-008-background-jobs.md); [`04-architecture/background-jobs.md`](04-architecture/background-jobs.md).

### ADR-009 — Realtime (Django Channels)
**Django Channels (WebSocket) + Redis channel layer** барои chessboard live, notifications, task/progress. Group-based, tenant/permission-aware, JWT дар handshake. SSE / external service (Pusher/Ably) рад. Ҷузъиёт → [ADR-009](14-decisions/ADR-009-realtime.md); [`06-api/websocket-events.md`](06-api/websocket-events.md).

### ADR-010 — Append-only audit log
**Application-level append-only `audit_log`** (actor, company, branch, role, action, entity, old/new, reason, request_id, ip, user_agent, ts, source), immutable, ҳамтранзаксия бо амал. DB triggers / event-sourcing рад. Ин асоси auditability ва ledger-correction (reversal) аст. Инвариантҳо → [`05-data/invariants.md`](05-data/invariants.md). Ҷузъиёт → [ADR-010](14-decisions/ADR-010-audit-log.md); [`03-domains/audit.md`](03-domains/audit.md).

---

## Cross-links (source-of-truth map)

| Мавзӯъ | Ҳуҷҷат |
| --- | --- |
| Таърихи версия | [CHANGELOG.md](CHANGELOG.md) |
| Терминология | [GLOSSARY.md](GLOSSARY.md) |
| Assumptions | [ASSUMPTIONS.md](ASSUMPTIONS.md) |
| Open questions | [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) |
| Permissions | [`02-product/permissions-matrix.md`](02-product/permissions-matrix.md) |
| Roles | [`02-product/user-roles.md`](02-product/user-roles.md) |
| Business rules | [`02-product/business-rules.md`](02-product/business-rules.md) |
| Entities | [`05-data/entity-catalog.md`](05-data/entity-catalog.md) |
| Status transitions | [`05-data/status-transitions.md`](05-data/status-transitions.md) |
| Invariants | [`05-data/invariants.md`](05-data/invariants.md) |
| Endpoints | [`06-api/endpoint-catalog.md`](06-api/endpoint-catalog.md) |
| Errors | [`06-api/errors.md`](06-api/errors.md) |
| Events | [`04-architecture/event-architecture.md`](04-architecture/event-architecture.md) · [`06-api/websocket-events.md`](06-api/websocket-events.md) |
| Threats | [`08-security/threat-model.md`](08-security/threat-model.md) |

---

## Open questions
- Оё барои қарорҳои frontend-и хурд (state management, styling) ADR-и алоҳида лозим аст ё дар доираи ADR-005 мемонанд? → [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
- Оё «money & ledger» ва «authorization» бояд ADR-и мустақил гиранд ё дар ҳуҷҷатҳои домен мемонанд (ҳозир дуюм)?

## Acceptance criteria (барои ин регистр)
- Ҳар ADR дар ҷадвал ID, мавзӯъ, статус ва санаи баррасӣ дорад ва link-и он ба файли воқеӣ мерасад. ✔
- Ҳар қарор ҷамъбасти 2–3 сатрӣ ва link ба ADR-и мукаммал дорад. ✔
- Матни пурраи rationale/trade-off/risk/alternative дар ин ҷо такрор **намешавад** (танҳо дар ADR). ✔
