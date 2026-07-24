# Modular Monolith — сохтори архитектурии BuildHub Core

> Ин ҳуҷҷат **сабки архитектурии (architecture style)** BuildHub-ро тавсиф мекунад: чаро **Modular Monolith** (модулҳои сахтмарзӣ дар як deployment) интихоб шуд, на **microservices** ва на **big-ball-of-mud monolith**. Он boundary-и ҳар domain, **dependency rule**-и қатъӣ, коммуникацияи cross-domain (танҳо service layer + domain events), **shared kernel (`common`)** ва **роҳи баъдтар ҷудо кардани service (extraction path)**-ро муайян мекунад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст: (модуль), (граница), (событие).

Ҳуҷҷатҳои алоқаманд:
- ADR — Architecture style → [../14-decisions/ADR-001-modular-monolith.md](../14-decisions/ADR-001-modular-monolith.md) · Регистри қарорҳо → [../DECISIONS.md](../DECISIONS.md)
- Event architecture (domain events) → [./event-architecture.md](./event-architecture.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Роҳи ҷудо кардани service дар оянда → [../13-future/future-service-extraction.md](./future-service-extraction.md)
- Модулҳо/domains (product view) → [../02-product/modules.md](../02-product/modules.md) · Product map → [../02-product/product-map.md](../02-product/product-map.md)
- Ҳама domain-ҳо → [../03-domains/](../03-domains/) (companies, accounts-memberships, properties, crm, clients, bookings, contracts, payments, finance, notifications, documents, ...)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md)
- Threats (в т.ч. cross-tenant) → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Glossary → [../GLOSSARY.md](../GLOSSARY.md)

---

## 1. Purpose

Ҳадафи ин ҳуҷҷат — **сабт ва иҷрои қатъии** сабки архитектурии BuildHub Core:

- Муайян кардани он ки чаро система **як deployment unit** (modular monolith) аст, на маҷмӯи microservice.
- Кашидани **boundary (граница)**-и ҳар domain ҳамчун **Django app** бо интерфейси ошкор (public API) ва пинҳонии (private) дохилӣ.
- Ҷорӣ кардани **dependency rule**-и якҷониба (acyclic) — кӣ ба кӣ метавонад вобаста бошад.
- Муайян кардани **ягона роҳи иҷозатдодашудаи** коммуникацияи байнидоменӣ: **service layer** (синхронӣ) + **domain events** (асинхронӣ). **Direct ORM reach-in** ба model-и domen-и бегона — **манъи қатъӣ**.
- Нишон додани **shared kernel** (`common`) — чӣ ба он мансуб аст ва чӣ не.
- Пешниҳоди **extraction path** — чӣ гуна дар оянда як domen-ро ба service-и мустақил бе аз нав навиштани мантиқ ҷудо кардан мумкин аст.

Ин ҳуҷҷат **decision-doc + guardrail** аст; ҳангоми ҳар PR-и нав, барномасоз бояд ба dependency rule ва cross-domain rule-и ин ҷо риоя кунад.

---

## 2. Scope

**In scope:**
- Сохтори кодии backend (Python + Django + DRF + Channels + Celery) ҳамчун modular monolith.
- Қоидаҳои марз, вобастагӣ ва коммуникацияи байни domain-ҳо.
- Нақши `common` (shared kernel) ва enforcement-и қоидаҳо (linter/import-guard/test).
- Стратегияи транзаксия дар дохили як monolith ва ҷои марзи eventual consistency.
- Тайёрӣ ба ҷудошавии оянда (seam-ҳо), бе амалисозии микросервис ҳоло.

**Out of scope (ин ҷо не):**
- Матни пурраи event catalog, envelope ва delivery → [./event-architecture.md](./event-architecture.md).
- Multi-tenancy (shared DB + shared schema, `company_id`, TenantScopedManager) — ин ҷо танҳо ишора; тафсил дар domain-companies/accounts ва threat-model.
- Frontend monorepo (Next.js) — сохтори алоҳида, ин ҳуҷҷат танҳо backend-ро дар бар мегирад.
- Deployment/infra воқеӣ (Docker, CI/CD, scaling) → [../10-infrastructure/](../10-infrastructure/) *(планшуда)*.
- Микросервис ҳамчун амалисозӣ — **NOT IN MVP** (танҳо extraction seam-ҳо).

---

## 3. Actors

Ин ҳуҷҷат ба engineering-и дохилӣ нигаронида шудааст; «actors» дар ин ҷо нақшҳои техникӣ мебошанд:

| Actor | Тавсиф | Муносибат бо ин ҳуҷҷат |
|---|---|---|
| Backend engineer | нависандаи domain app-ҳо | бояд dependency + cross-domain rule-ро риоя кунад |
| Architect / tech lead | нигаҳбони boundary-ҳо | тасдиқи истисноҳо, азнавдидани dependency graph |
| Reviewer (PR) | код-ревюер | рад кардани direct ORM reach-in ва import-и мамнӯъ |
| CI / import-linter | автомат | enforcement-и қоидаҳо (ниг. §11, §17) |
| Platform/DevOps | оянда | ҳангоми extraction — ҷудо кардани deployment |

---

## 4. Definitions

| Истилоҳ | Маъно дар BuildHub |
|---|---|
| **Monolith** | Ҳама код дар **як codebase** ва **як deployment/process group** (web + worker + beat + ws аз ҳамон image) иҷро мешавад. |
| **Modular monolith** | Monolith, ки ба **модулҳои сахтмарзӣ** (Django apps = domains) тақсим шуда, байнашон қоидаи вобастагии қатъӣ дорад. |
| **Big-ball-of-mud** | Monolith бе марз — ҳар файл ба ҳар model дастрасӣ дорад; anti-pattern-и мо аз он мегурезем. |
| **Domain (модуль)** | Як бахши мантиқии бизнес = як Django app (мас. `bookings`, `payments`). Марзи transaction ва ownership. |
| **Public API (domain)** | Танҳо роҳи иҷозатдодашудаи дастрасии беруна ба domain: `services.py`, `events.py`, `dto.py`, `selectors.py` (read). |
| **Private (domain)** | `models.py`, `managers.py`, `internal/*` — **берун аз domain дастнорас**. |
| **Service layer** | Функсияҳои usecase-и domain, ки транзаксия, invariant ва ваколатро идора мекунанд; нуқтаи вуруди cross-domain-и синхронӣ. |
| **Domain event (событие)** | Далели рухдодаи гузашта (`booking.confirmed`), ки domain-и дигар ба он ба таври асинхронӣ (Celery) реаксия мекунад. |
| **Shared kernel** | `common` app — код ва абстраксияҳое, ки ҳама domain истифода бурда метавонанд (ниг. §7). |
| **Dependency rule** | Граф вобастагии **acyclic** ва якҷониба: танҳо ба `common` ва ба «поёнтар». |
| **Reach-in** | Дастрасии мустақими ORM/model-и domen-и бегона аз берун — **манъ**. |
| **Seam** | Ҷои табиии буриш, ки баъдтар service ҷудо карданро осон мекунад. |

---

## 5. Business rules (қоидаҳои сохторӣ)

Ин қоидаҳо **ҳатмӣ** ва enforce-шаванда мебошанд (ниг. §11, §17):

- **BR-MM-1 — Як deployment.** Тамоми Core ҳамчун як codebase build ва deploy мешавад. Web, Celery worker, Celery Beat ва Channels аз ҳамон image, вале раванди (process) ҷудо. Микросервис дар MVP нест.
- **BR-MM-2 — Domain = Django app.** Ҳар domain як app-и мустақил бо boundary-и ошкор. Model-и як domain ба app-и худаш мансуб.
- **BR-MM-3 — Танҳо public API берун.** Дастрасии байнидоменӣ **фақат** тавассути `services.py` / `selectors.py` / `events.py` / `dto.py`. Import-и `models`/`managers`/`internal` аз domen-и бегона манъ.
- **BR-MM-4 — Direct ORM reach-in манъ.** `Booking.objects.filter(...)` дар domen-и `contracts` — **манъ**. Ба ҷои он `bookings.services.get_booking(...)` ё event.
- **BR-MM-5 — Dependency acyclic.** Граф вобастагӣ давр надорад. `A→B` ва `B→A` дар як лаҳза манъ; агар лозим бошад — тавассути event инверсия кунед.
- **BR-MM-6 — Танҳо ба `common` ва поёнтар.** Ҳар domain метавонад ба `common` ва ба domain-ҳои дараҷаи поёнтар (ниг. §7 layering) вобаста шавад, на ба болотар.
- **BR-MM-7 — Транзаксия дар як domain.** Як usecase атомӣ бояд дар **як domain + як DB transaction** ҷо шавад. Ҳамоҳангии байнидоменӣ = **eventual consistency** тавассути event, на distributed transaction.
- **BR-MM-8 — `common` бизнес-логика надорад.** `common` танҳо абстраксия/утилита; вай ба ҳеҷ domain вобаста нест ва бизнес-қоидаро намедонад.
- **BR-MM-9 — Tenant scope ҳама ҷо.** Ҳар query дар ҳар domain тавассути `TenantScopedManager` (`company_id`) филтр мешавад; cross-tenant reach = CRITICAL (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)).
- **BR-MM-10 — Истисно танҳо бо ADR.** Ҳар вайронкунии қоидаи боло танҳо бо ADR-и нав (ё навсозии [ADR-001](../14-decisions/ADR-001-modular-monolith.md)) ва тасдиқи architect иҷозат дода мешавад.

---

## 6. Чаро Modular Monolith (rationale / trade-off / risk / alternative)

Ин бахши марказии қарор аст. Мувофиқи [ADR-001](../14-decisions/ADR-001-modular-monolith.md).

### 6.1 Rationale (чаро маҳз ин)

- **Тим ва марҳила.** Phase 1 = Core; тими хурд. Microservice overhead-и operational (deploy-и сершумор, network, distributed tracing, saga) барои тими хурд **қотили суръат** аст.
- **Транзаксияи қавӣ.** Booking→Contract→Payment занҷири invariant-и сахт дорад (single-active-booking, optimistic locking, ledger). Дар як DB ин бо `SELECT FOR UPDATE` + ACID транзаксия **оддӣ ва боэътимод** ҳал мешавад; дар микросервис ин saga/2PC-и мураккаб мешуд.
- **Марзҳо ҳанӯз ноустувор.** Дар марҳилаи барвақт domain boundary-ҳо тағйир меёбанд. Тағйири марз дар monolith = refactor-и код; дар микросервис = тағйири contract-и шабака + migration-и маълумот — **хеле гаронтар**.
- **Як codebase, як refactor.** Тағйироти cross-cutting (auth, audit, tenant scope) дар як ҷо иҷро мешавад.
- **Модулҳо, вале дисциплина.** Бо dependency rule + import-linter мо **бартарии микросервис (марз)**-ро бе **нархи он (шабака)** мегирем.
- **Роҳи оянда кушода.** Seam-ҳои service/event имрӯз гузошта мешаванд; агар domain-е воқеан ба scaling/тими алоҳида ниёз дошта бошад, онро баъдтар мебарорем (ниг. [../13-future/future-service-extraction.md](./future-service-extraction.md)).

### 6.2 Trade-off (чиро қурбон мекунем)

- **Scaling дар сатҳи domain нест** — тамоми monolith якҷоя scale мешавад (метавон horizontal replica, вале не per-domain).
- **Blast radius** — deploy-и нодуруст метавонад ба тамоми система таъсир кунад (як process group).
- **Изоляцияи хатогӣ заифтар** — memory leak/CPU дар як domain ба ҳама таъсир мекунад.
- **Дисциплина дасткорӣ** — марз танҳо бо код+linter нигоҳ дошта мешавад, на бо шабака; агар enforcement суст шавад, ба big-ball-of-mud лағжидан мумкин.

### 6.3 Risk + mitigation

| Risk | Таъсир | Mitigation |
|---|---|---|
| Лағжиш ба big-ball-of-mud (import-и мамнӯъ) | марзҳо мемиранд | import-linter дар CI (§17), review-и қатъӣ, layering-и §7 |
| Coupling пинҳон тавассути shared model | ҷудошавӣ ғайриимкон | reach-in манъ; `common` бе бизнес-логика (BR-MM-8) |
| Monolith хеле калон/суст build/тест | суръати тим | тестҳои per-app, seam-ҳо барои баъдтар буридан |
| Як domain тамоми системаро meҷӯшонад | availability | resource limit, оянда extract-и «пуршиддат» domain |
| Cross-tenant leak дар shared DB | CRITICAL | TenantScopedManager + middleware + тест (BR-MM-9) |

### 6.4 Alternatives рад-шуда

| Alternative | Чаро рад шуд |
|---|---|
| **Microservices аз аввал** | Overhead-и operational, distributed transaction, марзи ноустувор — барои тими хурд/марҳилаи барвақт номувофиқ. Оператсионалӣ гарон, суръатро мекушад. Оянда — интихобӣ, ниг. [future-service-extraction](./future-service-extraction.md). |
| **Big-ball-of-mud monolith** (бе марз) | Тез оғоз, вале зуд ба coupling+regression оварда, ҷудошавӣ ва тестро ғайриимкон мекунад. Рад. |
| **Serverless/FaaS** | Long-lived транзаксия, WS (Channels), Celery worker-и доимӣ — ба модели FaaS хуб намешинанд; cold-start ва vendor lock. Рад. |
| **Modular monolith (интихоби мо)** | Тавозуни беҳтарин: марз + дисциплина ҳозир, микросервис оянда ҳангоми зарурат. **Accepted.** |

---

## 7. Data model / сохтори код (boundary + layering)

Ин ҷо «data model» = **сохтори модулӣ ва graph вобастагӣ**, на table-и SQL (онҳо дар [../05-data/entity-catalog.md](../05-data/entity-catalog.md)).

### 7.1 Layering (сатҳҳо; вобастагӣ танҳо ба поён)

```
L0  common (shared kernel)            ← ба ҳеҷ domain вобаста нест
L1  platform: companies, accounts-memberships, subscriptions, documents, notifications, audit
L2  catalog:  properties (Project→Building→Block→Entrance→Floor→Unit), pricing
L3  sales:    crm(leads), clients, bookings, approvals(discount), contracts
L4  finance:  payments, finance, receipts
L5  ops/read: analytics, imports-exports, support, tasks-daily-reports
```

**Қоида (dependency rule):** domain-и сатҳи `Ln` метавонад **фақат** ба `common` ва ба domain-ҳои `L<n` (поёнтар) вобаста шавад. Мисол: `bookings (L3)` метавонад `properties (L2)`-ро (тавассути service) занг занад; вале `properties` ба `bookings` **вобаста нест** — ба ҷои он `properties` ба event-и `booking.confirmed` reaksia мекунад (инверсия).

> Эзоҳ: рақами дақиқи layer-и ҳар domain метавонад ҳангоми таҳия тасҳеҳ шавад — ниг. **Open Question O-MM-1** (§19). Принсип (acyclic, танҳо поён + `common`) устувор аст.

### 7.2 Сохтори як domain app (стандартӣ)

```
domains/bookings/
  __init__.py
  apps.py
  models.py          # PRIVATE — берун дастнорас
  managers.py        # PRIVATE — TenantScopedManager
  services.py        # PUBLIC  — usecase, транзаксия, invariant
  selectors.py       # PUBLIC  — read-only query (безопасный для чтения)
  events.py          # PUBLIC  — эълони/подписка ба domain event
  dto.py             # PUBLIC  — data transfer object (бе ORM leak)
  api/               # DRF views/serializers/urls (танҳо services/selectors-ро занг мезананд)
  tasks.py           # Celery tasks (async usecase)
  handlers.py        # event handler-ҳои domain-ҳои дигар
  internal/          # PRIVATE — ёрирасон
  tests/
```

**Публичӣ (иҷозат аз берун):** `services`, `selectors`, `events`, `dto`.
**Приватӣ (манъ аз берун):** `models`, `managers`, `internal`, `api` (танҳо тавассути HTTP).

### 7.3 Boundary-и ҳар domain (ownership)

| Domain (app) | Layer | Ownership (model-и асосӣ) | Public API (мисол) |
|---|---|---|---|
| `common` | L0 | абстраксия: BaseModel, `company_id` mixin, TenantScopedManager, Money, event bus, errors, audit hook | утилита, бе бизнес |
| `companies` | L1 | Company(=Tenant), Branch | `get_company`, `resolve_tenant` |
| `accounts-memberships` | L1 | User, Membership, Role, Permission | `has_perm`, `get_membership` |
| `subscriptions` | L1 | Plan, Subscription | `is_feature_enabled` |
| `documents` | L1 | File metadata, signed URL | `issue_signed_url`, `attach` |
| `notifications` | L1 | Notification, channel | `notify(...)` (event handler) |
| `properties` | L2 | Project, Building, Block, Entrance, Floor, **Unit**, Pricing, Chessboard | `get_unit`, `reserve_unit_status`, `list_available` |
| `crm` | L3 | Lead, Activity | `create_lead`, `qualify` |
| `clients` | L3 | Client | `get_client`, `create_client` |
| `bookings` | L3 | Booking | `create_booking`, `convert`, `release` |
| `approvals` | L3 | Discount approval request | `request_approval`, `decide` |
| `contracts` | L3 | Contract, PaymentSchedule | `create_contract_from_booking` |
| `payments` | L4 | Payment (ledger), Receipt | `record_payment`, `get_balance` |
| `finance` | L4 | ledger, сторно (reversal) | `post_entry`, `reverse` |
| `analytics` | L5 | read-model/dashboard | `dashboard_summary` (танҳо read) |
| `imports-exports` | L5 | Excel import job | `start_import` |

> Пурраи рӯйхат → [../03-domains/](../03-domains/). Entity-ҳо → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

---

## 8. Workflow — коммуникацияи cross-domain

Танҳо **ду роҳ**-и иҷозатдодашуда мавҷуд аст. **Reach-in манъ.**

### 8.1 Синхронӣ — service layer (call вниз/поён)

Вақте як domain дар **ҳамон request/транзаксия** ба натиҷаи domen-и поёнтар ниёз дорад:

```python
# domains/contracts/services.py   (L3 → L2, иҷозат)
from domains.properties import services as properties_services
from domains.bookings import services as booking_services

def create_contract_from_booking(*, booking_id, actor, company_id):
    with transaction.atomic():
        booking = booking_services.lock_and_get(booking_id, company_id)   # public API
        unit    = properties_services.get_unit(booking.unit_id, company_id)
        # ... invariant + сохтани Contract дар domen-и худамон
        contract = Contract.objects.create(company_id=company_id, ...)
    return contract
```

Қоида: **ҳеҷ гоҳ** `from domains.bookings.models import Booking`. Танҳо `services`/`selectors`/`dto`.

### 8.2 Асинхронӣ — domain event (reaksия, инверсия боло)

Вақте domen-и поёнтар набояд ба болотар вобаста шавад (мас. `properties` набояд `bookings`-ро донад), инверсия тавассути event:

```
[bookings]  --emit-->  event "booking.confirmed" {booking_id, unit_id, company_id}
                              |
                     (event bus / Celery)
                              |
[properties].handlers  --> unit_status = RESERVED   (в собственной транзакции)
[notifications].handlers --> notify client
[analytics].handlers   --> update read-model
```

- Emit дар дохили ҳамон транзаксияи manzil (transactional outbox — тавсия) то «emit-then-rollback» рух надиҳад.
- Handler дар **транзаксияи алоҳида** (eventual consistency, BR-MM-7).
- Envelope, delivery, at-least-once, idempotency-и handler → [./event-architecture.md](./event-architecture.md).

### 8.3 Қоидаи интихоб: service ё event?

| Ҳолат | Истифода |
|---|---|
| Ба натиҷа **ҳозир** ниёз дорӣ ва domen поёнтар аст | **service call** (§8.1) |
| Реаксия ба далели гузашта, domen набояд вобаста шавад, боло→поён нашояд | **event** (§8.2) |
| Ду domain ба ҳамдигар ниёз доранд (давр) | **event** (инверсия) — service-и дуҷониба манъ (BR-MM-5) |
| Кори вазнин/оҳиста (notification, import, index) | **event → Celery task** |

---

## 9. Permissions

- Сохтори modular monolith ба худ permission-и корбарӣ надорад; вале **enforcement-и boundary** нақшҳои техникӣ дорад (§3).
- Дар runtime, ваколати корбар (RBAC + scope) дар **service layer** санҷида мешавад, на дар API view танҳо — то ҳар нуқтаи вуруд (HTTP, Celery, event handler) ҳимоя шавад.
- Permission model (`domain.action`) ва matrix → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Роллҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 10. Events

- Domain event-ҳо **асоси коммуникацияи асинхронии** байнидоменӣ мебошанд (§8.2).
- Номгузорӣ: `domain.past_tense` (мас. `booking.confirmed`, `contract.signed`, `payment.recorded`).
- Ҳар event: `company_id` (tenant), `request_id`, `actor`, payload-и минималӣ (ID-ҳо, на ORM object).
- Каталоги пурраи event, envelope, delivery guarantee, WS bridge → [./event-architecture.md](./event-architecture.md) ва [../06-api/websocket-events.md](../06-api/websocket-events.md).

---

## 11. Validation (enforcement-и қоидаҳо)

Марз танҳо вақте воқеӣ аст, ки **автомат** тафтиш шавад:

- **Import-linter** (ё сохта) дар CI: контракт-ҳо —
  - `common` набояд ба ягон `domains.*` import кунад (BR-MM-8).
  - `domains.<X>` набояд `domains.<Y>.models` / `.managers` / `.internal`-ро import кунад (BR-MM-3/4).
  - Граф вобастагии `domains.*` бояд acyclic бошад (BR-MM-5); layering-и §7 риоя шавад.
- **Тести меъморӣ** (architecture test): скан-и AST — рад кардани `.objects.` дар болои model-и бегона.
- **Review checklist:** ҳар PR-и cross-domain — оё service/event истифода шуд? оё tenant scope ҳаст?
- **DB constraint:** `company_id NOT NULL` + index; invariant-ҳои cross-row (single-active-booking) → [../05-data/invariants.md](../05-data/invariants.md).

---

## 12. Edge cases

- **Вобастагии даврӣ (A↔B) пайдо шуд.** → инверсия тавассути event; агар ғайриимкон — марзи domain нодуруст кашида шуда, refactor лозим (ниг. O-MM-1).
- **Usecase ду domain-ро атомӣ мехоҳад (мас. Contract + Payment).** → ё дар як domain ҷамъ (aggregate), ё saga-и дохилӣ бо compensating action; distributed 2PC манъ (BR-MM-7).
- **Handler-и event нобарор шуд.** → retry (Celery) + idempotency; read-model метавонад муваққатан ақиб монад (eventual consistency).
- **Domen-и нав лозим.** → сатҳи layer-ро муайян кунед, boundary + public API-ро аз аввал созед; reach-in ба domain-и мавҷуда нагузоред.
- **«Танҳо як query-и хурд аз model-и бегона».** → ҳамеша тавассути `selectors` — истисно нест (BR-MM-4).

---

## 13. Failure scenarios

| Сенария | Оқибат | Роҳи ҳал |
|---|---|---|
| Import-и мамнӯъ ба CI даромад | coupling пинҳон | import-linter fail → PR блок |
| Emit-then-rollback (event баъд аз rollback) | ҳолати номувофиқ | transactional outbox / emit дар `on_commit` |
| Handler дубора иҷро шуд (at-least-once) | эффекти такрорӣ | idempotency key дар handler (§10, event-arch) |
| Reach-in cross-tenant | CRITICAL leak | TenantScopedManager + тест; ниг. threat-model |
| Monolith-и як process афтид | availability | replica-и horizontal, health-check, graceful restart |
| Circular service call дар runtime | deadlock/recursion | dependency rule + architecture test пеш аз merge |

---

## 14. Security

- **Tenant isolation** — асоси амният дар shared DB + shared schema: ҳар query бо `company_id` тавассути TenantScopedManager; cross-tenant = CRITICAL. → [../08-security/threat-model.md](../08-security/threat-model.md).
- **AuthZ дар service layer** — ваколат дар мантиқ, на танҳо дар view, то Celery/event-ҳо ҳам ҳимоя шаванд (§9).
- **Марз ҳамчун ҳимоя** — reach-in манъ coupling-ро кам ва сатҳи ҳамлаи дохилиро маҳдуд мекунад.
- **Audit** — ҳар mutation-и service append-only audit_log мебарорад (actor, company, action, entity, old/new, request_id, ip). → сохтори audit дар DECISIONS.

---

## 15. Audit

- Ҳар usecase-и mutating дар service layer бояд ба **append-only `audit_log`** сабт кунад (яктарафа, immutable).
- Cross-domain event-ҳо `request_id`-ро мебаранд, то занҷири амал (trace) дар audit ба ҳам пайваст шавад.
- Тағйири марз/dependency қоида — тавассути ADR + [../CHANGELOG.md](../CHANGELOG.md) сабт мешавад (audit-и меъморӣ).

---

## 16. Performance

- **Бартарӣ:** in-process service call = бе network latency; транзаксияи ягона; join дар як DB.
- **Async:** кори вазнин (import, notification, index, analytics) ба **Celery** мегузарад, то request-и синхронӣ сабук монад.
- **Read-model:** `analytics` (L5) ба event гӯш дода, read-model-и худро нигоҳ медорад — dashboard-и тез бе join-и вазнин ба domain-и транзаксионӣ.
- **Хатар:** monolith якҷоя scale мешавад; агар як domain «пуршиддат» шавад (мас. public catalog read), онро аввал бо cache (Redis) ва баъд ҳамчун seam барои extract ҷудо мекунем (§18).

---

## 17. Testing

- **Architecture tests (ҳатмӣ):** import-linter contract-ҳо + AST-скан барои reach-in; дар CI, merge-blocking.
- **Per-domain unit tests:** ҳар domain мустақил тест мешавад; вобастагиҳои cross-domain **mock** мешаванд дар сатҳи public API (service/selectors) — на дар model.
- **Contract test барои event:** producer event-и мувофиқ ба schema мебарорад; consumer handler idempotent аст.
- **Integration test:** занҷири ҳақиқӣ (booking→contract→payment) дар як транзаксия/як DB.
- **Tenant isolation test:** санҷиши он ки query-и domen-и A ба маълумоти company-и дигар нарасад.

---

## 18. Чӣ гуна баъдтар service ҷудо кардан (extraction path)

Modular monolith **тайёрии микросервис** аст, на монеаи он. Seam-ҳои имрӯза (public API + event) буриши ояндаро осон мекунанд. Тафсили пурра → [../13-future/future-service-extraction.md](./future-service-extraction.md).

**Триггерҳо (кай ба фикри extract афтем):** як domain scaling-и ҷудогона мехоҳад · тими алоҳида онро соҳиб мешавад · deploy-и мустақил лозим · profile-и resource ба куллӣ фарқ мекунад. Бе яке аз инҳо — extract накунед (YAGNI).

**Қадамҳо (пешниҳодӣ):**
1. **Seam-ро тоза кун.** Мутмаин шав, ки ҳама дастрасӣ ба domain танҳо тавассути `services`/`selectors`/`events` мегузарад (reach-in сифр). Ин пешшарти №1 аст.
2. **Public API-ро stable кун.** DTO-ҳоро озод аз ORM object кун; contract-и service-ро ҳуҷҷатбандӣ кун.
3. **Async-ро аввал.** Ҳама коммуникацияи ба event табдилшаванда → event; синхрони боқимонда camaш кам.
4. **Маълумотро ҷудо кун.** Table-ҳои domain-ро муайян кун; cross-domain FK-ро ба ID-и логикӣ (бе DB FK) иваз кун; `company_id`-ро нигоҳ дор.
5. **Anti-corruption layer.** In-process service call-ро бо client (HTTP/gRPC) иваз кун, вале ҳамон интерфейс; истеъмолкунандагон тағйир намебинанд.
6. **Event bus-и берунӣ.** Event-и дохилиро ба broker-и байнихидматӣ (Redis Streams/Kafka) кӯч кун; envelope нигоҳ дошта шавад.
7. **Deploy-и мустақил.** Domain-ро ба service ҷудо кун; strangler-fig — тадриҷан trafik-ро гардон.
8. **Consistency.** Ҷои транзаксияи ягона акнун saga мешавад; compensating action-ро ҳатмӣ кун.

**Осонтарин номзадҳо (seam-и тоза):** `notifications`, `analytics`, `imports-exports`, `documents` (файл/signed URL) — камтар транзаксия-пайванд.
**Сахттарин (аз аввал не бурдан):** `bookings`/`contracts`/`payments` — invariant-и сахти транзаксионӣ доранд; онҳоро якҷоя нигоҳ доред.

---

## 19. Risks & Open Questions

**Risks** — ниг. §6.3 (лағжиш ба mud, blast radius, coupling пинҳон, cross-tenant).

**Open Questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-MM-1** — Layer-и дақиқи ҳар domain (§7.1) ҳанӯз пешниҳодист; тартиби ниҳоӣ ҳангоми таҳияи domain-ҳо тасдиқ мешавад.
- **O-MM-2** — Абзори enforcement: `import-linter` (Python) ё architecture-test-и худсохт? (§11, §17).
- **O-MM-3** — Transactional outbox аз аввал ё баъдтар? (эмит-then-rollback-ро пешгирӣ мекунад, вале мураккабӣ меафзояд) — ниг. [./event-architecture.md](./event-architecture.md).
- **O-MM-4** — Оё `common` ба зер-package (`common.tenancy`, `common.money`, `common.events`) тақсим шавад то худи shared kernel сергузашт нашавад?

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-MM-1** — Тим дар Phase 1 хурд; ба operational overhead-и микросервис тайёр нест (асоси интихоб).
- **A-MM-2** — PostgreSQL-и ягона барои ҳама domain-и Core кофист (scaling амудӣ + read-replica то extraction).

---

## 20. Acceptance criteria

Ин ҳуҷҷат/қоида «иҷрошуда» ҳисоб мешавад, вақте:

- [ ] Ҳар domain як Django app бо сохтори §7.2 (public/private ҷудо) аст.
- [ ] `import-linter` (ё эквивалент) дар CI фаъол ва merge-blocking; контракт-ҳои §11 сабзанд.
- [ ] Ҳеҷ `.<Model>.objects` cross-domain дар кодбейс нест (architecture test сабз).
- [ ] Ҳар коммуникацияи cross-domain тавассути service ё event аст (reach-in сифр).
- [ ] Граф вобастагии `domains.*` acyclic ва танҳо ба `common`+поён (§7.1).
- [ ] `common` ба ягон domain import намекунад ва бизнес-логика надорад.
- [ ] Ҳар query дорои tenant scope (`company_id`); тести cross-tenant leak сабз.
- [ ] [ADR-001](../14-decisions/ADR-001-modular-monolith.md) ба ин ҳуҷҷат ва ба [future-service-extraction](./future-service-extraction.md) link дорад.

---

*Марбут:* [ADR-001](../14-decisions/ADR-001-modular-monolith.md) · [event-architecture.md](./event-architecture.md) · [future-service-extraction.md](./future-service-extraction.md) · [../02-product/modules.md](../02-product/modules.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../08-security/threat-model.md](../08-security/threat-model.md)
