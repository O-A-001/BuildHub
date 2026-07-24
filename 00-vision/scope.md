# Scope — MVP vs Later vs Future

> Ҷузъи `00-vision`. Ин ҳуҷҷат **сарҳади қатъии** BuildHub Core (Phase 1) -ро муайян мекунад: чӣ дар MVP аст (In), чӣ нест (Out / Anti-scope), ва чӣ ба Later (Phase 2) ё Future мегузарад. Ин **манбаи мурофиаи scope creep** аст.
>
> Роадмап ва пайдарпаии кор → [../12-roadmap/mvp.md](../12-roadmap/mvp.md) · Принсипи MVP-focus → [product-principles.md](./product-principles.md) · Тасмимҳо → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose

Додани **сарҳади ягона ва равшан**, то ки ҳам product, ҳам engineering ва ҳам фурӯш якхела фаҳманд, ки Phase 1 чиро дар бар мегирад. Ҳар дархости фича бо ин ҳуҷҷат санҷида мешавад. Тартиби фазаҳо: **Core → Operations → Intelligence (AI) → Ecosystem**.

## 2. Принсипҳои сарҳадгузорӣ

- **Ядрои арзиш аввал:** гардиши асосии фурӯш `lead → booking → contract → payment` пурра ва бехато кор кунад (принсипи MVP-focus → [product-principles.md](./product-principles.md)).
- **Ивази Excel, на ивази ERP:** Phase 1 Excel-ро иваз мекунад, на системаи муҳосибии пурраро.
- **Архитектура барои оянда омода, вале сохта нашуда:** modular monolith, mobile-ready API, multi-currency — заминаи Later/Future-ро мегузоранд, вале фичаҳои Later ҳозир **сохта намешаванд**.

## 3. MVP Scope (Phase 1 — In)

Рӯйхати расмии MVP. Ин бояд бо [../12-roadmap/mvp.md](../12-roadmap/mvp.md) ҳамоҳанг бошад.

### 3.1. Асос (Platform & Tenancy)
- **Company** (Tenant), Multi-tenancy: shared DB + shared schema, `company_id` дар ҳар сатр
- **Users**, **Roles**, **Permissions** (RBAC + scope: company/branch/project/own-record)
- **Audit log** (append-only)
- Localization **TJ + RU**, Responsive web, **REST API `/api/v1/`**

### 3.2. Амволӣ (Property)
- Иерархия: **Project → Building → Block → Entrance (подъезд) → Floor → Unit**
- **Unit** (квартира/офис/retail/warehouse/garage/parking/other)
- **Unit pricing**
- **Chessboard** (шахматка — ҳолати ҳар unit)
- **Excel import**

### 3.3. CRM & Фурӯш
- **CRM**, **Leads**, **Clients**, **Activities**
- **Bookings** (бо lock + optimistic locking)
- **Discount approval** (workflow-и тасдиқи тахфиф)
- **Contracts**

### 3.4. Молия
- **Payment schedules** (график-и пардохт, рассрочка)
- **Payments** (immutable, reversal/сторно)
- **Receipts**

### 3.5. Интерфейсҳо
- **Public catalog** (каталоги оммавии unit-ҳои озод)
- **Basic dashboard**
- **Notifications** (см. [../02-product/notification-matrix.md](../02-product/notification-matrix.md))
- **Customer Portal (basic)** — auth phone + OTP, график/пардохт/receipt

## 4. Later (Phase 2 — Operations, берун аз MVP)

Инҳо баъд аз Core меоянд; ҳозир **сохта намешаванд**, вале архитектура онҳоро манъ намекунад.

- Construction/operations tracking, смета (estimates), тендер/supplier
- Document management-и пешрафта, шаблонҳои Contract-и ҳуқуқӣ
- Гузоришҳои пешрафта ва BI dashboards
- Онлайн эквайринг / интеграцияи пардохт
- Интеграцияи муҳосибӣ (масалан export ба 1С)
- Mobile app (Flutter) бо ҳамин API
- Роли васеътар, филиалҳои мураккаб, workflow-и танзимшаванда

## 5. Future (Phase 3+ — Intelligence & Ecosystem)

- **Intelligence/AI**: скоринги lead, пешгӯии фурӯш, тавсияи нарх
- **Ecosystem/marketplace**: banks, mortgage (ипотека), insurance (суғурта)
- Ҳамгироии bank/эквайринги худӣ
- BIM, Digital Twin, blockchain, drone, face recognition
- No-code builder, advanced accounting-и пурра

## 6. Ҷадвали ягона — Scope matrix

| Ҳавза | MVP (Phase 1 · Core) | Later (Phase 2 · Operations) | Future (Phase 3+ · Intelligence/Ecosystem) |
|---|---|---|---|
| Tenancy & Users | Company, Users, Roles, Permissions, Audit | Branch-и мураккаб, workflow-и танзимшаванда | — |
| Property | Project→Unit иерархия, Pricing, Chessboard, Excel import | Construction/смета tracking | BIM, Digital Twin |
| CRM/Sales | Leads, Clients, Activities, Bookings, Discount approval, Contracts | Contract-шаблонҳои ҳуқуқӣ, tender/supplier | AI lead scoring, sales forecast |
| Finance | Payment schedules, Payments, Receipts, Reversal | Онлайн эквайринг, export ба муҳосибӣ | Bank/mortgage/insurance ecosystem, gateway-и худӣ |
| Interfaces | Public catalog, Basic dashboard, Notifications, Customer Portal (basic) | BI dashboards, Portal-и пешрафта | Marketplace, no-code builder |
| Clients (apps) | Responsive web (Next.js monorepo) | Mobile app (Flutter) | — |
| Localization | TJ + RU | Забонҳои иловагӣ (минтақа) | — |
| Payments infra | Сабти дастии пардохт | Интеграцияи эквайринг | Payment gateway-и худӣ, blockchain |

## 7. Anti-scope (чӣ дар MVP ҚАТЪӢ НЕ)

Ин рӯйхат **сареҳ** аст, то ки таҳти фишор ворид нашаванд. Агар дархост ба яке аз инҳо расад — ҷавоб «не, Later/Future» аст (принсипи MVP-focus → [product-principles.md](./product-principles.md)).

| # | Дар MVP НЕ | Чаро | Ба кадом фаза |
|---|---|---|---|
| AS-01 | AI / скоринг / пешгӯӣ | Аввал дата ва гардиши асосӣ лозим | Future (Intelligence) |
| AS-02 | Ecosystem / marketplace (bank, ипотека, суғурта) | Вобаста ба ҳамкорони берунӣ, мураккаб | Future |
| AS-03 | Payment gateway-и худӣ / эквайринги online | Танзим ва бехатарии мураккаб; бозор нақдӣ-майл | Later/Future |
| AS-04 | Микросервисҳо | Modular monolith кофист; микросервис overhead-и бемаврид | — (қарор: [../DECISIONS.md](../DECISIONS.md)) |
| AS-05 | Муҳосибии пурра (иваз кардани 1С) | Scope-и азим; MVP Excel-ро иваз мекунад, на муҳосибиро | Later (интеграция) |
| AS-06 | BIM, Digital Twin, blockchain, drone, face recognition | Берун аз арзиши асосии фурӯш | Future |
| AS-07 | No-code builder | Мураккабии азим, барои персонаҳои ҳадаф зарур нест | Future |
| AS-08 | Mobile app (Flutter) сохташуда | API mobile-ready аст, вале app худаш Phase 1 нест | Later |
| AS-09 | Schema-per-tenant / db-per-tenant | Қарор: shared DB + shared schema | — ([../14-decisions/](../14-decisions/)) |
| AS-10 | Offline mode | Мураккабии sync; интернет mobile-first вале online | Later (Open Question) |

## 8. Сарҳадҳои норавшан (In/Out — эҳтиёткорона)

Баъзе чизҳо дар сарҳад ҳастанд; тасмим ҳамчун Assumption/Open Question сабт мешавад, НЕ ҳамчун факт:

- **Contract-шаблонҳои ҳуқуқии мушаххаси TJ** — MVP модели умумии Contract дорад; шаклҳои ҳуқуқии расмӣ → **Open Question** ([../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).
- **Гузоришҳо** — MVP «basic dashboard» + reports-catalog-и маҳдуд; BI-и пурра = Later (см. [../02-product/reports-catalog.md](../02-product/reports-catalog.md)).
- **Multi-currency** — TJS default, USD дастгирӣ мешавад; вале FX/конверсияи автоматӣ **Out** (Open Question).
- **Virus scan барои файлҳо** — recommended/future, дар MVP ҳатмӣ нест (см. [product-principles.md](./product-principles.md) секюрити).
- **Super-admin app** — provision-и tenant дар MVP; доираи пурраи амалҳо → бо [../08-security/threat-model.md](../08-security/threat-model.md) ҳамоҳанг.

## 9. Меъёрҳои дохилшавӣ ба MVP (Definition of "in scope")

Фича танҳо вақте «in MVP» аст, ки ҳамаи инҳо дуруст бошанд:
1. Ба гардиши асосии `lead → booking → contract → payment` хизмат мекунад **ё** барои платформа/бехатарӣ зарур аст.
2. Ба ҳадди ақ як персонаи асосӣ баста аст ([target-users.md](./target-users.md)).
3. Метрикаи муваффақият дорад ([success-metrics.md](./success-metrics.md)).
4. Ягон принсипро вайрон намекунад ([product-principles.md](./product-principles.md)).

Агар яке аз инҳо нест — фича Later/Future аст.

## 10. Open Questions

- Оё Customer Portal (basic) бояд notification-и push дошта бошад ё танҳо email/SMS дар MVP?
- Оё Excel import бояд update-и мавҷуда (upsert) кунад ё танҳо create дар MVP?
- Сатҳи гузоришҳо дар MVP то куҷо? (dashboard vs reports-catalog)
- Оё offline mode ба Later дохил мешавад ё дертар?

Ҳама → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 11. Пайвандҳо

- [../12-roadmap/mvp.md](../12-roadmap/mvp.md) — пайдарпаӣ ва tranche-ҳои MVP
- [target-users.md](./target-users.md) · [product-principles.md](./product-principles.md) · [success-metrics.md](./success-metrics.md)
- [../DECISIONS.md](../DECISIONS.md) · [../14-decisions/](../14-decisions/) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- [../02-product/business-rules.md](../02-product/business-rules.md) · [../05-data/entity-catalog.md](../05-data/entity-catalog.md)
