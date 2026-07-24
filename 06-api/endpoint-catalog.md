# Endpoint Catalog (Рӯйхати ягонаи endpoint-ҳои REST)

> Ин файл **манбаи ягонаи ҳақиқат (source of truth)** барои ҳамаи endpoint-ҳои асосии
> REST API-и BuildHub аст. Ҳар домен (Django app) як ҷадвал дорад:
> **Method · Path · Purpose · Permission · Idempotent? · Pagination?**
>
> Қоидаҳои умумӣ (envelope, versioning, status, pagination) → [api-principles](./api-principles.md).
> Формати хато → [errors](./errors.md). WebSocket → [websocket-events](./websocket-events.md).
> Permission-ҳо → [permissions-matrix](../02-product/permissions-matrix.md). Истилоҳ → [GLOSSARY](../GLOSSARY.md).
>
> Домейнҳо → [03-domains](../03-domains/). Entity → [entity-catalog](../05-data/entity-catalog.md).
> State transitions → [status-transitions](../05-data/status-transitions.md).

## Конвенсияҳои ҷадвал

- Ҳама path нисбат ба **base** `/{env}/api/v1` дода мешаванд; дар ҷадвал префикс `/api/v1` навишта.
- `{id}` = UUID-и ресурс. `company_id` **ҳеҷ гоҳ** дар path/query нест — аз JWT/tenant (ниг. [api-principles §12](./api-principles.md#12-security-қоидаҳои-contract-сатҳӣ)).
- **Permission** = `domain.action` (ниг. [permissions-matrix](../02-product/permissions-matrix.md)); `—` = public/anonymous; `auth` = танҳо authenticated.
- **Idempotent?** — оё `Idempotency-Key` дастгирӣ мешавад (money/stock/create-и такроршаванда).
  `PUT/PATCH/DELETE` табиатан idempotent; сутун барои `POST`-и муҳим.
- **Pagination?** — `page` (page-number), `cursor` (cursor-based), `—` (single/no list).
- Scope (`[MVP]` / `[Later]`) дар сарлавҳаи ҳар домен.

## Мундариҷа

1. [Platform / Super-admin](#1-platform--super-admin)
2. [Auth ва Accounts](#2-auth-ва-accounts-accounts-memberships)
3. [Companies ва Subscriptions](#3-companies-ва-subscriptions)
4. [Employees / Users / Roles](#4-employees--users--roles)
5. [Properties (иерархия, нарх, chessboard)](#5-properties)
6. [CRM (Leads, Clients, Activities)](#6-crm)
7. [Bookings ва Approvals (discount)](#7-bookings-ва-approvals)
8. [Contracts](#8-contracts)
9. [Finance (payment schedules, payments, receipts)](#9-finance)
10. [Public catalog ва Customer Portal](#10-public-catalog-ва-customer-portal)
11. [Notifications](#11-notifications)
12. [Documents / Files](#12-documents--files)
13. [Imports / Exports (Excel)](#13-imports--exports)
14. [Dashboard / Analytics / Reports](#14-dashboard--analytics--reports)
15. [Audit](#15-audit)
16. [Construction ва Tasks (Operations — Later)](#16-construction-ва-tasks-later)
17. [Warehouses, Procurement, Suppliers, Contractors (Later)](#17-warehouses-procurement-suppliers-contractors-later)
18. [Support (Later)](#18-support-later)
19. [Schema / Meta endpoints](#19-schema--meta)

---

## 1. Platform / Super-admin

> Cross-tenant, танҳо **Super Admin** (платформа). App: [companies](../03-domains/companies.md), [subscriptions](../03-domains/subscriptions.md). `[MVP-adjacent]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| POST | `/api/v1/admin/companies` | Сохтани tenant (ширкат) нав | `platform.company.create` | ✅ | — |
| GET | `/api/v1/admin/companies` | Рӯйхати ҳамаи tenant | `platform.company.read` | — | page |
| GET | `/api/v1/admin/companies/{id}` | Тафсили tenant | `platform.company.read` | — | — |
| PATCH | `/api/v1/admin/companies/{id}` | Тағйир (plan, status) | `platform.company.update` | — | — |
| POST | `/api/v1/admin/companies/{id}/suspend` | Муваққатан манъ | `platform.company.suspend` | ✅ | — |
| POST | `/api/v1/admin/companies/{id}/activate` | Фаъол кардан | `platform.company.suspend` | ✅ | — |
| GET | `/api/v1/admin/subscriptions` | Рӯйхати обунаҳо | `platform.subscription.read` | — | page |
| GET | `/api/v1/admin/metrics` | Метрикаи платформа | `platform.metrics.read` | — | — |

---

## 2. Auth ва Accounts ([accounts-memberships](../03-domains/accounts-memberships.md))

> App: `accounts`. Auth: JWT access+refresh+rotation. Staff = email/username+password(+TOTP);
> Customer = phone+OTP. Flow → [08-security](../08-security/). `[MVP]`

### 2.1 Staff auth

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| POST | `/api/v1/auth/login` | Login (email/username + password) → access+refresh | — | — | — |
| POST | `/api/v1/auth/token/refresh` | Rotation-и refresh → access нав | — (refresh cookie/body) | — | — |
| POST | `/api/v1/auth/logout` | Бекор кардани refresh (device) | auth | — | — |
| POST | `/api/v1/auth/totp/setup` | Оғози setup-и TOTP | auth | — | — |
| POST | `/api/v1/auth/totp/verify` | Тасдиқи TOTP | auth | — | — |
| POST | `/api/v1/auth/totp/disable` | Хомӯш кардани TOTP | auth | — | — |
| POST | `/api/v1/auth/password/change` | Ивази парол | auth | — | — |
| POST | `/api/v1/auth/password/reset` | Дархости reset (email) | — | ✅ | — |
| POST | `/api/v1/auth/password/reset/confirm` | Тасдиқи reset бо token | — | — | — |

### 2.2 Customer auth (portal)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| POST | `/api/v1/auth/otp/request` | Фиристодани OTP ба телефон | — (rate-limited) | ✅ | — |
| POST | `/api/v1/auth/otp/verify` | Тасдиқи OTP → access+refresh | — | — | — |

### 2.3 Me / sessions / memberships

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/me` | Профили ҷорӣ + memberships + permissions | auth | — | — |
| PATCH | `/api/v1/me` | Тағйири профили худ | auth | — | — |
| GET | `/api/v1/me/sessions` | Рӯйхати device/session | auth | — | page |
| DELETE | `/api/v1/me/sessions/{id}` | Бекор кардани session/device | auth | — | — |
| GET | `/api/v1/me/memberships` | Ширкат/нақшҳои ман | auth | — | — |
| POST | `/api/v1/me/switch-company/{companyId}` | Иваз кардани tenant-и фаъол | auth (аъзо) | — | — |

---

## 3. Companies ва Subscriptions

> Дар доираи tenant (Company Admin). App: [companies](../03-domains/companies.md), [subscriptions](../03-domains/subscriptions.md). `[MVP]` (branch = MVP; billing = Later)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/company` | Профили ширкати ҷорӣ | `company.read` | — | — |
| PATCH | `/api/v1/company` | Тағйири профили ширкат (лого, реквизит) | `company.update` | — | — |
| GET | `/api/v1/company/branches` | Рӯйхати филиалҳо (branch) | `company.branch.read` | — | page |
| POST | `/api/v1/company/branches` | Сохтани филиал | `company.branch.create` | — | — |
| GET | `/api/v1/company/branches/{id}` | Тафсили филиал | `company.branch.read` | — | — |
| PATCH | `/api/v1/company/branches/{id}` | Тағйири филиал | `company.branch.update` | — | — |
| DELETE | `/api/v1/company/branches/{id}` | Ғайрифаъол (soft) | `company.branch.delete` | — | — |
| GET | `/api/v1/company/subscription` | Плани обунаи ҷорӣ + лимитҳо | `company.subscription.read` | — | — |

---

## 4. Employees / Users / Roles

> App: [employees](../03-domains/employees.md) + `accounts`. RBAC → [permissions-matrix](../02-product/permissions-matrix.md), [user-roles](../02-product/user-roles.md). `[MVP]`

### 4.1 Employees / Memberships (даъват ва идора)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/users` | Рӯйхати корбарони ширкат | `users.read` | — | page |
| POST | `/api/v1/users/invite` | Даъвати корбар (email) | `users.invite` | ✅ | — |
| GET | `/api/v1/users/{id}` | Тафсили корбар/membership | `users.read` | — | — |
| PATCH | `/api/v1/users/{id}` | Тағйир (branch, status) | `users.update` | — | — |
| POST | `/api/v1/users/{id}/deactivate` | Ғайрифаъол (блок) | `users.deactivate` | ✅ | — |
| POST | `/api/v1/users/{id}/roles` | Таъини нақш ба корбар | `users.assign_role` | ✅ | — |
| DELETE | `/api/v1/users/{id}/roles/{roleId}` | Гирифтани нақш | `users.assign_role` | — | — |

### 4.2 Roles / Permissions

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/roles` | Рӯйхати нақшҳо (system + custom) | `roles.read` | — | page |
| POST | `/api/v1/roles` | Сохтани нақши custom | `roles.create` | — | — |
| GET | `/api/v1/roles/{id}` | Тафсил + permission-ҳо | `roles.read` | — | — |
| PATCH | `/api/v1/roles/{id}` | Тағйири нақш/scope | `roles.update` | — | — |
| DELETE | `/api/v1/roles/{id}` | Ҳазфи нақши custom | `roles.delete` | — | — |
| PUT | `/api/v1/roles/{id}/permissions` | Танзими permission-ҳо | `roles.update` | — | — |
| GET | `/api/v1/permissions` | Каталоги ҳамаи permission (`domain.action`) | `roles.read` | — | — |

---

## 5. Properties

> Иерархия Project→Building→Block→Entrance→Floor→Unit, нарх, chessboard.
> App: [properties](../03-domains/properties.md). Транзитсияи `Unit.status` → [status-transitions](../05-data/status-transitions.md). `[MVP]`

### 5.1 Projects / Buildings / Blocks / Entrances / Floors

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/projects` | Рӯйхати лоиҳаҳо | `properties.project.read` | — | page |
| POST | `/api/v1/projects` | Сохтани лоиҳа | `properties.project.create` | — | — |
| GET | `/api/v1/projects/{id}` | Тафсили лоиҳа | `properties.project.read` | — | — |
| PATCH | `/api/v1/projects/{id}` | Тағйири лоиҳа | `properties.project.update` | — | — |
| DELETE | `/api/v1/projects/{id}` | Soft-delete лоиҳа | `properties.project.delete` | — | — |
| GET | `/api/v1/projects/{id}/buildings` | Биноҳои лоиҳа | `properties.building.read` | — | page |
| POST | `/api/v1/buildings` | Сохтани бино | `properties.building.create` | — | — |
| GET | `/api/v1/buildings/{id}` | Тафсили бино | `properties.building.read` | — | — |
| PATCH | `/api/v1/buildings/{id}` | Тағйир | `properties.building.update` | — | — |
| GET | `/api/v1/buildings/{id}/blocks` | Блокҳо | `properties.read` | — | page |
| POST | `/api/v1/blocks` | Сохтани блок | `properties.block.create` | — | — |
| POST | `/api/v1/entrances` | Сохтани подъезд (entrance) | `properties.entrance.create` | — | — |
| GET | `/api/v1/blocks/{id}/entrances` | Подъездҳо | `properties.read` | — | page |
| POST | `/api/v1/floors` | Сохтани этаж (floor) | `properties.floor.create` | — | — |
| GET | `/api/v1/entrances/{id}/floors` | Этажҳо | `properties.read` | — | page |

### 5.2 Units

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/units` | Рӯйхат/ҷустуҷӯи воҳид (filter: status, buildingId, priceMin/Max, area) | `properties.unit.read` | — | page |
| POST | `/api/v1/units` | Сохтани воҳид | `properties.unit.create` | — | — |
| GET | `/api/v1/units/{id}` | Тафсили воҳид | `properties.unit.read` | — | — |
| PATCH | `/api/v1/units/{id}` | Тағйир (area, type, attrs) `rowVersion` | `properties.unit.update` | — | — |
| DELETE | `/api/v1/units/{id}` | Soft-delete (танҳо агар free) | `properties.unit.delete` | — | — |
| POST | `/api/v1/units/{id}/hold` | Дастӣ банд/hold кардани воҳид | `properties.unit.hold` | ✅ | — |
| POST | `/api/v1/units/{id}/release` | Озод кардани hold | `properties.unit.hold` | ✅ | — |
| POST | `/api/v1/units/{id}/publish` | Нашр ба каталоги оммавӣ | `properties.unit.publish` | ✅ | — |
| POST | `/api/v1/units/{id}/unpublish` | Гирифтан аз каталог | `properties.unit.publish` | ✅ | — |

### 5.3 Pricing

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/units/{id}/price-history` | Таърихи нарх | `properties.price.read` | — | page |
| PUT | `/api/v1/units/{id}/price` | Танзими нархи базавӣ/тасдиқшуда | `properties.price.set` | — | — |
| POST | `/api/v1/units/bulk-price` | Тағйири нархи гурӯҳӣ (bulk) | `properties.price.bulk` | ✅ | — |
| POST | `/api/v1/units/bulk-status` | Тағйири ҳолати гурӯҳӣ | `properties.unit.bulk` | ✅ | — |

### 5.4 Chessboard (шахматка)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/chessboard` | Matrix-и воҳидҳо аз рӯи building/entrance/floor + ранги ҳолат (filter: buildingId, blockId) | `properties.chessboard.read` | — | — |
| GET | `/api/v1/chessboard/summary` | Ҷамъбаст (шумораи free/booked/sold, м², сумма) | `properties.chessboard.read` | — | — |

---

## 6. CRM

> Lead ≠ Client ≠ Customer ([GLOSSARY](../GLOSSARY.md)). App: [crm](../03-domains/crm.md), [clients](../03-domains/clients.md). `[MVP]`

### 6.1 Leads (воронка)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/leads` | Рӯйхати lead (filter: status, source, assignee) | `crm.lead.read` | — | page |
| POST | `/api/v1/leads` | Сохтани lead | `crm.lead.create` | — | — |
| GET | `/api/v1/leads/{id}` | Тафсили lead | `crm.lead.read` | — | — |
| PATCH | `/api/v1/leads/{id}` | Тағйир (status, assignee) | `crm.lead.update` | — | — |
| POST | `/api/v1/leads/{id}/assign` | Таъин ба менеҷер | `crm.lead.assign` | ✅ | — |
| POST | `/api/v1/leads/{id}/convert` | Табдил ба Client | `crm.lead.convert` | ✅ | — |
| POST | `/api/v1/leads/{id}/lose` | Гумшуда (lost) бо сабаб | `crm.lead.update` | ✅ | — |

### 6.2 Clients

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/clients` | Рӯйхати мизоҷон (сабтшуда) | `crm.client.read` | — | page |
| POST | `/api/v1/clients` | Сохтани client | `crm.client.create` | — | — |
| GET | `/api/v1/clients/{id}` | Тафсил (+booking/contract-ҳо) | `crm.client.read` | — | — |
| PATCH | `/api/v1/clients/{id}` | Тағйир (реквизит, ҳуҷҷат) | `crm.client.update` | — | — |
| POST | `/api/v1/clients/{id}/portal-invite` | Даъват ба Customer Portal (SMS OTP) | `crm.client.portal_invite` | ✅ | — |

### 6.3 Activities

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/activities` | Феҳристи фаъолиятҳо (filter: leadId, clientId, type) | `crm.activity.read` | — | cursor |
| POST | `/api/v1/activities` | Сабти занг/вохӯрӣ/ёддошт/вазифа | `crm.activity.create` | — | — |
| PATCH | `/api/v1/activities/{id}` | Тағйир (натиҷа, deadline) | `crm.activity.update` | — | — |
| POST | `/api/v1/activities/{id}/complete` | Ба анҷом расонидан | `crm.activity.update` | ✅ | — |

---

## 7. Bookings ва Approvals

> Booking = банди муваққатӣ; discount = тасдиқи алоҳида. App: [bookings](../03-domains/bookings.md), [approvals](../03-domains/approvals.md).
> Money/stock-critical → `Idempotency-Key` + `rowVersion` + `SELECT FOR UPDATE` ([invariants](../05-data/invariants.md)). `[MVP]`

### 7.1 Bookings

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/bookings` | Рӯйхати booking (filter: status, unitId, clientId) | `bookings.read` | — | page |
| POST | `/api/v1/bookings` | Сохтани booking (банд кардани Unit) | `bookings.create` | ✅ | — |
| GET | `/api/v1/bookings/{id}` | Тафсили booking | `bookings.read` | — | — |
| PATCH | `/api/v1/bookings/{id}` | Тағйир (мӯҳлат, шарт) `rowVersion` | `bookings.update` | — | — |
| POST | `/api/v1/bookings/{id}/extend` | Дароз кардани мӯҳлат | `bookings.extend` | ✅ | — |
| POST | `/api/v1/bookings/{id}/cancel` | Бекор кардан (Unit озод) | `bookings.cancel` | ✅ | — |
| POST | `/api/v1/bookings/{id}/convert` | Табдил ба Contract | `bookings.convert` | ✅ | — |

### 7.2 Approvals (discount ва ғ.)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/approvals` | Рӯйхати дархостҳои тасдиқ (filter: type, status) | `approvals.read` | — | page |
| POST | `/api/v1/approvals` | Дархости тасдиқ (мас. discount) | `approvals.request` | ✅ | — |
| GET | `/api/v1/approvals/{id}` | Тафсили дархост | `approvals.read` | — | — |
| POST | `/api/v1/approvals/{id}/approve` | Тасдиқ | `approvals.decide` | ✅ | — |
| POST | `/api/v1/approvals/{id}/reject` | Рад бо сабаб | `approvals.decide` | ✅ | — |

---

## 8. Contracts

> Contract = санади ҳуқуқӣ (≠ Booking, ≠ Sale). App: [contracts](../03-domains/contracts.md). `[MVP]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/contracts` | Рӯйхати шартномаҳо (filter: status, clientId, projectId) | `contracts.read` | — | page |
| POST | `/api/v1/contracts` | Сохтани шартнома (одатан аз booking) | `contracts.create` | ✅ | — |
| GET | `/api/v1/contracts/{id}` | Тафсил (+ payment schedule) | `contracts.read` | — | — |
| PATCH | `/api/v1/contracts/{id}` | Тағйир (draft) `rowVersion` | `contracts.update` | — | — |
| POST | `/api/v1/contracts/{id}/sign` | Имзо/фаъол кардан → Sale | `contracts.sign` | ✅ | — |
| POST | `/api/v1/contracts/{id}/cancel` | Бекор/бекоркунӣ (сторно) | `contracts.cancel` | ✅ | — |
| GET | `/api/v1/contracts/{id}/document` | Гирифтани PDF-и шартнома (signed URL) | `contracts.read` | — | — |

---

## 9. Finance

> Payment schedule + Payment (immutable ledger-like) + Receipt. Correction = reversal/сторно.
> App: [finance](../03-domains/finance.md), [payments](../03-domains/payments.md). Money = Decimal, TJS/USD. `[MVP]`

### 9.1 Payment schedules (график)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/contracts/{id}/payment-schedule` | Графики пардохти шартнома | `finance.schedule.read` | — | — |
| PUT | `/api/v1/contracts/{id}/payment-schedule` | Танзим/аз нав сохтани график | `finance.schedule.set` | ✅ | — |
| GET | `/api/v1/payment-schedules/{id}/installments` | Қисмҳо (installment) | `finance.schedule.read` | — | page |

### 9.2 Payments (пардохт — immutable)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/payments` | Рӯйхати пардохтҳо (filter: contractId, clientId, dateMin/Max) | `finance.payment.read` | — | page |
| POST | `/api/v1/payments` | Сабти пардохт (ledger entry) | `finance.payment.create` | ✅ | — |
| GET | `/api/v1/payments/{id}` | Тафсили пардохт | `finance.payment.read` | — | — |
| POST | `/api/v1/payments/{id}/reverse` | Сторно (reversal — на ҳазф/edit) | `finance.payment.reverse` | ✅ | — |

### 9.3 Receipts (квитансия)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/payments/{id}/receipt` | Квитансияи пардохт (signed URL/PDF) | `finance.receipt.read` | — | — |
| POST | `/api/v1/payments/{id}/receipt/resend` | Такрор фиристодан ба мизоҷ | `finance.receipt.send` | ✅ | — |
| GET | `/api/v1/contracts/{id}/balance` | Баланс/қарзи шартнома | `finance.balance.read` | — | — |

---

## 10. Public catalog ва Customer Portal

> `public-website` = anonymous; `customer-portal` = JWT (phone+OTP), scope = **own**.
> App: [properties](../03-domains/properties.md) (read-model), [clients](../03-domains/clients.md). `[MVP]`

### 10.1 Public catalog (anonymous, read-only)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/public/{companySlug}/projects` | Лоиҳаҳои нашршуда | — | — | page |
| GET | `/api/v1/public/{companySlug}/units` | Воҳидҳои published (filter: rooms, priceMin/Max, area) | — | — | page |
| GET | `/api/v1/public/{companySlug}/units/{id}` | Тафсили воҳиди оммавӣ | — | — | — |
| POST | `/api/v1/public/{companySlug}/leads` | Дархости оммавӣ → Lead (rate-limited) | — | ✅ | — |

### 10.2 Customer Portal (auth = customer, scope own)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/portal/me` | Профили харидор | `portal` (own) | — | — |
| GET | `/api/v1/portal/units` | Воҳидҳои ман (booking/contract) | `portal` (own) | — | page |
| GET | `/api/v1/portal/contracts` | Шартномаҳои ман | `portal` (own) | — | page |
| GET | `/api/v1/portal/contracts/{id}` | Тафсил + график | `portal` (own) | — | — |
| GET | `/api/v1/portal/payments` | Таърихи пардохтҳои ман | `portal` (own) | — | page |
| GET | `/api/v1/portal/payments/{id}/receipt` | Квитансия (signed URL) | `portal` (own) | — | — |
| GET | `/api/v1/portal/documents` | Ҳуҷҷатҳои ман | `portal` (own) | — | page |

---

## 11. Notifications

> App: [notifications](../03-domains/notifications.md). Матрица → [notification-matrix](../02-product/notification-matrix.md). Realtime → [websocket-events](./websocket-events.md). `[MVP]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/notifications` | Огоҳиҳои ман (filter: read/unread) | auth | — | cursor |
| GET | `/api/v1/notifications/unread-count` | Шумораи хонданашуда | auth | — | — |
| POST | `/api/v1/notifications/{id}/read` | Хонда ишора кардан | auth | ✅ | — |
| POST | `/api/v1/notifications/read-all` | Ҳамаро хонда кардан | auth | ✅ | — |
| GET | `/api/v1/notifications/preferences` | Танзимоти каналҳо (email/SMS/push/in-app) | auth | — | — |
| PUT | `/api/v1/notifications/preferences` | Тағйири танзимот | auth | — | — |

---

## 12. Documents / Files

> App: [documents](../03-domains/documents.md). S3/MinIO, private bucket, authorization **пеш аз** signing → [file-storage](../04-architecture/file-storage.md). `[MVP]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| POST | `/api/v1/files/upload-url` | Гирифтани signed upload URL (pre-sign) | `documents.upload` | ✅ | — |
| POST | `/api/v1/files/confirm` | Тасдиқи upload → сабти metadata | `documents.upload` | ✅ | — |
| GET | `/api/v1/documents` | Рӯйхати ҳуҷҷат (filter: entityType, entityId) | `documents.read` | — | page |
| GET | `/api/v1/documents/{id}` | Metadata-и ҳуҷҷат | `documents.read` | — | — |
| GET | `/api/v1/documents/{id}/download-url` | Signed download URL (authz аввал) | `documents.read` | — | — |
| DELETE | `/api/v1/documents/{id}` | Soft-delete ҳуҷҷат | `documents.delete` | — | — |

---

## 13. Imports / Exports

> App: [imports-exports](../03-domains/imports-exports.md). Async (Celery) → `202 Accepted` + `taskId`.
> Excel import-и Units → [excel-import](../03-domains/imports-exports.md). `[MVP]` (import Units; export)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| POST | `/api/v1/imports` | Оғози import (Excel: units/clients) → `202` | `imports.create` | ✅ | — |
| GET | `/api/v1/imports` | Рӯйхати import-ҳо | `imports.read` | — | page |
| GET | `/api/v1/imports/{id}` | Ҳолат/натиҷа/хатогиҳо | `imports.read` | — | — |
| GET | `/api/v1/imports/{id}/errors` | Сатрҳои хатодор (validation) | `imports.read` | — | page |
| GET | `/api/v1/imports/template` | Шаблони Excel барои import | `imports.read` | — | — |
| POST | `/api/v1/exports` | Оғози export (units/payments/clients) → `202` | `exports.create` | ✅ | — |
| GET | `/api/v1/exports/{id}` | Ҳолат + signed URL-и файл | `exports.read` | — | — |

---

## 14. Dashboard / Analytics / Reports

> App: [analytics](../03-domains/analytics.md). Reports → [reports-catalog](../02-product/reports-catalog.md). Ҳисоботи вазнин async. `[MVP]` (basic dashboard)

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/dashboard` | KPI-ҳои асосӣ (фурӯш, booking, қарз, воҳид) | `analytics.dashboard.read` | — | — |
| GET | `/api/v1/analytics/sales` | Динамикаи фурӯш (filter: projectId, period) | `analytics.sales.read` | — | — |
| GET | `/api/v1/analytics/funnel` | Воронкаи CRM (lead→sale) | `analytics.crm.read` | — | — |
| GET | `/api/v1/analytics/inventory` | Ҳолати захира (free/booked/sold) | `analytics.inventory.read` | — | — |
| GET | `/api/v1/reports` | Каталоги ҳисоботҳои дастрас | `reports.read` | — | page |
| POST | `/api/v1/reports/{key}/run` | Иҷрои ҳисобот (async → `202`) | `reports.run` | ✅ | — |
| GET | `/api/v1/reports/runs/{id}` | Натиҷа + signed URL | `reports.read` | — | — |

---

## 15. Audit

> Append-only audit_log ([DECISIONS](../DECISIONS.md), [08-security](../08-security/)). Танҳо read. `[MVP]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/audit-logs` | Феҳристи audit (filter: actor, action, entityType, entityId, dateMin/Max) | `audit.read` | — | cursor |
| GET | `/api/v1/audit-logs/{id}` | Сабти алоҳида (old/new/reason/ip) | `audit.read` | — | — |

---

## 16. Construction ва Tasks (Later)

> Фазаи **Operations**, на MVP. App: [construction](../03-domains/construction.md), [tasks-daily-reports](../03-domains/tasks-daily-reports.md). `[Later]` — ин ҷо танҳо баҳри пуррагии каталог.

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/construction/stages` | Марҳилаҳои сохтмон | `construction.read` | — | page |
| POST | `/api/v1/construction/stages` | Сохтани марҳила | `construction.stage.create` | — | — |
| PATCH | `/api/v1/construction/stages/{id}/progress` | Навсозии фоизи иҷро | `construction.stage.update` | — | — |
| GET | `/api/v1/tasks` | Рӯйхати вазифаҳо | `tasks.read` | — | page |
| POST | `/api/v1/tasks` | Сохтани вазифа | `tasks.create` | — | — |
| PATCH | `/api/v1/tasks/{id}` | Тағйир (status, assignee) | `tasks.update` | — | — |
| GET | `/api/v1/daily-reports` | Ҳисоботҳои рӯзона | `tasks.report.read` | — | page |
| POST | `/api/v1/daily-reports` | Сабти ҳисоботи рӯзона | `tasks.report.create` | ✅ | — |

---

## 17. Warehouses, Procurement, Suppliers, Contractors (Later)

> Фазаи **Operations**. App: [warehouses-inventory](../03-domains/warehouses-inventory.md), [procurement](../03-domains/procurement.md), [suppliers](../03-domains/suppliers.md), [contractors](../03-domains/contractors.md). Stock = immutable ledger-like. `[Later]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/warehouses` | Анборҳо | `inventory.warehouse.read` | — | page |
| POST | `/api/v1/warehouses` | Сохтани анбор | `inventory.warehouse.create` | — | — |
| GET | `/api/v1/inventory/stock` | Мавҷудии мол (filter: warehouseId, materialId) | `inventory.stock.read` | — | page |
| POST | `/api/v1/inventory/movements` | Ҳаракати мол (in/out/transfer) ledger | `inventory.movement.create` | ✅ | — |
| GET | `/api/v1/procurement/purchase-orders` | Фармоишҳои харид (PO) | `procurement.po.read` | — | page |
| POST | `/api/v1/procurement/purchase-orders` | Сохтани PO | `procurement.po.create` | ✅ | — |
| POST | `/api/v1/procurement/purchase-orders/{id}/approve` | Тасдиқи PO | `procurement.po.approve` | ✅ | — |
| GET | `/api/v1/suppliers` | Таъминкунандагон | `suppliers.read` | — | page |
| POST | `/api/v1/suppliers` | Сохтани таъминкунанда | `suppliers.create` | — | — |
| GET | `/api/v1/contractors` | Пудратчиён | `contractors.read` | — | page |
| POST | `/api/v1/contractors` | Сохтани пудратчӣ | `contractors.create` | — | — |

---

## 18. Support (Later)

> App: [support](../03-domains/support.md). `[Later]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/support/tickets` | Тикетҳо | `support.ticket.read` | — | page |
| POST | `/api/v1/support/tickets` | Сохтани тикет | `support.ticket.create` | ✅ | — |
| GET | `/api/v1/support/tickets/{id}` | Тафсил + мукотиба | `support.ticket.read` | — | — |
| POST | `/api/v1/support/tickets/{id}/messages` | Илова кардани паём | `support.ticket.reply` | — | cursor |
| POST | `/api/v1/support/tickets/{id}/close` | Пӯшидани тикет | `support.ticket.close` | ✅ | — |

---

## 19. Schema / Meta

> Utility endpoints (drf-spectacular ва health). `[MVP]`

| Method | Path | Purpose | Permission | Idem? | Pag? |
|---|---|---|---|---|---|
| GET | `/api/v1/schema/` | OpenAPI 3 schema (drf-spectacular) | — | — | — |
| GET | `/api/v1/schema/swagger-ui/` | Swagger UI | — | — | — |
| GET | `/api/v1/schema/redoc/` | Redoc | — | — | — |
| GET | `/api/v1/health` | Health check (liveness) | — | — | — |
| GET | `/api/v1/ready` | Readiness (DB/Redis) | — | — | — |
| GET | `/api/v1/meta/enums` | Enum-ҳои реф (status, type) барои UI | auth | — | — |

---

## Open questions

- Оё public catalog бо `{companySlug}` дар path беҳтар аст ё бо custom domain/subdomain (multi-tenant routing)? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- Nested path (`/projects/{id}/buildings`) vs flat+filter барои иерархияи чуқур — қоидаи ниҳоӣ (ниг. [api-principles §5](./api-principles.md#5-resource-naming-номгузории-ресурсҳо)).
- `bulk-*` endpoint-ҳо синхронӣ бошанд ё ҳамеша async (`202`) вобаста ба ҳаҷм?
- Каналҳои notification-preferences (кадомҳо дар MVP: email/SMS/in-app; push = Later?).

## Ҳамбастагӣ (Related)

- [api-principles](./api-principles.md) · [errors](./errors.md) · [websocket-events](./websocket-events.md)
- [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [business-rules](../02-product/business-rules.md)
- [entity-catalog](../05-data/entity-catalog.md) · [status-transitions](../05-data/status-transitions.md) · [invariants](../05-data/invariants.md)
- [03-domains](../03-domains/) · [event-architecture](../04-architecture/event-architecture.md) · [file-storage](../04-architecture/file-storage.md)
- [GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
