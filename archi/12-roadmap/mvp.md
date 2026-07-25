# MVP — BuildHub Core (Phase 1)

> Ҷузъи `12-roadmap`. Ин ҳуҷҷат **MVP-ро аниқ** муайян мекунад: чӣ дар дохил (In), чӣ дар берун (Out/future), deliverable-ҳо, meъёрҳои қабул (acceptance), тартиби таҳвил (tranche-ҳо) ва чӣ ҳозир **сохта намешавад**.
>
> Сарҳади расмии scope → [../00-vision/scope.md](../00-vision/scope.md) · Роадмапи умумӣ (Phase 0–12) → [master-roadmap.md](./master-roadmap.md) · Тасмимҳо → [../DECISIONS.md](../DECISIONS.md)

> **Робита бо scope.md.** [../00-vision/scope.md](../00-vision/scope.md) = **манбаи ягонаи скоуп** (In/Out/Anti-scope). Ин ҳуҷҷат ҳамон скоупро ба **пайдарпаии таҳвил** (delivery sequence) ва **acceptance** табдил медиҳад. Ҳангоми ихтилоф — scope.md афзалият дорад.

---

## 1. Purpose

Додани **таърифи ягонаи қобили таҳвили MVP**, то product + engineering бидонанд:
- маҳз кадом фичаҳо ба MVP дохиланд ва кадом deliverable онҳоро исбот мекунад;
- бо кадом тартиб (tranche) сохта мешаванд;
- кай MVP «тайёр» аст (acceptance = гардиши `lead → booking → contract → payment` пурра ва бехато).

## 2. Scope (ин ҳуҷҷат)

- **Дар дохил:** рӯйхати аниқи In/Out, deliverable барои ҳар ҳавза, acceptance-и MVP, tranche-и таҳвил, ишора ба future.
- **Дар берун:** дизайни техникӣ (→ `03-domains`, `04-architecture`), тафсили фича (→ `02-product`, `05-data`, `06-api`), санаҳо.

## 3. Таърифи MVP (як ҷумла)

> MVP = системаи дохилии ягона, ки **Excel-ро иваз мекунад** ва гардиши асосии фурӯши амволро — `Lead → Booking → Contract → Payment schedule → Payment → Receipt` — барои як ширкати сохтмонӣ (Tenant) пурра, бехато ва бо audit кор мекунонад, плюс каталоги оммавӣ ва Customer Portal-и basic.

Тафсилот: **Ивази Excel, на ивази ERP-и муҳосибӣ** ([../00-vision/scope.md §2](../00-vision/scope.md)).

---

## 4. MVP In — рӯйхати расмӣ (бо deliverable)

Ҳамоҳанг бо [../00-vision/scope.md §3](../00-vision/scope.md). Ҳар қатор: фича → deliverable-и исботкунанда.

### 4.1. Platform & Tenancy
| Фича | Deliverable |
|---|---|
| Company (Tenant), multi-tenancy (shared DB + shared schema, `company_id` дар ҳар сатр) | Provisioning-и tenant + tenant middleware + `TenantScopedManager`; тести cross-tenant = 0 |
| Users, Roles, Permissions (RBAC + scope: company/branch/project/own) | Login staff (email/username+pass, TOTP opt.); permission `domain.action`; deny-by-default |
| Audit log (append-only) | Ҳар mutation → сатр дар `audit_log` (actor, company, action, old/new, request_id, ip, ts) |
| Localization TJ + RU, Responsive web, REST API `/api/v1/` | UI дузабона; OpenAPI (drf-spectacular); unified error envelope + pagination |

### 4.2. Property & Inventory
| Фича | Deliverable |
|---|---|
| Иерархия Project→Building→Block→Entrance(подъезд)→Floor→Unit | CRUD-и tree + invariant-ҳо ([../05-data/invariants.md](../05-data/invariants.md)) |
| Unit (квартира/офис/retail/warehouse/garage/parking/other) | Модели Unit + типология + status (chessboard) |
| Unit pricing | Нархгузории Unit (Decimal, currency-aware) |
| Chessboard (шахматка) | Намоиши ҳолати ҳар Unit (free/booked/sold …) |
| Excel import | Import-и Project/Unit (create) аз Excel бо валидатсия |

### 4.3. CRM & Sales
| Фича | Deliverable |
|---|---|
| CRM: Leads, Clients, Activities | Leads (воронка), Clients (субъекти сабтшуда), Activities (лог) — терминология қатъӣ ([../GLOSSARY.md](../GLOSSARY.md)) |
| Bookings (lock + optimistic locking) | Booking бо `row_version` + `SELECT FOR UPDATE`; тести concurrency (без double-booking) |
| Discount approval | Workflow-и тасдиқи тахфиф бо transition ([../05-data/status-transitions.md](../05-data/status-transitions.md)) |
| Contracts | Модели Contract (Booking→Contract), Idempotency-Key барои эҷод |

### 4.4. Finance
| Фича | Deliverable |
|---|---|
| Payment schedules (график, рассрочка) | График вобаста ба Contract, Decimal |
| Payments (immutable, reversal/сторно) | Ledger-like immutable; коррексия = reversal, НЕ delete/update |
| Receipts | Receipt барои пардохт; намоиш дар Portal |

### 4.5. Interfaces
| Фича | Deliverable |
|---|---|
| Public catalog | Каталоги оммавии Unit-ҳои озод (public-website) |
| Basic dashboard | Дашборди асосӣ (web-dashboard) — метрикаҳои калидӣ |
| Notifications | email/SMS аз рӯи domain events ([../02-product/notification-matrix.md](../02-product/notification-matrix.md)) |
| Customer Portal (basic) | Auth phone+OTP; намоиши schedule/payment/receipt; файл signed URL (authz пеш аз signing) |

> Деталҳои permission → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · роллҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · business rules → [../02-product/business-rules.md](../02-product/business-rules.md).

---

## 5. MVP Out — чӣ ҚАТЪӢ НЕ (future)

Ин рӯйхат сареҳ аст, то таҳти фишор ворид нашавад ([../00-vision/scope.md §7 Anti-scope](../00-vision/scope.md)).

| # | Дар MVP НЕ | Ба кадом фаза | Reference |
|---|---|---|---|
| O-01 | AI / lead scoring / forecast / тавсияи нарх | Future — [master-roadmap.md P10](./master-roadmap.md) | AS-01 |
| O-02 | Ecosystem/marketplace (bank, ипотека, суғурта) | Future — P11 | AS-02 |
| O-03 | Payment gateway-и худӣ / эквайринги online | Later/Future — P9/P11 | AS-03 |
| O-04 | Микросервисҳо (modular monolith кофист) | — (қарор) | AS-04, [../DECISIONS.md](../DECISIONS.md) |
| O-05 | Муҳосибии пурра (ивази 1С) | Later (integration/export) — P8 | AS-05 |
| O-06 | BIM, Digital Twin, blockchain, drone, face recognition | Future | AS-06 |
| O-07 | No-code builder | Future | AS-07 |
| O-08 | Mobile app (Flutter) сохташуда — API mobile-ready аст, app не | Later — P9 | AS-08 |
| O-09 | Schema-per-tenant / db-per-tenant | — (қарор: shared DB+schema) | AS-09 |
| O-10 | Offline mode | Later (Open Question) | AS-10 |
| O-11 | Construction/смета/tender/supplier | Later — P7 | scope §4 |
| O-12 | BI dashboards-и пешрафта, Portal-и пешрафта | Later — P9 | scope §4 |
| O-13 | Contract-шаблонҳои ҳуқуқии расмии TJ | Later — P8 (Open Question) | scope §8 |
| O-14 | FX/конверсияи автоматии асъор (TJS↔USD) | Out (Open Question) — TJS default, USD дастгирӣ, вале авто-конверсия не | scope §8 |

---

## 6. Сарҳадҳои норавшан (In/Out — эҳтиёткорона)

Ин ҳамчун **Assumption/Open Question** сабт, НЕ факт ([../00-vision/scope.md §8](../00-vision/scope.md)):

- **Excel import: create-only ё upsert?** — Assumption: MVP = **create-only** (upsert = Open Question) → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **Portal notification:** email/SMS дар MVP; push = Open Question.
- **Сатҳи гузоришҳо:** basic dashboard + reports-catalog-и маҳдуд; BI-и пурра = Later ([../02-product/reports-catalog.md](../02-product/reports-catalog.md)).
- **Virus scan барои файл:** recommended/future, дар MVP ҳатмӣ нест.
- **Super-admin app:** provision-и tenant дар MVP; доираи пурра бо [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 7. Меъёри дохилшавӣ ба MVP (Definition of "in scope")

Фича танҳо вақте «in MVP» аст, ки **ҳамаи** инҳо дуруст бошанд ([../00-vision/scope.md §9](../00-vision/scope.md)):
1. Ба гардиши `lead → booking → contract → payment` хизмат мекунад **ё** барои платформа/бехатарӣ зарур аст.
2. Ба ҳадди ақ як персонаи асосӣ баста ([../00-vision/target-users.md](../00-vision/target-users.md)).
3. Метрикаи муваффақият дорад ([../00-vision/success-metrics.md](../00-vision/success-metrics.md)).
4. Ягон принсипро вайрон намекунад ([../00-vision/product-principles.md](../00-vision/product-principles.md)).

Агар яке нест → Later/Future.

---

## 8. Тартиби таҳвил (MVP tranches)

MVP аз рӯи dependency сохта мешавад (тафсил → [master-roadmap.md §5](./master-roadmap.md)). Ҳар tranche = vertical slice қобили демо.

| Tranche | Мазмун | Такя | Роадмап Phase |
|---|---|---|---|
| **T0** | Foundation: skeleton, CI/CD, tenancy/auth-scaffold | — | P0 |
| **T1** | Tenancy + Users + RBAC + Audit | T0 | P1 |
| **T2** | Property tree + Unit + Pricing + Chessboard + Excel import | T1 | P2 |
| **T3** | CRM: Leads, Clients, Activities, Booking, Discount approval, Contract | T2 | P3 |
| **T4** | Finance: schedule, Payment (immutable+reversal), Receipt | T3 | P4 |
| **T5** | Interfaces: catalog, dashboard, notifications, Customer Portal (OTP) | T2, T4 | P5 |
| **T6** | Hardening: security-review, perf, TJ+RU, pilot → GA | T1–T5 | P6 |

> Тартиб **қатъӣ** аст (нест Booking бе Unit; нест Payment бе Contract/schedule). Санаҳо = Open Question.

---

## 9. Acceptance — кай MVP «тайёр» аст

MVP қабулшуда, вақте **ҳамаи** инҳо сабз бошанд:

**Гардиши асосӣ (E2E, як tenant):**
- [ ] Lead сохта → ба Client табдил → Activity сабт.
- [ ] Booking бо lock; ду корбари ҳамзамон → танҳо яке муваффақ (без double-booking, optimistic locking тест).
- [ ] Discount approval: дархост → тасдиқ/рад бо transition дуруст.
- [ ] Booking → Contract (Idempotency-Key такрорро манъ мекунад).
- [ ] Payment schedule эҷод; Payment сабт (immutable); хато → reversal (сторно), НЕ delete.
- [ ] Receipt тавлид ва дар Portal дида мешавад.

**Платформа/сифат:**
- [ ] Cross-tenant query = **0** (тести автоматӣ дар CI) — CRITICAL.
- [ ] RBAC deny-by-default; permission `domain.action` эъмол мешавад.
- [ ] Ҳар mutation дар `audit_log` (append-only) сабт.
- [ ] Money = Decimal, currency-aware (TJS default, USD); ledger-invariant тест ([../05-data/invariants.md](../05-data/invariants.md)).
- [ ] Excel import (create) бо валидатсия кор мекунад.
- [ ] Public catalog Unit-ҳои озодро нишон медиҳад; Basic dashboard метрикаҳо.
- [ ] Customer Portal: phone+OTP login, намоиши schedule/payment/receipt; файл танҳо бо authz→signed URL.
- [ ] Notification (email/SMS) аз рӯи event ([../02-product/notification-matrix.md](../02-product/notification-matrix.md)).
- [ ] TJ + RU + responsive; API `/api/v1/` бо OpenAPI + unified error envelope + pagination.

**Launch:**
- [ ] Security-review баста ([../08-security/threat-model.md](../08-security/threat-model.md)).
- [ ] Pilot бо ≥1 tenant воқеӣ қабул (G6 gate → [master-roadmap.md §6](./master-roadmap.md)).

---

## 10. Риск (MVP-мушаххас)

| # | Риск | Mitigation |
|---|---|---|
| MR-01 | Scope creep аз Later/Future ба MVP | Меъёри §7 + Anti-scope §5; scope.md афзалият |
| MR-02 | Tenant isolation-и нопурра (data leak) | `TenantScopedManager` default + cross-tenant тест доимӣ (CRITICAL) |
| MR-03 | Double-booking (concurrency) | optimistic locking (`row_version`) + `SELECT FOR UPDATE` + тести concurrency |
| MR-04 | Мушкилии молиявӣ (float/delete) | Decimal + immutable ledger + reversal-only |
| MR-05 | Excel import-и дата-и ифлос | Валидатсия + create-only (upsert = OQ) |

---

## 20. Пайвандҳо

- [../00-vision/scope.md](../00-vision/scope.md) — **манбаи скоуп** (In/Out/Anti-scope)
- [master-roadmap.md](./master-roadmap.md) — Phase 0–12, dependency граф, gate-ҳо
- [../00-vision/product-principles.md](../00-vision/product-principles.md) · [../00-vision/target-users.md](../00-vision/target-users.md) · [../00-vision/success-metrics.md](../00-vision/success-metrics.md)
- [../DECISIONS.md](../DECISIONS.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../GLOSSARY.md](../GLOSSARY.md)
- [../02-product/business-rules.md](../02-product/business-rules.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../08-security/threat-model.md](../08-security/threat-model.md)
