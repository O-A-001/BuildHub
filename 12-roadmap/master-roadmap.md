# Master Roadmap — BuildHub (Phase 0 … 12)

> Ҷузъи `12-roadmap`. Ин ҳуҷҷат **пайдарпаии умумии сохтани** BuildHub-ро аз Phase 0 (омодагӣ) то Phase 12 (Ecosystem) муайян мекунад: objective, scope, вобастагиҳо (dependencies), тартиб ва релизҳои хурд (increments).
>
> Скоуп-и MVP аниқ → [mvp.md](./mvp.md) · Сарҳади расмӣ → [../00-vision/scope.md](../00-vision/scope.md) · Тасмимҳо → [../DECISIONS.md](../DECISIONS.md) · Оянда → [../13-future/](../13-future/)

> **Эзоҳ дар бораи тартиб vs вақт.** Ин роадмап **бо пайдарпаӣ ва вобастагӣ** сохта шудааст, НЕ бо санаҳои тақвимӣ. Санаҳо/дурнамои дақиқ = **Open Question** (вобаста ба ҳаҷми даста → [OQ дар поён](#19-open-questions)). Ҳар «Phase» як марҳилаи мантиқист, на спринт.

---

## 1. Purpose

Додани **як харитаи ягона** барои product + engineering, ки нишон медиҳад:
- чӣ пеш аз чӣ сохта мешавад ва **чаро** (вобастагии техникӣ ва арзишӣ);
- кадом марҳила ба кадом фазаи маҳсулот (**Core → Operations → Intelligence → Ecosystem**) тааллуқ дорад;
- кадом релизҳои хурд (increments) ҳар марҳиларо ба порчаҳои қобили таҳвил тақсим мекунанд.

Ин ҳуҷҷат **манбаи ягонаи тартиб** аст. Скоупи мундариҷа дар ҳуҷҷатҳои дигар зиндагӣ мекунад (link, не такрор).

## 2. Scope

- **Дар дохил:** марҳилабандии сатҳи баланд (Phase 0–12), objective/scope-и ҳар марҳила, dependency-граф, тартиб, increment-ҳо, gate-ҳои гузариш.
- **Дар берун:** тафсилоти фича (→ `03-domains`, `02-product`), design-и техникӣ (→ `04-architecture`), backlog-и вазифавӣ/спринт (ابزори PM), санаҳои тақвимӣ.

## 3. Харитаи фазаҳои маҳсулот ↔ Phase-ҳои роадмап

| Фазаи маҳсулот | Phase-ҳои роадмап | Мазмун |
|---|---|---|
| **Foundation** | Phase 0 | Омодагии платформа, скелет, CI/CD |
| **Core (Phase 1 маҳсулот = MVP)** | Phase 1–5 | Tenancy → Property → CRM/Sales → Finance → Interfaces/Portal |
| **Core hardening / GA** | Phase 6 | Мустаҳкамкунӣ, launch, pilot → GA |
| **Operations (Later)** | Phase 7–9 | Construction/смета, документооборот, BI, эквайринг, mobile |
| **Intelligence (Future)** | Phase 10 | AI: lead scoring, forecast, тавсияи нарх |
| **Ecosystem (Future)** | Phase 11–12 | Marketplace: bank/ипотека/суғурта; open platform/API-и берунӣ |

> MVP = **Phase 0 … 6** дар маҷмӯъ (аниқ дар [mvp.md](./mvp.md)). Ҳама чизи Phase 7+ **берун аз MVP** аст ва ҳозир **сохта намешавад** (→ [../00-vision/scope.md §7 Anti-scope](../00-vision/scope.md)).

---

## 4. Ҷадвали асосии роадмап (Phase 0–12)

Легенда вобастагӣ: «⟶ Pn» = ба Phase n такя мекунад. Легенда фаза: **C**=Core/MVP · **O**=Operations · **I**=Intelligence · **E**=Ecosystem · **F**=Foundation.

| Phase | Ном | Фаза | Objective (мақсади асосӣ) | Вобастагӣ | Релизҳои хурд (increments) |
|---|---|---|---|---|---|
| **0** | Foundation & Skeleton | F | Каркаси modular monolith, CI/CD, tenancy-scaffold, auth-skeleton — «hello tenant» кор кунад | — | 0.1 repo+CI · 0.2 Django modular skeleton+`common` · 0.3 Next.js monorepo skeleton · 0.4 Docker/compose + PG/Redis · 0.5 tenant middleware + `TenantScopedManager` stub · 0.6 auth-skeleton (JWT) |
| **1** | Tenancy, Users, Access | C | Company(Tenant), Users, Roles, Permissions (RBAC+scope), Audit log — исолятсияи tenant кафолат дода шавад | ⟶ P0 | 1.1 Company + provisioning · 1.2 Auth staff (email/pass + TOTP opt) · 1.3 RBAC (`domain.action`) + scope · 1.4 Audit log (append-only) · 1.5 super-admin (basic) |
| **2** | Property & Inventory | C | Иерархия Project→Building→Block→Entrance→Floor→Unit, Pricing, Chessboard, Excel import | ⟶ P1 | 2.1 Property tree CRUD · 2.2 Unit + типология · 2.3 Unit pricing · 2.4 Chessboard (шахматка) read · 2.5 Excel import (create) |
| **3** | CRM & Sales core | C | Leads, Clients, Activities, Bookings (lock+optimistic), Discount approval, Contracts | ⟶ P2 | 3.1 Leads (воронка) · 3.2 Clients · 3.3 Activities · 3.4 Booking + `row_version`/lock · 3.5 Discount approval workflow · 3.6 Contract |
| **4** | Finance core | C | Payment schedules (график/рассрочка), Payments (immutable + reversal), Receipts | ⟶ P3 | 4.1 Payment schedule · 4.2 Payment ledger (immutable) · 4.3 Reversal (сторно) · 4.4 Receipt · 4.5 Money (Decimal, TJS/USD) |
| **5** | Interfaces & Portal | C | Public catalog, Basic dashboard, Notifications, Customer Portal (basic, phone+OTP) | ⟶ P2, P4 | 5.1 Public catalog · 5.2 Basic dashboard · 5.3 Notification (email/SMS) · 5.4 Customer Portal auth (OTP) · 5.5 Portal: schedule/payment/receipt view |
| **6** | Hardening, i18n, GA | C | Security-review, performance, TJ+RU полировка, pilot→GA — MVP-ро ба launch расонидан | ⟶ P1–P5 | 6.1 i18n TJ+RU + responsive polish · 6.2 threat-model закрытие + pentest-lite · 6.3 perf/load · 6.4 pilot (1–2 tenant) · 6.5 GA cutover |
| **7** | Operations: Construction | O | Construction/operations tracking, смета (estimates), tender/supplier | ⟶ P6 | 7.1 Estimates · 7.2 Progress tracking · 7.3 Supplier/tender |
| **8** | Operations: Docs & Contracts+ | O | Document management-и пешрафта, Contract-шаблонҳои ҳуқуқии TJ, export ба муҳосибӣ (1С) | ⟶ P6 | 8.1 Doc management · 8.2 Legal contract templates · 8.3 Accounting export |
| **9** | Operations: BI, эквайринг, mobile | O | BI dashboards, online эквайринг/payment integration, Mobile app (Flutter, ҳамон API) | ⟶ P6 (mobile ⟶ P5 API) | 9.1 BI/reports+ · 9.2 Online acquiring · 9.3 Flutter app (MVP feature-parity portal) |
| **10** | Intelligence (AI) | I | Lead scoring, sales forecast, price recommendation — рӯи датаи ҷамъшуда | ⟶ P7–P9 (дата) | 10.1 Data platform/warehouse · 10.2 Lead scoring · 10.3 Sales forecast · 10.4 Price recommendation |
| **11** | Ecosystem: Finance partners | E | Marketplace: bank, mortgage (ипотека), insurance (суғурта), payment gateway-и худӣ | ⟶ P9, P10 | 11.1 Partner integration framework · 11.2 Mortgage · 11.3 Insurance · 11.4 Own gateway |
| **12** | Ecosystem: Open platform | E | API-и берунӣ/public, marketplace-и third-party, (evaluate) микросервис-decomposition | ⟶ P11 | 12.1 Public/partner API · 12.2 3rd-party marketplace · 12.3 (spike) service extraction агар зарур |

> **Микросервис.** Ҳоло **НЕ** (қарор: modular monolith → [../DECISIONS.md](../DECISIONS.md), [../00-vision/scope.md AS-04](../00-vision/scope.md)). Ҷудокунии эҳтимолии сервис танҳо ҳамчун **spike/evaluate** дар Phase 12, агар domain-boundary-ҳо ин талаб кунанд — на ҳадаф.

---

## 5. Dependency граф (тартиби қатъӣ)

Гардиши арзиши асосӣ `lead → booking → contract → payment` тартибро дикта мекунад: наметавон Booking сохт, агар Unit/Property нест; наметавон Payment сохт, агар Contract/schedule нест.

```
P0 Foundation
     │
     ▼
P1 Tenancy/Users/RBAC/Audit   ← ҳама чиз ба company_id + permission такя мекунад
     │
     ▼
P2 Property/Units/Pricing/Chessboard
     │
     ▼
P3 CRM/Leads/Clients/Bookings/Discount/Contracts
     │
     ├───────────────┐
     ▼               ▼
P4 Finance        P5 Interfaces/Portal   (Portal ба P4 низ такя мекунад)
     │               │
     └──────┬────────┘
            ▼
P6 Hardening/GA  ── MVP boundary ──────────────────────────
            │
   ┌────────┼─────────┐
   ▼        ▼         ▼
P7 Constr. P8 Docs   P9 BI/Acquiring/Mobile   (Operations, паралел имконпазир)
            │
            ▼
P10 Intelligence (AI)  ← датаи P7–P9 лозим
            │
            ▼
P11 Ecosystem (finance partners)
            │
            ▼
P12 Open platform / marketplace
```

**Қоидаҳои вобастагии калидӣ:**
- **P1 gate:** ягон domain-app пеш аз tenancy+RBAC+audit «дар ҷои худ» набояд навишта шавад (dependency rule → [../04-architecture/](../04-architecture/)). Cross-domain фақат service layer + domain events.
- **P4 ↔ P5:** Customer Portal (P5) ба Finance (P4) такя мекунад (намоиши schedule/payment/receipt) ва ба Property (P2) (каталог). Аз ин рӯ P5 баъд аз P4 ба итмом мерасад.
- **P10 gate:** AI бидуни датаи воқеӣ маъно надорад → баъд аз Operations (P7–P9), вақте дата ҷамъ шуд.
- **Mobile (9.3):** ба API-и P5 такя мекунад (mobile-ready API аллакай дар Core), на ба backend-и нав.

---

## 6. Gate-ҳои гузариш байни марҳилаҳо (Definition of "phase done")

Ҳар Phase танҳо вақте «done» аст, ки gate-и он баста шавад. Ин мониторинги scope creep ва regression аст.

| Gate | Шарт |
|---|---|
| **G0 → 1** | CI сабз, tenant middleware smoke-test, JWT login кор мекунад |
| **G1 → 2** | Cross-tenant query = 0 (тест), audit ҳар mutation-ро сабт мекунад, RBAC deny-by-default |
| **G2 → 3** | Property tree + Unit + Pricing + Chessboard read + Excel import (create) кор, invariant-ҳо санҷида ([../05-data/invariants.md](../05-data/invariants.md)) |
| **G3 → 4** | `lead→booking→contract` E2E, booking lock/optimistic locking тест (concurrency), discount approval transition ([../05-data/status-transitions.md](../05-data/status-transitions.md)) |
| **G4 → 5** | Payment immutable + reversal, schedule, receipt; money = Decimal, ledger-invariant тест |
| **G5 → 6** | Public catalog + dashboard + notification + Portal(OTP) E2E, `lead→…→payment` пурра сабз |
| **G6 → GA** | Security-review баста ([../08-security/threat-model.md](../08-security/threat-model.md)), perf-budget, TJ+RU, pilot-tenant қабул |
| **G6 → 7 (Operations)** | GA стабил, MVP acceptance ([mvp.md §Acceptance](./mvp.md)) қабулшуда |

---

## 7. Релизҳои хурд — принсип

- Ҳар increment (масалан `3.4 Booking`) бояд **мустақил deploy** ва **демонстрация** шавад (vertical slice: DB→API→UI).
- Feature-flag барои чизҳои нопурра; migration-ҳо forward-compatible.
- Тартиби дохили Phase аз рӯи dependency-и увард-и худи Phase (масалан 4.2 Payment ledger пеш аз 4.3 Reversal).
- «Small release» ≠ спринт; як Phase метавонад якчанд спринтро дар бар гирад (санаҳо = Open Question).

---

## 8. Вобастагии кросс-домейн (шарҳи мухтасар)

| Аз | Ба | Механизм |
|---|---|---|
| Sales (Booking) | Property (Unit) | Service layer + domain event (`unit.reserved`) — НЕ direct ORM reach-in |
| Finance (Payment) | Sales (Contract) | Service layer; schedule ба Contract бастагӣ дорад |
| Portal | Finance, Property | Read-only through API + authorization пеш аз signing (файлҳо) |
| Notifications | ҳама | Domain events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) |

Тартиби архитектурӣ ва dependency rule → [../04-architecture/](../04-architecture/). Event-ҳо → [../06-api/websocket-events.md](../06-api/websocket-events.md).

---

## 9. Риск ва mitigation (сатҳи роадмап)

| # | Риск | Таъсир | Mitigation |
|---|---|---|---|
| R-01 | Scope creep — фичаи Later ба Core кашида мешавад | таъхири GA | Anti-scope gate ([../00-vision/scope.md §7](../00-vision/scope.md)); ҳар дархост бо scope санҷида |
| R-02 | Tenancy isolation дар P1 нопурра, баъд regression | CRITICAL (data leak) | Cross-tenant тести доимӣ дар CI аз G1; `TenantScopedManager` default |
| R-03 | Concurrency дар Booking/stock (double-booking) | молиявӣ/эътимод | Optimistic locking (`row_version`) + `SELECT FOR UPDATE`, тести concurrency дар G3 |
| R-04 | AI (P10) пеш аз ҷамъ шудани дата оғоз шавад | харҷи беҳуда | Dependency gate: P10 фақат баъд аз P7–P9 дата |
| R-05 | Микросервис-и барвақт | overhead, суст | Қарори modular monolith; decomposition фақат spike-и P12 |
| R-06 | Mobile-и барвақт (Flutter) | тақсими қувва | Mobile = Phase 9, API mobile-ready аллакай, app сохта намешавад то Operations |

Ҳар қарори калидӣ rationale/trade-off/alternative дорад → [../DECISIONS.md](../DECISIONS.md), [../14-decisions/](../14-decisions/).

---

## 10. Acceptance (ин ҳуҷҷат)

- [ ] Phase 0–12 бо objective + scope + dependency + increment дар ҷадвал.
- [ ] Dependency граф тартиби `lead→booking→contract→payment`-ро инъикос мекунад.
- [ ] MVP-boundary равшан (Phase 0–6) ва ба [mvp.md](./mvp.md) + [../00-vision/scope.md](../00-vision/scope.md) link.
- [ ] Ҳар риск mitigation дорад; қарорҳо ба DECISIONS link.
- [ ] Санаҳо ҳамчун Open Question, НЕ факт.

---

## 19. Open Questions

- Санаҳо/дурнамои дақиқи ҳар Phase (вобаста ба ҳаҷм ва таркиби даста) — ҳанӯз номаълум.
- Оё Operations (P7–P9) метавонад паралел бо охири Core сар шавад, ё танҳо баъд аз GA?
- Оё эквайринги online (9.2) бояд пеш аз mobile (9.3) ояд (вобаста ба бозор)?
- Сатҳи decomposition дар P12 — оё умуман лозим мешавад?

Ҳама → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 20. Пайвандҳо

- [mvp.md](./mvp.md) — тафсили MVP (in/out, deliverables, acceptance, tranche)
- [../00-vision/scope.md](../00-vision/scope.md) — сарҳади расмии Core
- [../00-vision/product-principles.md](../00-vision/product-principles.md) · [../00-vision/product-vision.md](../00-vision/product-vision.md)
- [../DECISIONS.md](../DECISIONS.md) · [../14-decisions/](../14-decisions/) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- [../02-product/business-rules.md](../02-product/business-rules.md) · [../02-product/modules.md](../02-product/modules.md)
- [../04-architecture/](../04-architecture/) · [../05-data/invariants.md](../05-data/invariants.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md)
- [../08-security/threat-model.md](../08-security/threat-model.md) · [../13-future/](../13-future/)
