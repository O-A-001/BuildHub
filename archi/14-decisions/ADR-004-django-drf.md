# ADR-004 — Backend framework: Django + DRF (Django vs FastAPI vs Node.js)

> **Status:** Accepted · **Санаи баррасӣ:** 2026-07-25 · **Phase:** 1 (Core)
> **Регистр:** [DECISIONS.md](../DECISIONS.md) · **Ҷойгузин/иваз:** нест (active)
>
> **Эзоҳ оид ба нумератсия:** дар индекси [DECISIONS.md](../DECISIONS.md) ID-ҳо каме фарқ мекунанд (backend stack он ҷо ҳамчун ADR-003 сабт шудааст). Ин файл масъалаи **интихоби framework-и backend**-ро муфассал мекунад ва бо [ADR-003 — Backend stack](../DECISIONS.md) ва [`04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md) ҳамоҳанг аст. Ихтилофи нумератсия → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 1. Purpose (Мақсад)

Интихоби **framework-и асосии backend** барои BuildHub Core: забон, web-framework, API-layer, async ва background processing. Ин қарор base-и техникии тамоми домен-ҳо (CRM, Sales, Inventory, Finance) ва тарзи навиштани ҳар developer-ро муайян мекунад, аз ин рӯ он ADR-и дарозмуддат ва тағйирдиҳиаш гарон аст.

## 2. Scope (Доира)

- **Дар доира:** забон/framework backend, REST API layer, ORM, admin, migrations, WebSocket (realtime), async task queue, scheduler.
- **Берун аз доира:** frontend → [ADR-005](ADR-005-nextjs.md); object storage → [ADR-006](ADR-006-object-storage.md); DB engine (PostgreSQL) ва Redis/Celery infra → [ADR-004-persistence](../DECISIONS.md); auth-mechanism (JWT) → [`08-security/authentication-security.md`](../08-security/authentication-security.md).

## 3. Context / Actors (Замина)

- **Тим:** хурд, асосан Python-ошно; ҷустуҷӯи velocity баланд дар Phase 1, на microservice-scale.
- **Домен:** construction-ERP бо CRUD-и вазнин, RBAC, audit, транзаксияҳои пулӣ (money), reporting, Excel import — ниг. [MVP scope дар README](../README.md).
- **Талаботи ғайрифунксионалӣ:** multi-tenancy (shared DB/schema, ниг. [`04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)), audit-log append-only ([`08-security/audit-policy.md`](../08-security/audit-policy.md)), optimistic locking барои booking/stock.
- **Actors-и ин қарор:** backend engineers (истеъмолкунандаи асосӣ), DevOps (deploy/scale), security (authZ/authN surface).

## 4. Decision (Қарор)

Backend = **Python 3.12+ / Django 5.x / Django REST Framework (DRF)**, бо:

| Ҷузъ | Технология | Вазифа |
| --- | --- | --- |
| Web framework | **Django 5.x** | ORM, migrations, admin, middleware (tenant scoping) |
| API layer | **DRF** | serializers, viewsets, permissions, pagination |
| OpenAPI | **drf-spectacular** | schema `/api/v1/schema`, Swagger UI |
| Realtime | **Django Channels + Redis** | WebSocket, notifications ([`06-api/websocket-events.md`](../06-api/websocket-events.md)) |
| Background jobs | **Celery** | async task-ҳо ([`04-architecture/background-jobs.md`](../04-architecture/background-jobs.md)) |
| Scheduler | **Celery Beat** | cron-и periodic (overdue payment, reminders) |

**Architecture style:** modular monolith — домен-ҳо = Django app-ҳо бо dependency rule қатъӣ (ниг. [`04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md)). Cross-domain фақат тавассути service layer + domain events; direct ORM reach-in манъ.

## 5. Options considered (Вариантҳо)

### Option A — Django + DRF ✅ (интихобшуда)
- **+** ORM + migrations + admin + auth "battery-included" → velocity баланд барои CRUD-heavy ERP.
- **+** DRF: serializer/permission/pagination омода; RBAC табиатан менишинад ([ADR-007](../DECISIONS.md)).
- **+** Ecosystem пухта: `django-guardian`-style scoping, audit пакетҳо, Celery integration стандартӣ.
- **+** Синхронии ORM бо транзаксияи ягона (`SELECT FOR UPDATE`, `atomic`) → money/booking invariants осон ([`05-data/invariants.md`](../05-data/invariants.md)).
- **−** Async support заифтар аз FastAPI (ASGI ҳаст, вале ORM async нопурра).
- **−** DRF serializer-ҳо дар payload-ҳои калон нисбатан performance-hungry.

### Option B — FastAPI (+ SQLAlchemy/Pydantic) ❌
- **+** Async-first, performance баланд, Pydantic validation тоза, OpenAPI built-in.
- **−** "Un-batteries": ORM, migrations (Alembic), admin, auth ҳамаро дастӣ васл кардан лозим → setup-time ва хатари ноякдастӣ.
- **−** Admin panel нест (Django admin барои back-office/data-fix арзиши калон дорад дар Phase 1).
- **−** Тим бояд бисёр decision-и хурдро худаш гирад → velocity дар CRUD-heavy scope пастар.
- **Вазъият:** беҳтарин барои high-throughput/async-heavy microservice, ки ин Phase 1 нест.

### Option C — Node.js (NestJS / Express + TypeScript) ❌
- **+** Забони ягона бо frontend (TS), ecosystem калон, async табиӣ.
- **−** ORM-ҳо (Prisma/TypeORM) нисбат ба Django ORM барои транзаксияҳои мураккаби money камтар пухта; migration-story заифтар.
- **−** Тим Python-heavy; context-switch ва split-focus бо frontend.
- **−** Admin/data-tooling камтар омода.

### Option D — Микросервис (ҳар забон) ❌
Рад шуд дар [ADR-001 — Modular Monolith](../DECISIONS.md): тими хурд, deployment оддӣ, транзаксияи ягона зарур. Ин ADR танҳо дар доираи monolith интихоб мекунад.

## 6. Rationale · Trade-off · Risk · Alternative

- **Rationale:** BuildHub Core = CRUD/RBAC/audit/money-heavy ERP бо тими Python-ошно. Django+DRF махз ҳамин profile-ро "batteries-included" мепӯшонад ва velocity-и Phase 1-ро максимум мекунад; admin panel арзиши амалиётии фаврӣ медиҳад.
- **Trade-off:** performance/async-и хом камтар аз FastAPI/Node; ба ивазаш омодагӣ ва камтар boilerplate. Барои bottleneck-ҳои мушаххас → Celery offload + caching ([`04-architecture/caching.md`](../04-architecture/caching.md)), на бознависии framework.
- **Risk:**
  - *R1 — Async endpoint-ҳо:* Django ORM async нопурра. **Mitigation:** I/O-и вазнинро ба Celery баред; WebSocket-ро ба Channels супоред.
  - *R2 — N+1 / serializer overhead:* **Mitigation:** `select_related/prefetch_related`, DRF pagination ҳатмӣ, query budget дар review.
  - *R3 — Monolith coupling:* dependency rule вайрон шавад. **Mitigation:** import-linter/CI guard ([`04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md)).
- **Alternative-и оянда:** агар домене async-heavy шавад (масалан, realtime pricing feed), онро ҳамчун FastAPI service ҷудо кардан мумкин — ниг. [`04-architecture/future-service-extraction.md`](../04-architecture/future-service-extraction.md).

## 7. Consequences (Оқибатҳо)

- **Мусбат:** startup velocity баланд; admin барои back-office; ORM/migrations/audit якдаст; DRF permission-layer ба RBAC-и [ADR-007](../DECISIONS.md) рост меояд.
- **Манфӣ:** тим бояд Django async-limit-ҳоро донад; performance-tuning-и DRF интизом талаб мекунад.
- **Ҳатмӣ мешавад:** Python 3.12+, Django 5.x LTS-track, DRF, drf-spectacular, Channels, Celery+Beat дар ҳама муҳит ([`10-infrastructure/environments.md`](../10-infrastructure/environments.md)).

## 8. Security notes

- Tenant isolation тавассути middleware + `TenantScopedManager` (ORM default manager) → cross-tenant query = CRITICAL ([`04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)).
- DRF permission classes нуқтаи ягонаи authZ-enforcement; authorization ПЕШ аз ҳар amal ([`08-security/authorization-security.md`](../08-security/authorization-security.md)).
- Django ORM параметризатсия → SQL-injection surface паст; raw SQL танҳо бо истиснои сабтшуда ([`08-security/threat-model.md`](../08-security/threat-model.md)).

## 9. Testing / Acceptance

- **Testing:** `pytest` + `pytest-django`, factory-based fixtures, tenant-isolation test ҳатмӣ (ниг. [`11-quality/`](../11-quality)).
- **Acceptance (қарор иҷрошуда ҳисоб мешавад агар):**
  1. `/api/v1/schema` тавассути drf-spectacular тавлид мешавад.
  2. Модели намунавӣ бо `TenantScopedManager` cross-tenant-ро баргардонда наметавонад (test сабз).
  3. Celery + Beat дар dev/staging task-и periodic-ро иҷро мекунад.
  4. Channels WebSocket-и authenticated-ро мекушояд.
  5. import-linter dependency rule-ро дар CI санҷида, вайронкуниро fail мекунад.

## 10. Open questions

- Django LTS pin (5.2 LTS?) — ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Оё async view-ҳо барои read-only endpoint-ҳои калон ҷорӣ шаванд? (**Assumption:** ҳоло НЕ; sync + Celery offload).

## Related

[ADR-005 — Next.js](ADR-005-nextjs.md) · [ADR-006 — Object storage](ADR-006-object-storage.md) · [`04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md) · [`04-architecture/background-jobs.md`](../04-architecture/background-jobs.md) · [`04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) · [DECISIONS.md](../DECISIONS.md)
