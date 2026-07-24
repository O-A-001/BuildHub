# Феҳристи модулҳо — Module Catalog

> Ин ҳуҷҷат феҳристи амалии **модулҳо**-и BuildHub аст: ном, мақсад, phase (MVP/Future), вобастагиҳо, домейни backend (Django app) ва экранҳои frontend.
> Харитаи болоӣ (33 самт → 7 бахш) → [product-map.md](./product-map.md).
> Модул воҳиди **амалӣ/иҷрошаванда** аст ва метавонад аз "самт"-и product-map донатар бошад (масалан як самт → якчанд модул, ё модули cross-cutting иловагӣ).

---

## 1. Мақсад (Purpose)

- Ба developer/PM як **backlog-и сохторӣ** додан: чӣ месозем, бо кадом тартиб, бо кадом вобастагӣ.
- Ҳар модулро ба **як домейни backend** ва **экранҳои frontend** бастан.
- Марзи MVP-ро аниқ нигоҳ доштан то scope creep нашавад.

## 2. Доира (Scope)

- **Дар доира:** метаданаи модул (ном, мақсад, phase, депенденси, домейн, экран).
- **Берун аз доира:** entity/field (→ [entity-catalog.md](../05-data/entity-catalog.md)), endpoint (→ [endpoint-catalog.md](../06-api/endpoint-catalog.md)), permission code (→ [permissions-matrix.md](./permissions-matrix.md)), workflow (→ [07-workflows/](../07-workflows/)).

## 3. Легенда (сутунҳои ҷадвал)

| Сутун | Маъно |
|-------|-------|
| **Модул** | Номи модул (англисӣ дар код) |
| **Мақсад** | Як ҷумла — модул чиро ҳал мекунад |
| **Phase** | `MVP` = Phase 1 (Core); `Future` = Phase 2+ (Operations/Intelligence/Ecosystem) |
| **Вобаста ба** | Модулҳое, ки бе онҳо ин модул кор намекунад (cross-domain = тавассути service/event) |
| **Домейн** | Django app (backend) — [харитаи домейнҳо](./product-map.md#7-харитаи-домейнҳои-backend-django-apps) |
| **Frontend app** | `web-dashboard` (WD) / `customer-portal` (CP) / `public-website` (PW) / `super-admin` (SA) |
| **Экранҳо** | Экран/route-и асосӣ (номи кории frontend) |

> **Эзоҳ оид ба вобастагӣ:** ҳар вобастагии cross-domain **фақат** тавассути service layer + domain events амалӣ мешавад; direct ORM reach-in манъ (ниг. [architecture-overview.md](../04-architecture/system-context.md)). Ҷадвалҳо вобастагии **мантиқӣ**-ро нишон медиҳанд, на импорт мустақими код.

---

## 4. Модулҳо аз рӯи бахш

### 4.1 Sales / CRM

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Leads** | Гирифтани Lead ва пешбурди воронка то qualification | MVP | Identity, RBAC | `crm` | WD, PW | Lead list/kanban, Lead detail, Public lead form |
| **Clients** | Реестри `Client` (шахс/ташкилот) ва алоқа бо Lead/Contract | MVP | Leads | `crm` | WD | Client list, Client detail (360°) |
| **Activities** | Звонки/встречи/задачи ва таърихи муошират | MVP | Leads, Clients | `crm` | WD | Activity feed, Task list, Calendar |
| **Bookings** | Нигоҳдории муваққатии Unit (`Booking ≠ Contract`) | MVP | Units, Unit Pricing, Clients | `sales` | WD, CP(view) | Booking form, Booking list, Unit → book |
| **Discount Approval** | Дархост/тасдиқи discount бо ҳадди ваколат (approval flow) | MVP | Bookings, RBAC | `sales` | WD | Discount request, Approval inbox |
| **Contracts** | Созишномаи ҳуқуқӣ; ҳангоми иҷро `Unit → Sale` | MVP | Bookings, Clients, Files | `sales` | WD, CP(view) | Contract list, Contract detail, Contract wizard |

### 4.2 Property

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Projects** | Лоиҳаи сохтмон — решаи иерархияи амвол | MVP | Company | `properties` | WD | Project list, Project detail, Project settings |
| **Property Structure** | `Building → Block → Entrance(подъезд) → Floor` | MVP | Projects | `properties` | WD | Structure tree, Building/Floor editors |
| **Units** | Объекти фурӯшшаванда бо типҳо (квартира/офис/…) | MVP | Property Structure | `properties` | WD, CP(view) | Unit list, Unit detail, Unit editor |
| **Unit Pricing** | Прайс-лист, нарх аз рӯи метр/тип, таърихи нарх | MVP | Units | `pricing` | WD | Price list, Bulk pricing, Price history |
| **Chessboard** | Шахматкаи визуалии units бо status ва нарх | MVP | Units, Unit Pricing, Bookings | `properties` | WD | Chessboard (grid) по Building/Floor |
| **Public Catalog** | Проекцияи public read-only-и units барои сайт | MVP | Units, Unit Pricing | `catalog` | PW | Catalog grid, Unit landing, Filters |

### 4.3 Construction *(future — Operations phase)*

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Construction Schedule** | График СМР/этапҳо аз рӯи Project/Building | Future | Projects | `construction` | WD | Gantt/schedule, Stage editor |
| **Progress Tracking** | Дараҷаи готовности, факт, фото-отчёт | Future | Construction Schedule | `construction` | WD | Progress board, Photo report |
| **Contractors** | Подрядчикҳо, шартномаҳои корӣ, акты | Future | Projects, Files | `construction` | WD | Contractor list, Work contract, Acts |
| **Handover** | Сдача-приёмка ва передача ключей ба Customer | Future | Contracts, Progress Tracking | `construction` | WD, CP | Handover checklist, Defect list, Sign-off |

### 4.4 Finance

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Payment Schedules** | Графики рассрочки/платежей барои Contract | MVP | Contracts | `finance` | WD, CP(view) | Schedule editor, Schedule view |
| **Payments** | Қабули пардохт — сабти **immutable, ledger-like** | MVP | Payment Schedules | `finance` | WD, CP | Payment form, Payment list, Ledger |
| **Receipts** | Квитанция/чеки пардохт (PDF) | MVP | Payments, Files | `finance` | WD, CP | Receipt view, Receipt PDF/print |
| **Cashbox / Treasury** | Касса, ҳаракати воситаҳо, reconciliation | Future | Payments | `finance` | WD | Cashbox register, Reconciliation |
| **Financial Reports** | ДЗ/КЗ, план-факт пардохт, cash-flow (базавӣ) | MVP (базавӣ) | Payments, Contracts | `finance` + `analytics` | WD | AR report, Plan-fact, Cash-flow |

### 4.5 Warehouse / Procurement *(future — Operations phase)*

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Materials Catalog** | Номенклатураи материалҳо, воҳиди ченак | Future | Company | `inventory` | WD | Materials list, Material editor |
| **Warehouse / Stock** | Остаткҳо, приход/расход — **immutable ledger** | Future | Materials Catalog | `inventory` | WD | Stock balance, Movements, Warehouses |
| **Procurement & Suppliers** | Закупки, заявкҳо, поставщикҳо | Future | Materials Catalog | `inventory` | WD | Purchase request, PO, Supplier list |

### 4.6 Workforce *(future — Operations phase)*

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Employees / HR** | Кормандон, оргструктура (`Employee ≠ User`) | Future | Company | `workforce` | WD | Employee list, Org chart |
| **Attendance & Tasks** | Табель/учёт времени + задачи/поручения | Future | Employees / HR | `workforce` | WD | Timesheet, Task board |

### 4.7 Platform *(cross-cutting)*

| Модул | Мақсад | Phase | Вобаста ба | Домейн | FE app | Экранҳо |
|-------|--------|:---:|-----------|--------|:---:|---------|
| **Company & Multi-tenancy** | `Company = Tenant`, Branch, tenant-scoped isolation | MVP | — (`common`) | `companies` | WD, SA | Company settings, Branches, Tenant admin |
| **Identity & Access** | Users, JWT (staff)/OTP (customer), session/device | MVP | Company | `accounts` | WD, CP, SA | Login, 2FA/TOTP, OTP, Sessions/devices |
| **Roles & Permissions** | RBAC + scope (company/branch/project/own-record) | MVP | Identity & Access | `rbac` | WD, SA | Roles, Permission matrix, Assignments |
| **Notifications** | In-app/email/SMS/push; realtime тавассути Channels | MVP | Identity & Access | `notifications` | WD, CP | Notification center, Preferences |
| **Audit Log** | Append-only `audit_log` барои ҳама мутатсия | MVP | — (event listener) | `audit` | WD, SA | Audit trail (filter/search) |
| **Files & Documents** | Object storage (S3/MinIO), signed URL, metadata | MVP | Company | `files` | WD, CP | File upload, Document viewer |
| **Analytics & Dashboards** | Дашборд/KPI, aggregation, drill-down | MVP (базавӣ) | Домейнҳои read | `analytics` | WD | Dashboard, Widgets |
| **Reports** | Отчётҳои сохторӣ (фурӯш/молия) + export | MVP (базавӣ) | Analytics | `analytics` | WD | Report list, Report viewer, Export |
| **Excel Import / Export** | Импорт/экспорти оммавӣ (units, clients, payments) бо validation | MVP | Домейни ҳадаф | `imports` | WD | Import wizard, Mapping, Error report |
| **Customer Portal** | Кабинети Customer (booking/contract/payment-и худ) | MVP (базавӣ) | Contracts, Payments, Identity | — (проекция) | CP | Portal home, My unit, My payments |
| **Public Website** | Сайти оммавӣ + lead capture + каталог | MVP (базавӣ) | Public Catalog, Leads | `catalog` | PW | Home, Catalog, Lead form |
| **Localization (i18n)** | TJ (тоҷикӣ) + RU локализатсия | MVP | — | `common` / package `i18n` | все | Language switch, Locale content |
| **Realtime / WebSocket** | Push-и live (chessboard, notification, booking lock) | MVP | Django Channels, Redis | `common` / Channels | WD, CP | (инфрасохт; экрани мустақил нест) |
| **API & OpenAPI** | REST `/api/v1/`, drf-spectacular, error envelope | MVP | ҳама домейн | `common` | — (пакет `api-client`) | (developer-facing; Swagger UI) |

---

## 5. Хулосаи вобастагиҳо (Dependency summary)

Тартиби мантиқии сохт (аз поён ба боло — "аввал инро соз"):

```
common
  └── companies
        └── accounts ── rbac
              ├── crm ─────────────► properties (service/event)
              ├── properties ── pricing ── catalog
              ├── sales ───────────► properties, pricing (service/event)
              └── finance ─────────► sales (service/event)
  (cross-cutting: notifications, audit, files, analytics, imports — event-driven)
  (future: construction → properties;  inventory → construction;  workforce → companies)
```

> **Decision — тартиби иҷрои MVP.**
> - *Rationale:* платформа (`companies/accounts/rbac`) пеш аз ҳама, чун multi-tenancy ва auth пойгоҳи ҳама чиз аст; сипас `properties`→`pricing`→`sales`→`finance` (занҷири арзиш).
> - *Trade-off:* демо-и намоишӣ (public catalog) дертар омода мешавад.
> - *Risk:* агар `sales`/`finance` пеш аз мустаҳкам шудани tenant-scoping сохта шаванд, хатари cross-tenant leak. *Mitigation:* tenant-scoped base manager + middleware дар `common`/`companies` **аввал** пиёда ва тест мешавад (ниг. [threat-model.md](../08-security/threat-model.md)).
> - *Alternative (рад шуд):* сохтани `sales` аввал барои "демои зуд" — рад шуд, чун ба isolation-и нопухта такя мекунад.

## 6. Модулҳои immutable/ledger (диққати махсус)

Ин модулҳо сабтҳои **тағйирнопазир (immutable)** доранд; ислоҳ = reversal (сторно), на silent edit:

| Модул | Сабабаи immutability | Ислоҳ |
|-------|----------------------|-------|
| **Payments** | Молия; аудит ва ҳисоботи расмӣ | Reversal (сторно) + payment-и нав |
| **Receipts** | Ҳуҷҷати расмии пардохт | Cancel + reissue |
| **Warehouse / Stock** *(future)* | Тавозуни склад бояд ledger бошад | Adjustment movement |
| **Audit Log** | Append-only bydesign | Ҳеҷ гоҳ edit/delete намешавад |

Тафсили invariant ва optimistic locking (`row_version`) + `SELECT FOR UPDATE` барои Booking/stock → [invariants.md](../05-data/invariants.md).

## 7. Assumptions

- **A-1:** `Customer Portal` ва `Public Website` **модули backend-и алоҳида нестанд** — онҳо frontend app-ҳоянд, ки болои домейнҳои мавҷуда (`sales`, `finance`, `catalog`) кор мекунанд. Ба ҳамин сабаб сутуни "Домейн"-и онҳо "проекция" аст.
- **A-2:** `Localization`, `Realtime`, `API` бештар **infra/package**-анд то домейни бизнес; онҳо барои пуррагии backlog ин ҷо оварда шудаанд.
- **A-3:** "Базавӣ (basic)" барои Analytics/Reports/Portal маънои маҷмӯи маҳдуди экран/отчёт дар MVP-ро дорад; феҳристи дақиқ → [reports-catalog.md](./reports-catalog.md).
- Assumption-ҳои глобалӣ → [ASSUMPTIONS.md](../ASSUMPTIONS.md).

## 8. Open questions

- **O-1:** Оё `Reports` ва `Analytics & Dashboards` як домейн (`analytics`) бошанд ё ду app-и ҷудо? Ҳозир як домейн.
- **O-2:** `Excel Import` — генерикӣ (як pipeline барои ҳама) ё per-domain importer? Ба validation-и мушаххаси домейн вобаста. → ADR дар [14-decisions/](../14-decisions/).
- **O-3:** `Customer Portal`-и MVP оё пардохти online-ро дар бар мегирад ё танҳо намоиши график/квитанция? (Own payment gateway берун аз MVP аст.)
- **O-4:** Оё `Realtime` бояд ба chessboard дар MVP татбиқ шавад ё polling кофист? → performance trade-off, ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 9. Меъёрҳои қабул (Acceptance criteria)

- [ ] Ҳар модул домейни backend ва ҳадди ақал як экран (ё "инфрасохт") дорад.
- [ ] Ҳар модул phase (MVP/Future) дорад ва бо [product-map.md](./product-map.md) мувофиқ аст.
- [ ] Ҳамаи вобастагиҳо ба модулҳои мавҷуди ҳамин ҷадвал ишора мекунанд (ягон вобастагии "овезон" нест).
- [ ] Модулҳои immutable дар §6 қайд шудаанд.
- [ ] Истилоҳот бо [GLOSSARY.md](../GLOSSARY.md) мувофиқанд (`Lead/Client/Customer`, `Booking/Contract/Sale`).

## 10. Пайвандҳо (Related docs)

- Харитаи болоӣ (33 самт/7 бахш) → [product-map.md](./product-map.md)
- Роль/permission → [user-roles.md](./user-roles.md), [permissions-matrix.md](./permissions-matrix.md)
- Қоидаҳои бизнес → [business-rules.md](./business-rules.md)
- Домейнҳо → [../03-domains/](../03-domains/)
- Меъморӣ ва вобастагӣ → [architecture-overview.md](../04-architecture/system-context.md), [event-architecture.md](../04-architecture/event-architecture.md)
- Entity/статус/invariant → [entity-catalog.md](../05-data/entity-catalog.md), [status-transitions.md](../05-data/status-transitions.md), [invariants.md](../05-data/invariants.md)
- API/errors/websocket → [endpoint-catalog.md](../06-api/endpoint-catalog.md), [errors.md](../06-api/errors.md), [websocket-events.md](../06-api/websocket-events.md)
- Notification/Reports → [notification-matrix.md](./notification-matrix.md), [reports-catalog.md](./reports-catalog.md)
- Security → [threat-model.md](../08-security/threat-model.md)
- Assumptions/Open questions/Decisions → [ASSUMPTIONS.md](../ASSUMPTIONS.md), [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), [DECISIONS.md](../DECISIONS.md)
