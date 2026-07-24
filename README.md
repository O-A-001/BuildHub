# BuildHub — Документатсияи меъморӣ (Architecture Docs)

> **Status: Draft** · Version: 0.1 · Марҳила: **Phase 1 — BuildHub Core**
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — англисӣ. Забони код/файл — англисӣ.

Ин repository **ҳуҷҷатнигории меъморӣ** (architecture documentation) барои BuildHub аст —
на худи код. Ин ҷо **source of truth** барои қарорҳо (decisions), терминология,
модели маълумот (data model), API contract, workflow-ҳо ва талаботи амниятӣ (security)
нигоҳ дошта мешавад. Developer, architect, PM ва security engineer пеш аз навиштани код
ин ҳуҷҷатҳоро мехонанд.

---

## 1. BuildHub чист?

**BuildHub** — multi-tenant SaaS платформа барои **идоракунии ширкатҳои сохтмонӣ ва
девелоперони амволи ғайриманқул** (real-estate developers). Як ширкат = як **Company**
(Tenant). Ҳама маълумоти ширкат дар доираи ҳамон tenant ҷудо (isolated) нигоҳ дошта мешавад.

Платформа тамоми давраи фурӯшро дар бар мегирад:

```
Lead (контакти потенсиалӣ)
   → Client (субъекти сабтшуда)
      → Booking (нигоҳдории муваққатии Unit)
         → Contract (созишномаи ҳуқуқӣ)
            → Payments (пардохтҳо аз рӯи график)
               → Sale (Unit фурӯхташуда)
                  → Customer Portal (кабинети харидор)
```

### Ваъдаи маҳсулот (Product Promise)

> **«Аз дархости аввал то супоридани калид — ҳама дар як платформа.»**
> *(From the first inquiry to handing over the keys — all in one platform.)*

Як манбаи ягона барои CRM, каталоги объектҳо (property catalog), chessboard-и фурӯш
(шахматка), брон, шартнома, графики пардохт, receipt, портали харидор ва ҳисоботҳо —
бидуни Excel-и парокандаву чатҳои гуногун.

### Марҳилаҳои маҳсулот (Product Phases)

| Марҳила | Ном | Мазмуни асосӣ | Ҳолат |
|---|---|---|---|
| **1** | **BuildHub Core** | Внутренняя система: CRM, property, sales, finance, portal | **Ҳозира (in scope)** |
| 2 | Operations | Строительство, снабжение (supply), задачи, документооборот | Future |
| 3 | Intelligence (AI) | Прогноз, скоринг lead, аналитика, тавсияҳо | Future |
| 4 | Ecosystem | Marketplace, интеграцияҳо (банк, ипотека, суғурта) | Future |

> Тафсилот → [`00-vision/`](./00-vision/) ва [`12-roadmap/`](./12-roadmap/).
> Он чӣ дар MVP **нест** (AI, банк, ипотека, blockchain, микросервис ва ғ.) —
> алоҳида нигоҳ дошта мешавад, нигаред: [`13-future/`](./13-future/).

---

## 2. Доираи MVP (Phase 1 Scope)

MVP аз ин блокҳо иборат аст (ҳар кадом ҳуҷҷати худро дорад):

- **Ташкилот ва дастрасӣ:** Company, Users, Roles, Permissions (RBAC + scope), Audit log
- **Объектҳо (Property):** Project → Building → Block → Entrance (подъезд) → Floor → Unit,
  Unit pricing, **Chessboard** (шахматка)
- **CRM ва фурӯш:** Leads, Clients, Activities, Bookings, Discount approval, Contracts
- **Молия (Finance):** Payment schedules, Payments, Receipts (Decimal, currency-aware: TJS/USD)
- **Берунӣ (Public/Portal):** Public catalog, Customer Portal (basic)
- **Ёрирасон:** Basic dashboard, Notifications, Excel import, TJ+RU localization,
  Responsive web, REST API `/api/v1/`

Рӯйхати пурраи хусусиятҳо ва фарқи «дар MVP ҳаст / нест» →
[`02-product/`](./02-product/) ва [`12-roadmap/`](./12-roadmap/).

---

## 3. Ин repo чӣ гуна ташкил шудааст

Ҳуҷҷатҳо мувофиқи **марҳилаи фикрронӣ** (тартиби меъморӣ) рақамгузорӣ шудаанд —
аз vision то decisions. Тартиб маънои приоритет надорад, балки **тартиби хониш** аст.

| Папка | Мавзӯъ | Дар ин ҷо чӣ ҳаст |
|---|---|---|
| [`00-vision/`](./00-vision/) | Vision & Strategy | Ваъда, марҳилаҳо, persona, стратегияи маҳсулот |
| [`01-research/`](./01-research/) | Research | Таҳлили бозор, рақибон, тадқиқоти domain |
| [`02-product/`](./02-product/) | Product | Роль, permission-matrix, business rules, notification & reports catalog |
| [`03-domains/`](./03-domains/) | Domains | Тавсифи ҳар domain (Django app) ва масъулияти он |
| [`04-architecture/`](./04-architecture/) | Architecture | Modular monolith, multi-tenancy, tech stack, event architecture |
| [`05-data/`](./05-data/) | Data | Entity catalog, status transitions, invariants, ERD diagrams |
| [`06-api/`](./06-api/) | API | Endpoint catalog, errors, websocket events, конвенцияҳои API |
| [`07-workflows/`](./07-workflows/) | Workflows | Lead→Sale, booking, discount approval, payment, Excel import |
| [`08-security/`](./08-security/) | Security | Threat model, auth, RBAC, tenant isolation |
| [`09-frontend/`](./09-frontend/) | Frontend | Next.js monorepo, apps/packages, i18n, design system |
| [`10-infrastructure/`](./10-infrastructure/) | Infrastructure | Deploy, environment, observability, backup |
| [`11-quality/`](./11-quality/) | Quality | Testing strategy, code standards, performance |
| [`12-roadmap/`](./12-roadmap/) | Roadmap | Milestone, release plan, приоритетҳо |
| [`13-future/`](./13-future/) | Future | Он чӣ дар MVP нест: AI, ecosystem, банк, BIM ва ғ. |
| [`14-decisions/`](./14-decisions/) | Decisions (ADR) | Architecture Decision Records (ADR-*) |
| [`diagrams/`](./diagrams/) | Diagrams | Диаграммаҳои умумӣ (C4, sequence, ERD-и умумӣ) |

**Индекси пурра бо линк ба ҳар файл → [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md).**

### Ҳуҷҷатҳои асосӣ дар root

| Файл | Вазифа |
|---|---|
| [`README.md`](./README.md) | Ин файл — нуқтаи вуруд (entry point) |
| [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md) | Индекси навигатсия аз рӯи папка ва рол |
| [`GLOSSARY.md`](./GLOSSARY.md) | Терминологияи ягона (source of truth) |
| [`DECISIONS.md`](./DECISIONS.md) | Рӯйхати ҳамаи ADR-ҳо бо status |
| [`ASSUMPTIONS.md`](./ASSUMPTIONS.md) | Фарзияҳо (assumptions), ки ҳанӯз тасдиқ нашудаанд |
| [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md) | Саволҳои кушода, ки ҷавоб мехоҳанд |

> **Эзоҳ (Assumption):** Феҳрасти папкаҳо аллакай сохта шудааст, вале аксари файлҳо
> ҳанӯз навишта мешаванд. Линкҳо ба масири **ниҳоӣ** (intended path) ишора мекунанд;
> файле, ки ҳанӯз нест, дар [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md) бо
> нишонаи `planned` қайд карда мешавад.

---

## 4. Тартиби хониш (Reading Order)

Аз рӯи рол хонед — на ҳама папкаро аз аввал то охир.

**Developer (backend/frontend) — бори аввал:**
1. [`GLOSSARY.md`](./GLOSSARY.md) — истилоҳот
2. [`04-architecture/`](./04-architecture/) — modular monolith, multi-tenancy, event architecture
3. [`05-data/`](./05-data/) — entity catalog, status transitions, invariants
4. [`06-api/`](./06-api/) — endpoint catalog, errors, конвенцияҳо
5. [`02-product/permissions-matrix.md`](./02-product/permissions-matrix.md) — permission-ҳо
6. Ҳуҷҷати domain-и худ дар [`03-domains/`](./03-domains/)

**Architect:** `00-vision` → `04-architecture` → [`14-decisions/`](./14-decisions/) (ADR-ҳо) → `05-data` → `08-security`.

**PM / Product:** `00-vision` → [`02-product/`](./02-product/) → [`07-workflows/`](./07-workflows/) → [`12-roadmap/`](./12-roadmap/).

**Security engineer:** [`08-security/threat-model.md`](./08-security/threat-model.md) → `04-architecture` (multi-tenancy) → [`05-data/invariants.md`](./05-data/invariants.md) → [`06-api/errors.md`](./06-api/errors.md).

> Навигатсияи муфассал аз рӯи рол → [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md#навигатсия-аз-рӯи-рол).

---

## 5. Конвенцияҳо (Conventions)

Ин қоидаҳо **қатъӣ** ва дар ҳама ҳуҷҷат як хел риоя мешаванд.

### 5.1. Забон ва кодировка

- **Матни асосӣ — тоҷикӣ (кириллӣ).**
- **Истилоҳи техникӣ — англисӣ:** `modular monolith`, `tenant`, `idempotency`, `webhook` ва ғ.
- **Русиро дар қавс** ҷое ки фоиданок аст: (подъезд), (смета), (сторно), (шахматка).
- **Номи файл ва папка — ҳамеша англисӣ**, `kebab-case`, `.md`.
- **Кодировка — ҳамеша UTF-8**, бе BOM.

### 5.2. Терминологияи ягона (қатъӣ)

Ин фарқҳо **ҳатмист** ва набояд омехта шаванд:

| Истилоҳ | Маъно |
|---|---|
| **Company** = Tenant | Ширкати сохтмонӣ. Дар код `Company`, дар матн «ширкат». |
| **Lead** | Контакти потенсиалӣ дар воронка (қаблан unqualified). |
| **Client** | Субъекти сабтшуда (шахс/ташкилот). |
| **Customer** | Харидоре, ки **portal access** дорад (Client-е ки харид/брон кард). |
| **Project → Building → Block → Entrance (подъезд) → Floor → Unit** | Иерархияи объект — ҳамеша ҳамин тартиб. |
| **Unit** | Объекти фурӯшшаванда: квартира/офис/retail/warehouse/garage/parking/other. |
| **Booking ≠ Contract ≠ Sale** | Booking = нигоҳдории муваққатӣ; Contract = созишномаи ҳуқуқӣ; Sale = ҳолати амалишуда. |

> Таърифи пурра ва source of truth → [`GLOSSARY.md`](./GLOSSARY.md).
> Дар ҳуҷҷатҳо истилоҳро **такрор накунед** — ба GLOSSARY link кунед.

### 5.3. Формати қарор (Decision Format)

Ҳар қарори меъморӣ бояд **чор ҷузъ** дошта бошад:

- **Rationale** — чаро ҳамин интихоб шуд.
- **Trade-off** — чиро қурбон кардем.
- **Risk** — хатари боқимонда.
- **Alternative** — варианти рад-шуда ва сабаби рад.

Қарорҳои калон дар [`14-decisions/`](./14-decisions/) ҳамчун **ADR** (Architecture Decision
Record) навишта мешаванд ва дар [`DECISIONS.md`](./DECISIONS.md) индекс мешаванд.

### 5.4. Source of truth (такрор манъ)

Ҳар мавзӯъ **як** ҷои ҳақиқат дорад. Ба он **link** кунед, мазмунро копӣ **накунед** —
то ду ҷои ихтилофнок ба вуҷуд наояд.

| Мавзӯъ | Source of truth |
|---|---|
| Терминология | [`GLOSSARY.md`](./GLOSSARY.md) |
| Фарзияҳо | [`ASSUMPTIONS.md`](./ASSUMPTIONS.md) |
| Саволҳои кушода | [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md) |
| Қарорҳо | [`DECISIONS.md`](./DECISIONS.md) + [`14-decisions/`](./14-decisions/) |
| Роль ва permission | [`02-product/user-roles.md`](./02-product/user-roles.md), [`02-product/permissions-matrix.md`](./02-product/permissions-matrix.md) |
| Business rules | [`02-product/business-rules.md`](./02-product/business-rules.md) |
| Entity ва status | [`05-data/entity-catalog.md`](./05-data/entity-catalog.md), [`05-data/status-transitions.md`](./05-data/status-transitions.md), [`05-data/invariants.md`](./05-data/invariants.md) |
| Endpoint ва error | [`06-api/endpoint-catalog.md`](./06-api/endpoint-catalog.md), [`06-api/errors.md`](./06-api/errors.md) |
| Event | [`04-architecture/event-architecture.md`](./04-architecture/event-architecture.md), [`06-api/websocket-events.md`](./06-api/websocket-events.md) |
| Threat | [`08-security/threat-model.md`](./08-security/threat-model.md) |

Харитаи пурра → [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md#source-of-truth-map).

### 5.5. Услуби навиштан

- **Маълумоти номаълумро ҳамчун `Assumption` ё `Open Question` қайд кун — НЕ ҳамчун факт.**
- Ҳеҷ чизро бедалел «production-ready» нагӯ.
- Матни умумии холӣ (generic filler) манъ. Ҳар сарлавҳа бояд мазмуни амалӣ дошта бошад.
- Schema/JSON/pseudocode-и **кӯтоҳ** танҳо вақте, ки архитектураро мефаҳмонад —
  на коди пурраи production.
- Байни ҳуҷҷатҳо **relative markdown link** истифода бар (`../05-data/invariants.md`), на absolute.

---

## 6. Асосҳои меъморӣ (Accepted Decisions — хулоса)

Ин қарорҳо **қабулшуда** (accepted) ҳастанд. Тафсили пурра бо
rationale/trade-off/risk/alternative дар ADR-и мувофиқ. Ин ҷо танҳо хулоса:

| Соҳа | Қарор | ADR (planned) |
|---|---|---|
| Backend | Python + Django + DRF + Channels + Celery/Beat; **Modular Monolith** | [`14-decisions/`](./14-decisions/) |
| Модули домен | Django apps бо dependency rule қатъӣ; cross-domain танҳо тавассути service layer + domain events; direct ORM reach-in **манъ** | [`04-architecture/`](./04-architecture/) |
| Multi-tenancy | **Shared database + shared schema**; ҳар сатр `company_id`; tenant-scoped base manager + middleware | [`04-architecture/`](./04-architecture/) |
| Data store | PostgreSQL; cache/broker Redis; async Celery(+Beat); realtime Channels + Redis channel layer | — |
| Frontend | Next.js + React + TypeScript, **monorepo** (web-dashboard, customer-portal, public-website, super-admin) | [`09-frontend/`](./09-frontend/) |
| Mobile | Flutter — **future**, ҳамин API-ро истифода мебарад | [`13-future/`](./13-future/) |
| Auth | JWT access+refresh бо rotation; staff email/username+password (+optional TOTP); customer phone+OTP | [`08-security/`](./08-security/) |
| Files | S3-compatible/MinIO; metadata дар Postgres, binary дар object storage; private bucket + signed URL; authorization **пеш аз** signing | [`08-security/`](./08-security/) |
| API | REST versioned `/api/v1/`; drf-spectacular OpenAPI; unified error envelope; pagination; **Idempotency-Key**; optimistic locking (`row_version`) + `SELECT FOR UPDATE` барои booking & stock | [`06-api/`](./06-api/) |
| AuthZ | **RBAC + scope** (company/branch/project/own-record); permission = `"domain.action"` | [`02-product/permissions-matrix.md`](./02-product/permissions-matrix.md) |
| Audit | Append-only `audit_log` (actor, company, branch, role, action, entity, old, new, reason, request_id, ip, ua, ts, source) | [`08-security/`](./08-security/) |
| Money | **Decimal**, currency-aware (default **TJS сомонӣ**, USD supported), **НЕ float**; correction = reversal (сторно), НЕ silent edit; payment & stock records immutable, ledger-like | [`05-data/invariants.md`](./05-data/invariants.md) |

> Микросервис **ҳоло НЕ** — modular monolith интихоб шуд (rationale дар ADR).
> Cross-tenant query = **CRITICAL risk**, манъи қатъӣ (нигаред: [`08-security/threat-model.md`](./08-security/threat-model.md)).

---

## 7. Қарорҳо марбут ба худи ин repo (Docs-repo decisions)

Ин ду қарор ба **ҳуҷҷатнигорӣ** дахл доранд (на ба маҳсулот), бинобар ин ин ҷо оварда шуданд.

### Decision D-README-1: Docs-as-code (Markdown дар repo)

- **Rationale:** Ҳуҷҷат дар кита версия карда мешавад, дар PR review мешавад, ба код
  наздик мемонад ва diff-и таърих дорад. Developer онро дар ҳамон муҳити код мехонад.
- **Trade-off:** Форматтинги пешрафта (диаграммаи интерактивӣ, комментарий) назар ба
  Confluence/Notion маҳдудтар аст; диаграммаҳо ҳамчун файл нигоҳ дошта мешаванд.
- **Risk:** Бе интизом ҳуҷҷат аз код қафо мемонад (documentation drift). Коҳиш: ADR +
  source-of-truth link + review дар PR.
- **Alternative (рад):** Confluence/Notion — рад шуд, зеро аз код ҷудо мешавад ва
  версиякунии ягона бо код надорад.

### Decision D-README-2: Забони асосӣ — тоҷикӣ (кириллӣ)

- **Rationale:** Тими асосӣ ва мизоҷон тоҷикзабонанд; истилоҳи domain (сохтмон, фурӯш)
  ба тоҷикӣ фаҳмотар аст.
- **Trade-off:** Ҷалби developer-и хориҷӣ душвортар; истилоҳи техникӣ бо ҳам омехта мешавад.
  Коҳиш: истилоҳи техникӣ ҳамеша англисӣ мемонад, код/API англисӣ аст.
- **Risk:** Номувофиқии терминология байни тоҷикӣ/русӣ/англисӣ. Коҳиш: [`GLOSSARY.md`](./GLOSSARY.md)
  ҳамчун source of truth.
- **Alternative (рад):** Англисии пурра — рад шуд, зеро ба фаҳмиши тими маҳаллӣ халал мерасонад;
  русии пурра — рад шуд, зеро забони расмии маҳсулот тоҷикӣ аст.

---

## 8. Статуси ҳуҷҷат (Document Status)

Ҳама ҳуҷҷат яке аз ин status-ҳоро дорад (дар сарлавҳаи файл нишон дода мешавад):

| Status | Маъно |
|---|---|
| **Draft** | Дар кор аст; метавонад тағйир ёбад; ба он такя накунед бе тасдиқ. |
| **Review** | Пур навишта шуд, дар review аст. |
| **Accepted** | Тасдиқшуда; source of truth. |
| **Superseded** | Кӯҳна; бо ҳуҷҷати навтар иваз шуд (link ба нав). |
| **Deprecated** | Дигар истифода намешавад. |

> **Ҳолати умумии ин repo: `Draft`.** Феҳраст сохта шуд, файлҳо тадриҷан навишта мешаванд.
> Файли `planned` = ҳанӯз навишта нашуда (нигаред: [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md)).

---

## 9. Чӣ гуна саҳм гузоштан (Contributing)

1. **Пеш аз навиштан** [`GLOSSARY.md`](./GLOSSARY.md) ва конвенцияҳои боло (§5) хонед.
2. **Терминологияро дуруст истифода бар** — Lead/Client/Customer, Booking/Contract/Sale,
   иерархияи Project→…→Unit-ро омехта накунед.
3. **Такрор накунед** — ба source of truth link кунед, мазмунро копӣ накунед.
4. **Ҳар қарор** бояд rationale/trade-off/risk/alternative дошта бошад; қарори калон = ADR.
5. **Номаълумиро** ҳамчун `Assumption` ([`ASSUMPTIONS.md`](./ASSUMPTIONS.md)) ё
   `Open Question` ([`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md)) қайд кун — НЕ ҳамчун факт.
6. **Шаблони 20-бахш** истифода бар, ҷое ки мувофиқ аст (§10 поён). На ҳама бахш ҳатмист,
   вале ҳуҷҷат бояд пурра ва барои developer амалӣ бошад.
7. **Link-ҳо** relative бошанд; файлро UTF-8 нигоҳ дор; номи файл англисӣ, `kebab-case`.
8. Файли нав сохтед → онро ба [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md) илова кунед.

### Шаблони 20-бахш (Document Template)

Барои ҳуҷҷати domain/feature ин бахшҳоро истифода бар (танҳо мувофиқашро):

`Purpose` · `Scope` · `Actors` · `Definitions` · `Business rules` · `Data model` ·
`Workflow` · `Permissions` · `API considerations` · `Events` · `Validation` ·
`Edge cases` · `Failure scenarios` · `Security` · `Audit` · `Performance` ·
`Testing` · `Risks` · `Open questions` · `Acceptance criteria`.

---

## 10. Линкҳои зуд (Quick Links)

- Индекси пурра → [`ARCHITECTURE_INDEX.md`](./ARCHITECTURE_INDEX.md)
- Терминология → [`GLOSSARY.md`](./GLOSSARY.md)
- Қарорҳо → [`DECISIONS.md`](./DECISIONS.md) · [`14-decisions/`](./14-decisions/)
- Модели маълумот → [`05-data/entity-catalog.md`](./05-data/entity-catalog.md)
- API → [`06-api/endpoint-catalog.md`](./06-api/endpoint-catalog.md)
- Амният → [`08-security/threat-model.md`](./08-security/threat-model.md)
- Фарзияҳо / Саволҳо → [`ASSUMPTIONS.md`](./ASSUMPTIONS.md) · [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md)
