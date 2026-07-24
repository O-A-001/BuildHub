# ADR-001 — Architecture Style: Modular Monolith

| Майдон | Қимат |
| --- | --- |
| **ID** | ADR-001 |
| **Title** | Backend architecture style — Modular Monolith (Django) |
| **Status** | **Accepted** |
| **Date** | 2026-07-25 |
| **Phase** | Phase 1 — BuildHub Core |
| **Deciders** | Principal Architect, Backend Lead |
| **Review date** | 2027-01-31 (ё ҳангоми расидан ба ~50 tenant / >8 backend developer) |
| **Supersedes** | — |
| **Superseded by** | — |

> **Формат:** ин ADR формати стандартиро пайравӣ мекунад: Context → Decision → Alternatives (бо rationale) → Consequences → Risks → Mitigations → Review. Регистри марказӣ → [`../DECISIONS.md`](../DECISIONS.md). Матни меъмории амалиётӣ → [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md).

---

## 1. Context (замина)

BuildHub як **multi-tenant SaaS** барои ширкатҳои сохтмонӣ ва девелоперон аст. Phase 1 (Core) як домени калон ва ба ҳам вобастаро дар бар мегирад: `properties` (Project→Building→Block→Entrance→Floor→Unit), `crm` (Lead/Client/Activity), `bookings`, `contracts`, `payments`/`finance`, `companies`/`accounts-memberships`, `documents`, `notifications`, `audit` ва ғ. — ниг. [`../03-domains/`](../03-domains/).

Хусусиятҳое, ки ба интихоби услуби меъморӣ таъсир мерасонанд:

- **Тими хурд** дар оғоз (якчанд backend developer), суръати рушд > масштаби экстремалӣ.
- **Транзаксияҳои қавӣ ба ҳам вобаста**: масалан `Booking → Discount approval → Contract → Payment schedule → Payment/Receipt` бояд дар доираи **як транзаксияи ACID** ё бо инвариантҳои қатъӣ иҷро шаванд (money = ledger-like, immutable) — ниг. [`../05-data/invariants.md`](../05-data/invariants.md).
- **Shared DB + shared schema** multi-tenancy (ниг. [ADR-002](ADR-002-multi-tenancy.md)) — як database, ки cross-cutting query-ро содда мекунад.
- Ниёз ба **тартиби қатъии вобастагӣ** байни доменҳо, то бо мурури вақт система ба «big ball of mud» табдил наёбад.
- Дар оянда (Phase Operations/Intelligence) эҳтимоли **ҷудо кардани баъзе домен** ба сервиси алоҳида (масалан AI/analytics) — ниг. [`../04-architecture/future-service-extraction.md`](../04-architecture/future-service-extraction.md).

Савол: **Modular Monolith** vs **Microservices** vs **классикии (unstructured) Monolith**?

---

## 2. Decision (қарор)

BuildHub Backend ҳамчун **Modular Monolith дар Django** сохта мешавад — **як deployable unit (як codebase, як process group)**, вале дарунан ба **модулҳои домении ҷудошуда** тақсим карда мешавад.

**Қоидаҳои сохторӣ (ҳатмӣ):**

1. **Домен = Django app.** Ҳар домен (масалан `bookings`, `payments`, `crm`) як Django app-и алоҳида бо марзи возеҳ аст.
2. **Dependency rule қатъӣ.** Домен танҳо метавонад ба:
   - `common` (utilities, base classes, TenantScopedManager, event bus) ва
   - доменҳои **поёнтар** дар граф вобаста шавад.
   Граф бояд **ациклӣ (DAG)** бошад — вобастагии даврӣ манъ.
3. **Cross-domain фақат тавассути service layer + domain events.** Домен ба домени дигар танҳо ба воситаи **public service interface** ё **domain event** муроҷиат мекунад.
4. **Direct ORM reach-in манъ (CRITICAL).** Домен-A **набояд** модели домен-B-ро import карда, `B.objects.filter(...)` кунад. Дастрасӣ ба маълумоти домени дигар танҳо тавассути service layer-и он домен.
5. **Ҳар домен структураи стандартӣ дорад:** `models/`, `services/` (business logic), `selectors/` (read), `api/` (DRF serializers+views), `events.py`, `tasks.py` (Celery), `permissions.py`.
6. **Транзаксия дар service layer** идора мешавад (`@transaction.atomic`), на дар view.

**Микросервис барои Phase 1 РАД карда мешавад.** Ниг. §3.

Тафсилоти амалиётӣ (структура, event bus, тарзи offloading) → [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md), [`../04-architecture/component-architecture.md`](../04-architecture/component-architecture.md), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).

---

## 3. Alternatives considered (алтернативаҳо бо rationale)

### 3.1 Microservices (рад шуд барои Phase 1)

Ҳар домен ё гурӯҳи домен = сервиси мустақил бо database-и худ, ки тавассути network (REST/gRPC/message bus) муошират мекунад.

- **Rationale барои рад:**
  - **Тими хурд** наметавонад operational overhead-и даҳҳо сервис (CI/CD, observability, service mesh, versioning) -ро бардорад.
  - **Транзаксияи тақсимшуда:** `Booking→Contract→Payment` ба **saga/eventual consistency** табдил меёбад — мураккабии азим ва хатари ноустувории молиявӣ дар ҷое, ки ба ACID ниёз аст.
  - **Distributed data:** query-ҳои cross-domain (масалан chessboard/dashboard, ки properties+bookings+payments-ро муттаҳид мекунад) ба join-и байнисервисӣ табдил меёбанд — суст ва мураккаб.
  - Multi-tenancy бо shared DB ([ADR-002](ADR-002-multi-tenancy.md)) бо як database осонтар нигоҳ дошта мешавад.
- **Trade-off, ки аз даст медиҳем:** масштабпазирии мустақили домен, изолятсияи failure, стеки технологии гуногун барои ҳар сервис.
- **Кай бознигарӣ мекунем:** вақте домени мушаххас (масалан AI/analytics, imports) масштаб ё изолятсияи алоҳида талаб кунад — он гоҳ **тибқи қоидаҳои modular** ҷудо мешавад (strangler). Роҳ → [`../04-architecture/future-service-extraction.md`](../04-architecture/future-service-extraction.md).

### 3.2 Классикии Monolith (unstructured, рад шуд)

Як Django project бидуни марзи қатъии домен — модулҳо озодона моделҳои якдигарро import мекунанд.

- **Rationale барои рад:** дар кӯтоҳмуддат тезтар, вале зуд ба **big ball of mud** табдил меёбад: coupling пинҳон, тағйирот хатарнок, тестпазирӣ паст, ҷудо кардани оянда ғайриимкон. Барои домени молиявии ҳассос (ledger, audit) қабулнашаванда.
- **Trade-off:** соддагии аввалия — вале қарзи техникӣ зуд ҷамъ мешавад.

### 3.3 Modular Monolith (ИНТИХОБШУДА)

- **Rationale барои қабул:** тавозуни беҳтарин барои Phase 1 —
  - **як deployment**, як транзаксия, як database → соддагии operational ва дурустии молиявӣ;
  - **марзи возеҳи домен** → codebase тоза, тестпазир, ба тағйирот тобовар;
  - **роҳи миграция ба сервис**: азбаски марзҳо аллакай возеҳанд, ҷудо кардани домен дар оянда бо хавфи камтар имконпазир аст.

---

## 4. Consequences (оқибатҳо)

**Мусбат:**
- Як codebase, як pipeline; onboarding-и developer содда.
- Транзаксияҳои ACID байни доменҳо бидуни saga.
- Refactoring дар дохили монолит осон (compile-time/import-time хатоҳо намоён).
- Марзҳои возеҳ → тестпазирӣ ва ояндаи service-extraction.

**Манфӣ / нарх:**
- **Масштаби мустақили домен нест** — ҳама дар як process масштаб мешавад (ҷуброн: horizontal scaling-и тамоми app + offloading ба Celery). Ниг. [`../04-architecture/scalability.md`](../04-architecture/scalability.md).
- Интизом лозим: dependency rule бояд бо tooling/review иҷро карда шавад, вагарна афзалият аз даст меравад.
- Як codebase калон шуда метавонад — CI вақт мегирад.

**Ҳатмиятҳо, ки ин қарор бор мекунад:**
- Cross-domain communication → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).
- Ҳама коди async/scheduled → Celery ([ADR-003/backend stack](../DECISIONS.md)).

---

## 5. Risks & Mitigations (хатарҳо ва пешгирӣ)

| # | Risk | Эҳтимол/Таъсир | Mitigation |
| --- | --- | --- | --- |
| R1 | **Erosion of boundaries** — developer-ҳо direct ORM reach-in мекунанд, марз мешиканад | Баланд / Баланд | Import-linter (fitness function) дар CI; code review checklist; `services/` ҳамчун ягона нуқтаи cross-domain; ниг. [`../11-quality/`](../11-quality/) |
| R2 | **Vobastagии даврӣ** байни домен | Миёна / Баланд | DAG check дар CI; ҳангоми ниёзи дуҷониба — event (async) ба ҷои import (sync) |
| R3 | **Monolith масштаб намешавад** дар нуқтаи муайян | Паст (Phase 1) / Баланд | Stateless app + horizontal scaling; DB read-replica; Celery offload; extraction plan тайёр → [`../04-architecture/future-service-extraction.md`](../04-architecture/future-service-extraction.md) |
| R4 | **Deploy як домен = deploy ҳама** (blast radius) | Миёна / Миёна | Feature flags; тестпазирии қавӣ; canary/blue-green дар [`../10-infrastructure/`](../10-infrastructure/) |
| R5 | Транзаксияи дароз домен-ҳоро қулф мекунад | Миёна / Миёна | Транзаксияро кӯтоҳ нигоҳ доред; кори вазнинро ба Celery баъд аз commit гузаронед |

---

## 6. Review date & triggers (санаи бознигарӣ)

**Санаи бознигарии банақшагирифта: 2027-01-31.** Инчунин ин ADR-ро **зудтар** бознигарӣ кунед, агар яке рӯй диҳад:

- Тими backend аз ~8 developer зиёд шавад (coordination cost).
- Домени мушаххас профили масштаб/изолятсияи ба куллӣ фарқкунанда талаб кунад (масалан AI/analytics, real-time chessboard).
- p95 latency ё deployment blast radius ба SLO зарар расонад.

Ҳангоми бознигарӣ, натиҷа = ё нигоҳ доштани ADR-001, ё **ADR-и нав** барои ҷудо кардани домени мушаххас (ADR-001 `Superseded`/иловашуда мешавад, на нест карда).

---

## 7. Related (алоқаманд)

- Регистр → [`../DECISIONS.md`](../DECISIONS.md)
- Multi-tenancy → [ADR-002](ADR-002-multi-tenancy.md) · [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)
- Persistence → [ADR-003](ADR-003-postgresql.md)
- Меъмории домен → [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md) · [`../04-architecture/component-architecture.md`](../04-architecture/component-architecture.md)
- Events → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)
- Каталоги домен → [`../03-domains/`](../03-domains/)
- Scalability → [`../04-architecture/scalability.md`](../04-architecture/scalability.md)
- Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
