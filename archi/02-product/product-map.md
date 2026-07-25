# Харитаи маҳсулот — Product Map

> Ин ҳуҷҷат харитаи болоии BuildHub аст: **33 самт (business capability)**, ки ба **7 бахш (capability group)** гурӯҳбандӣ шудаанд.
> Он "нақшаи як варақа"-и тамоми маҳсулот аст ва ба домейнҳои backend, модулҳо ва ҳуҷҷатҳои дигар link мекунад.
> Феҳристи амалии модулҳо (бо экранҳо ва вобастагиҳо) → [modules.md](./modules.md).

---

## 1. Мақсад (Purpose)

- Ба developer, PM ва stakeholder як **тасаввури ягона** додан, ки BuildHub аз кадом самтҳо иборат аст ва ҳар самт ба кадом марҳила (phase) ва домейни backend тааллуқ дорад.
- Марзи байни **MVP (Phase 1 — BuildHub Core)** ва самтҳои оянда (Operations / Intelligence / Ecosystem)-ро аниқ нишон додан.
- Ба ҳамаи ҳуҷҷатҳои поёнӣ (домейнҳо, entity, permission, event) як нуқтаи вуруди навигатсионӣ будан.

Ин ҳуҷҷат **манбаи ҳақиқат (source of truth) барои код ё entity нест** — он танҳо харита ва навигатсия аст. Тафсилот дар ҳуҷҷатҳои link-шуда.

## 2. Доира (Scope)

- **Дар доира:** гурӯҳбандии самтҳо, диаграммаи матнӣ, харитаи домейнҳо, тақсими марҳилаҳо.
- **Берун аз доира:** entity, endpoint, permission code, workflow, схемаи DB — инҳо дар ҳуҷҷатҳои махсуси худ ҳастанд (ниг. [Пайвандҳо](#12-пайвандҳо-related-docs)).
- Истилоҳот тибқи [GLOSSARY.md](../GLOSSARY.md) қатъӣ истифода мешавад: `Lead ≠ Client ≠ Customer`, `Booking ≠ Contract ≠ Sale`, иерархияи `Project → Building → Block → Entrance → Floor → Unit`.

## 3. Гурӯҳбандии самтҳо (7 бахш → 33 самт)

| # | Бахш (Capability group) | Шумораи самт | MVP-и асосӣ? | Домейнҳои backend (Django apps) |
|---|--------------------------|:---:|:---:|----------------------------------|
| A | **Sales / CRM** (фурӯш) | 6 | Ҳа (аксар) | `crm`, `sales` |
| B | **Property** (амволи ғайриманқул) | 6 | Ҳа | `properties`, `pricing`, `catalog` |
| C | **Construction** (сохтмон) | 4 | Не (Operations) | `construction` |
| D | **Finance** (молия) | 5 | Ҳа (аксар) | `finance` |
| E | **Warehouse / Procurement** (анбор/таъминот) | 3 | Не (Operations) | `inventory` |
| F | **Workforce** (кадрҳо) | 2 | Не (Operations) | `workforce` |
| G | **Platform** (платформа/cross-cutting) | 7 | Ҳа | `companies`, `accounts`, `rbac`, `notifications`, `audit`, `files`, `analytics`, `imports`, `common` |
| | **Ҷамъ** | **33** | | |

> **Decision — гурӯҳбандӣ ба 7 бахш.**
> - *Rationale:* бахшҳо ба **bounded context**-ҳои табиии ERP-и сохтмонӣ мувофиқанд ва мустақиман ба гурӯҳҳои Django app сафбандӣ мешаванд → ин ба [Modular Monolith](../04-architecture/system-context.md) ва қоидаи вобастагӣ хизмат мекунад.
> - *Trade-off:* баъзе самтҳо (масалан Public Catalog) метавонанд ба ду бахш мансуб бошанд; мо як бахши "хона"-ро интихоб мекунем то нақша сода монад.
> - *Risk:* агар бахшҳо хеле калон шаванд, домейн-app-ҳо "God module" мешаванд. Mitigation: ҳар бахш метавонад ба якчанд Django app тақсим шавад (ниг. сутуни домейнҳо).
> - *Alternative (рад шуд):* гурӯҳбандӣ аз рӯи роль (accountant/manager) — рад шуд, чун роль ба permission tegишванда аст ва cross-cutting, харитаи устувор намедиҳад.

## 4. Диаграммаи матнӣ (Text diagram)

Дарахти самтҳо (самти оянда бо `(future)` ишора шудааст):

```
BuildHub
│
├── A. SALES / CRM
│   ├── 1. Leads .............. воронка, lead capture/qualification
│   ├── 2. Clients ........... реестр Client (шахс/ташкилот)
│   ├── 3. Activities ........ звонки/встречи/задачи (таърих)
│   ├── 4. Bookings .......... бронирование unit (муваққатӣ)
│   ├── 5. Discount Approval . согласование скидок
│   └── 6. Contracts ......... договоры (созишномаи ҳуқуқӣ) → Sale
│
├── B. PROPERTY
│   ├── 7.  Projects ......... проекты застройки
│   ├── 8.  Structure ........ Building → Block → Entrance(подъезд) → Floor
│   ├── 9.  Units ............ объекты продажи (квартира/офис/…)
│   ├── 10. Unit Pricing ..... прайс-листы, ценообразование
│   ├── 11. Chessboard ....... шахматка (сетка units)
│   └── 12. Public Catalog ... публичный каталог (website)
│
├── C. CONSTRUCTION            (future — Operations)
│   ├── 13. Schedule ......... график СМР
│   ├── 14. Progress ......... учёт готовности/этапов
│   ├── 15. Contractors ...... подрядчики
│   └── 16. Handover ......... сдача-приёмка / передача ключей
│
├── D. FINANCE
│   ├── 17. Payment Schedules  графики рассрочки/платежей
│   ├── 18. Payments ......... приём оплат (ledger, immutable)
│   ├── 19. Receipts ......... квитанции/чеки
│   ├── 20. Cashbox .......... касса/движение денег (future частично)
│   └── 21. Financial Reports  финансовая отчётность
│
├── E. WAREHOUSE / PROCUREMENT (future — Operations)
│   ├── 22. Materials Catalog  номенклатура материалов
│   ├── 23. Warehouse/Stock .. склад, остатки
│   └── 24. Procurement ...... закупки + поставщики
│
├── F. WORKFORCE              (future — Operations)
│   ├── 25. Employees/HR ..... сотрудники, оргструктура
│   └── 26. Attendance & Tasks табель + задачи/поручения
│
└── G. PLATFORM               (cross-cutting)
    ├── 27. Company & Tenancy  тенант, настройки, branches
    ├── 28. Identity & Access  Users + Auth (JWT/OTP)
    ├── 29. Roles & Permissions RBAC + scope
    ├── 30. Notifications ..... уведомления (in-app/email/SMS/push)
    ├── 31. Audit & Compliance  append-only audit log
    ├── 32. Files & Documents . object storage + signed URL
    └── 33. Analytics & Imports дашборды/отчёты + Excel import/API
```

Ҳамон харита ҳамчун граф (dependency-и умумӣ, аз боло ба поён = "истифодабаранда → истифодашаванда"):

```mermaid
flowchart TD
    subgraph Frontend["Frontend (Next.js monorepo)"]
      WD[web-dashboard]
      CP[customer-portal]
      PW[public-website]
      SA[super-admin]
    end

    subgraph Business["Business capability groups"]
      SALES["A. Sales / CRM"]
      PROP["B. Property"]
      CONS["C. Construction (future)"]
      FIN["D. Finance"]
      WH["E. Warehouse/Procurement (future)"]
      WF["F. Workforce (future)"]
    end

    subgraph Platform["G. Platform (cross-cutting)"]
      TEN["Company & Tenancy"]
      IAM["Identity & Access + RBAC"]
      NOTIF[Notifications]
      AUDIT[Audit]
      FILES[Files]
      ANALYTICS[Analytics/Reports]
      COMMON[common / shared kernel]
    end

    WD --> SALES & PROP & FIN & CONS & WH & WF
    CP --> PROP & FIN
    PW --> PROP
    SA --> TEN & IAM

    SALES --> PROP
    SALES --> FIN
    FIN --> PROP
    CONS --> PROP
    WH --> CONS

    Business --> IAM
    Business --> TEN
    Business --> NOTIF
    Business --> AUDIT
    Business --> FILES
    Business --> COMMON
    Platform --> COMMON
```

> **Эзоҳ:** тирҳо **самти вобастагӣ**-ро нишон медиҳанд (кӣ ба кӣ такя мекунад), на flow-и корбар. Cross-domain дастрасӣ **танҳо** тавассути service layer + domain events иҷозат аст; direct ORM reach-in манъ. Ниг. [architecture-overview.md](../04-architecture/system-context.md) ва [event-architecture.md](../04-architecture/event-architecture.md).

## 5. Феҳристи 33 самт бо тафсил

Сутунҳо: **Phase** = MVP (Phase 1) ё Future; **Домейн** = Django app масъул; **Ҳуҷҷат** = link ба тафсилот.

### A. Sales / CRM

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 1 | Leads | Гирифтани контакти потенсиалӣ ва пешбурди воронка то qualification | MVP | `crm` | [crm.md](../03-domains/crm.md) |
| 2 | Clients | Сабти `Client` (шахс/ташкилот) ва алоқа бо Lead/Contract | MVP | `crm` | [crm.md](../03-domains/crm.md) |
| 3 | Activities | Звонки, встречи, задачи, таърихи муошират бо Lead/Client | MVP | `crm` | [crm.md](../03-domains/crm.md) |
| 4 | Bookings | Нигоҳдории муваққатии unit (Booking ≠ Contract) | MVP | `sales` | [sales.md](../03-domains/crm.md) |
| 5 | Discount Approval | Дархост ва тасдиқи discount бо ҳадди ваколат | MVP | `sales` | [sales.md](../03-domains/crm.md) |
| 6 | Contracts | Созишномаи ҳуқуқӣ; сатҳи `Sale` ҳангоми иҷро | MVP | `sales` | [sales.md](../03-domains/crm.md) |

### B. Property

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 7 | Projects | Лоиҳаи сохтмон — решаи иерархияи амвол | MVP | `properties` | [properties.md](../03-domains/properties.md) |
| 8 | Property Structure | `Building → Block → Entrance(подъезд) → Floor` | MVP | `properties` | [properties.md](../03-domains/properties.md) |
| 9 | Units | Объекти фурӯшшаванда (квартира/офис/retail/warehouse/garage/parking/other) | MVP | `properties` | [properties.md](../03-domains/properties.md) |
| 10 | Unit Pricing | Прайс-лист, нарх аз рӯи метр/тип, таърихи нарх | MVP | `pricing` | [pricing.md](../03-domains/properties.md) |
| 11 | Chessboard | Сетка/шахматкаи визуалии units бо status | MVP | `properties` | [properties.md](../03-domains/properties.md) |
| 12 | Public Catalog | Каталоги оммавии units барои сайт (read-only проекция) | MVP | `catalog` | [catalog.md](../03-domains/properties.md) |

### C. Construction *(future — Operations phase)*

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 13 | Construction Schedule | График СМР/этапҳо аз рӯи Project/Building | Future | `construction` | [construction.md](../03-domains/construction.md) |
| 14 | Progress Tracking | Дараҷаи готовности, факти иҷро, фото-отчёт | Future | `construction` | [construction.md](../03-domains/construction.md) |
| 15 | Contractors | Подрядчикҳо, шартномаҳои корӣ, акты | Future | `construction` | [construction.md](../03-domains/construction.md) |
| 16 | Handover | Сдача-приёмка ва передача ключей ба Customer | Future | `construction` | [construction.md](../03-domains/construction.md) |

### D. Finance

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 17 | Payment Schedules | Графики рассрочки/платежей барои Contract | MVP | `finance` | [finance.md](../03-domains/finance.md) |
| 18 | Payments | Қабули пардохт — сабти immutable, ledger-like | MVP | `finance` | [finance.md](../03-domains/finance.md) |
| 19 | Receipts | Квитанция/чеки пардохт | MVP | `finance` | [finance.md](../03-domains/finance.md) |
| 20 | Cashbox / Treasury | Касса, ҳаракати воситаҳо, reconciliation | Future | `finance` | [finance.md](../03-domains/finance.md) |
| 21 | Financial Reports | ДЗ/КЗ, план-факт пардохт, cash-flow | MVP (базавӣ) | `finance` + `analytics` | [finance.md](../03-domains/finance.md) |

### E. Warehouse / Procurement *(future — Operations phase)*

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 22 | Materials Catalog | Номенклатураи материалҳо, воҳиди ченак | Future | `inventory` | [inventory.md](../03-domains/warehouses-inventory.md) |
| 23 | Warehouse / Stock | Остаткҳо, приход/расход, склад — immutable ledger | Future | `inventory` | [inventory.md](../03-domains/warehouses-inventory.md) |
| 24 | Procurement & Suppliers | Закупки, заявкҳо, поставщикҳо | Future | `inventory` | [inventory.md](../03-domains/warehouses-inventory.md) |

### F. Workforce *(future — Operations phase)*

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 25 | Employees / HR | Кормандон, оргструктура (ба Users фарқ дорад) | Future | `workforce` | [workforce.md](../03-domains/employees.md) |
| 26 | Attendance & Tasks | Табель/учёт времени + задачи/поручения | Future | `workforce` | [workforce.md](../03-domains/employees.md) |

### G. Platform *(cross-cutting)*

| # | Самт | Мақсади кӯтоҳ | Phase | Домейн | Ҳуҷҷати домейн |
|---|------|---------------|:---:|--------|----------------|
| 27 | Company & Multi-tenancy | `Company = Tenant`, branches, tenant-scoped isolation | MVP | `companies` | [companies.md](../03-domains/companies.md) |
| 28 | Identity & Access | Users, JWT (staff) / OTP (customer), session/device | MVP | `accounts` | [accounts.md](../03-domains/accounts-memberships.md) |
| 29 | Roles & Permissions | RBAC + scope (company/branch/project/own) | MVP | `rbac` | [rbac.md](./permissions-matrix.md) |
| 30 | Notifications | In-app/email/SMS/push; realtime тавассути Channels | MVP | `notifications` | [notifications.md](../03-domains/notifications.md) |
| 31 | Audit & Compliance | Append-only `audit_log` барои ҳама мутатсия | MVP | `audit` | [audit.md](../03-domains/audit.md) |
| 32 | Files & Documents | Object storage (S3/MinIO), signed URL, metadata дар Postgres | MVP | `files` | [files.md](../04-architecture/file-storage.md) |
| 33 | Analytics & Imports | Дашборд/отчётҳо + Excel import + API/OpenAPI | MVP (базавӣ) | `analytics`, `imports` | [analytics.md](../03-domains/analytics.md) |

## 6. Марҳилаҳо (Phasing)

BuildHub тибқи vision дар 4 марҳила меравад. Ин харита самтҳоро ба марҳилаҳо мебандад:

| Марҳила | Мазмун | Самтҳо аз ин харита |
|---------|--------|----------------------|
| **1 — Core** (MVP) | Внутренняя системаи фурӯш/амвол/молия + платформа | A (1-6), B (7-12), D (17-19, 21 базавӣ), G (27-33) |
| **2 — Operations** | Иҷрои сохтмон, анбор/таъминот, кадрҳо | C (13-16), D (20), E (22-24), F (25-26) |
| **3 — Intelligence (AI)** | Аналитика, прогноз, тавсия — **берун аз MVP** | болои A/B/D бо AI (ниг. [13-future/](../13-future/)) |
| **4 — Ecosystem** | Marketplace, банкҳо, ипотека, суғурта — **берун аз MVP** | integration-ҳои нав (ниг. [13-future/](../13-future/)) |

> **Decision — Construction/Warehouse/Workforce берун аз MVP.**
> - *Rationale:* MVP бояд **қиматро зудтар** исбот кунад (фурӯш→шартнома→пардохт). Ин самтҳо workflow-и вазнин ва рискро зиёд мекунанд.
> - *Trade-off:* муштарӣ дар MVP модули сохтмон/анбор намебинад.
> - *Risk:* агар schema-и Project/Building нақшаи ояндаи construction-ро ба назар нагирад, migration-и вазнин лозим мешавад. *Mitigation:* иерархияи амвол ҳозир дуруст ва васеъшаванда тарҳрезӣ шудааст (ниг. [entity-catalog.md](../05-data/entity-catalog.md)).
> - *Alternative (рад шуд):* "big-bang" — ҳама самт якбора. Рад шуд: хавфи баланд, вақти дароз то первый релиз.

## 7. Харитаи домейнҳои backend (Django apps)

Ҳар бахш ба як ё якчанд Django app сафбандӣ мешавад. Ин ҷадвал "самт → app"-ро ҷамъ мекунад:

| Django app | Бахш(ҳо) | Масъулияти асосӣ | Вобаста ба (dependency rule) |
|------------|----------|-------------------|------------------------------|
| `common` | — | Shared kernel: base models, tenant manager, money type, mixins | ҳеҷ домейн (танҳо stdlib/framework) |
| `companies` | G | Company/Tenant, Branch, tenant context | `common` |
| `accounts` | G | Users, auth (JWT/OTP), session/device | `common`, `companies` |
| `rbac` | G | Role, Permission, scope, membership | `common`, `companies`, `accounts` |
| `crm` | A | Lead, Client, Activity | `common`, `companies`, `properties` (танҳо service/event) |
| `properties` | B | Project, Building, Block, Entrance, Floor, Unit, Chessboard | `common`, `companies` |
| `pricing` | B | Прайс-лист, нархи Unit, таърихи нарх | `common`, `properties` |
| `catalog` | B | Проекцияи public read-only-и units | `common`, `properties`, `pricing` |
| `sales` | A | Booking, Discount approval, Contract, Sale | `common`, `properties`, `pricing` (service/event) |
| `finance` | D | Payment schedule, Payment, Receipt, Cashbox | `common`, `sales` (service/event) |
| `construction` | C | Schedule, Progress, Contractor, Handover *(future)* | `common`, `properties` |
| `inventory` | E | Materials, Stock, Procurement, Supplier *(future)* | `common`, `construction` |
| `workforce` | F | Employee, Attendance, Task *(future)* | `common`, `companies` |
| `notifications` | G | Каналҳо, template, delivery | `common`, `companies`, `accounts` |
| `audit` | G | Append-only audit_log | `common` (event listener) |
| `files` | G | Object storage metadata, signed URL | `common`, `companies` |
| `analytics` | G/D | Дашборд, отчётҳо, aggregation | `common` (read-only проекцияҳо) |
| `imports` | G | Excel import/export, pipeline validation | `common`, домейни ҳадаф (service) |

> **Qоидаи вобастагӣ (қатъӣ):** домейн танҳо ба `common` ва домейнҳои *поёнтар* вобаста мешавад. Cross-domain **фақат** тавассути service layer + domain events. Direct ORM reach-in ба app-и дигар (масалан `sales` мустақиман `Unit.objects` навишт) **манъ** аст. Тафсилот → [architecture-overview.md](../04-architecture/system-context.md), [event-architecture.md](../04-architecture/event-architecture.md).

## 8. Frontend apps ↔ самтҳо

Monorepo (Next.js + React + TS) чор app дорад; ин ҷадвал нишон медиҳад кадом app кадом самтро медиҳад:

| Frontend app | Корбари асосӣ | Самтҳо |
|--------------|----------------|--------|
| `web-dashboard` | Staff (ширкат) | A, B, C, D, E, F + Platform-и дохилӣ |
| `customer-portal` | Customer (харидор) | B (view), D (пардохти худ), Handover (view) |
| `public-website` | Меҳмон/Lead | Public Catalog (12), lead capture (1) |
| `super-admin` | BuildHub operator | Company & Tenancy (27), Identity (28), назорати платформа |

## 9. Assumptions

- **A-1:** Ҳар домейни оянда (`construction`, `inventory`, `workforce`) ҳамчун Django app-и алоҳида пиёда мешавад, на дар доираи app-и мавҷуда. (Тасдиқ талаб мекунад ҳангоми Phase 2.)
- **A-2:** `catalog` ҳамчун read-only проекция аз `properties`+`pricing` сохта мешавад (CQRS-lite), на entity-и алоҳидаи writable. → [Open Question](#10-open-questions-open-questions) O-2.
- **A-3:** `Financial Reports`-и MVP базавӣ (план-факт пардохт, ДЗ) аст; отчётҳои мураккаби бухгалтерӣ берун аз MVP. → [reports-catalog.md](./reports-catalog.md).
- **A-4:** Cashbox/Treasury (самти 20) қисман дар MVP метавонад ҳамчун "манбаи пардохт (cash/bank/card)" пайдо шавад, вале модули пурраи касса Future аст.

Ҳама assumption-и глобалӣ → [ASSUMPTIONS.md](../ASSUMPTIONS.md).

## 10. Open questions (Open questions)

- **O-1:** Оё `Activities` (самти 3) домейни алоҳида шавад ё дар `crm` монад? Ҳозир дар `crm`. → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **O-2:** `catalog` — CQRS проекция ё материализованное view дар Postgres? Қарори ниҳоӣ → ADR дар [14-decisions/](../14-decisions/).
- **O-3:** Оё `analytics` app-и алоҳида бошад ё ба ҳар домейн read-model дода шавад? Ба performance ва мураккабӣ вобаста.
- **O-4:** Handover (16) ба `construction` тааллуқ дорад ё ба `sales` (чун ба Customer/Contract алоқаманд аст)? Ҳозир `construction`.

## 11. Меъёрҳои қабул (Acceptance criteria)

- [ ] Ҳар 33 самт дар ин харита мавҷуд ва ба як бахш мансуб аст (ягон самт бе гурӯҳ намонад).
- [ ] Ҳар самт Phase (MVP/Future) ва домейни backend дорад.
- [ ] Ҳар самт ба ҳуҷҷати домейни худ (`../03-domains/*.md`) link дорад.
- [ ] Ҷамъи самтҳо аз рӯи бахшҳо = 33 (6+6+4+5+3+2+7).
- [ ] Ҳамаи истилоҳот бо [GLOSSARY.md](../GLOSSARY.md) мувофиқанд.
- [ ] [modules.md](./modules.md) ба ҳамин 33 самт мувофиқ аст (модулҳо метавонанд донатар бошанд).

## 12. Пайвандҳо (Related docs)

- Феҳристи модулҳо (ном/экран/вобастагӣ) → [modules.md](./modules.md)
- Истилоҳот → [GLOSSARY.md](../GLOSSARY.md)
- Роль ва permission → [user-roles.md](./user-roles.md), [permissions-matrix.md](./permissions-matrix.md)
- Қоидаҳои бизнес → [business-rules.md](./business-rules.md)
- Меъмории умумӣ ва қоидаи вобастагӣ → [architecture-overview.md](../04-architecture/system-context.md)
- Event-ҳо → [event-architecture.md](../04-architecture/event-architecture.md), [websocket-events.md](../06-api/websocket-events.md)
- Entity ва статусҳо → [entity-catalog.md](../05-data/entity-catalog.md), [status-transitions.md](../05-data/status-transitions.md), [invariants.md](../05-data/invariants.md)
- API → [endpoint-catalog.md](../06-api/endpoint-catalog.md), [errors.md](../06-api/errors.md)
- Notification/Reports → [notification-matrix.md](./notification-matrix.md), [reports-catalog.md](./reports-catalog.md)
- Threats → [threat-model.md](../08-security/threat-model.md)
- Assumptions / Open questions / Decisions → [ASSUMPTIONS.md](../ASSUMPTIONS.md), [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), [DECISIONS.md](../DECISIONS.md)
