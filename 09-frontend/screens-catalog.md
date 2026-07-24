# BuildHub — Screens Catalog (феҳристи экранҳо)

> Феҳристи экранҳо аз рӯи **app + рол**, бо **мақсад** ва **permission**-и лозим. Permission code-ҳо → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) (SOURCE OF TRUTH); gating → [permissions-ui.md](./permissions-ui.md); ролҳо → [../02-product/user-roles.md](../02-product/user-roles.md).
> Ин феҳрист **MVP scope**-ро дар бар мегирад (ниг. root [README.md](../README.md)). Экрани нав → ин ҷо илова, permission аз matrix.

---

## 1. Purpose

Як харитаи ягонаи ҳама экранҳо: кадом app, кадом рол, кадом permission, чӣ мақсад. Барои developer (route + guard), designer (feҳрист), QA (coverage), PM (scope).

---

## 2. Scope

**Дар доира:** экранҳои MVP дар 4 app (web-dashboard, customer-portal, public-website, super-admin) + permission + мақсад.
**Берун:** дизайни визуалӣ (Figma), логикаи дохилии ҳар экран (→ 07-workflows), API (→ [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)).

---

## 3. Apps

| App | Аудитория | Auth |
|---|---|---|
| `web-dashboard` | staff (Owner…Contractor) | JWT staff (email/username+password, optional TOTP) |
| `customer-portal` | Customer (харидор) | phone+OTP |
| `public-website` | меҳмон (public) | бе auth (каталог) |
| `super-admin` | Super Admin/Support/Billing | JWT platform |

Auth → [../06-api/authentication.md](../06-api/authentication.md).

---

## 4. Легенда

- **Perm** = permission-и асосии лозим (аз [permissions-matrix.md](../02-product/permissions-matrix.md)). `—` = танҳо authenticated/public.
- Gating hide/disable → [permissions-ui.md §7](./permissions-ui.md). Route guard пеш аз render.
- Scope (`C/B/P/O`) дар matrix; ин ҷо танҳо code.

---

## 5. web-dashboard — экранҳо

### 5.1 Auth & shell
| Экран | Мақсад | Perm |
|---|---|---|
| Login | воридшавӣ staff | — |
| TOTP challenge | 2FA optional | — |
| Forgot/reset password | барқарорсозӣ | — |
| App shell (nav/sidebar) | навигатсия adaptive (→ [responsive-strategy.md](./responsive-strategy.md)) | — |
| Company switcher | агар корбар дар >1 Company/Membership | — |

### 5.2 Dashboard & reports
| Экран | Мақсад | Perm |
|---|---|---|
| Dashboard (basic) | KPI фурӯш/пардохт/пешрафт | `report.dashboard.view` |
| Reports list | феҳристи ҳисоботҳо → [../02-product/reports-catalog.md](../02-product/reports-catalog.md) | `report.view` |
| Sales report | фурӯш аз рӯи давра/агент/лоиҳа | `report.sales.view` |
| Finance report | пардохт/қарз/receipt | `report.finance.view` |

### 5.3 Company & admin
| Экран | Мақсад | Perm |
|---|---|---|
| Company settings | профил, branding, currency (TJS/USD) | `company.update` |
| Branches | идораи филиал | `company.branch.manage` |
| Members list | корбарон+Membership | `member.view` |
| Member invite/edit | даъват, рол, scope | `member.manage` |
| Roles & permissions | роли custom (→ [permissions-matrix.md](../02-product/permissions-matrix.md)) | `member.role.manage` |
| Audit log viewer | append-only audit (→ root DECISIONS) | `audit.view` |
| Billing/subscription | обуна (Owner) | `company.manage_billing` |

### 5.4 Projects & inventory (Project→Building→Block→Entrance→Floor→Unit)
| Экран | Мақсад | Perm |
|---|---|---|
| Projects list | феҳристи лоиҳа | `project.view` |
| Project detail | сохтор+пешрафт | `project.view` |
| Project create/edit | сохтани лоиҳа | `project.manage` |
| Building/Block/Entrance/Floor tree | таҳрири иерархия | `project.structure.manage` |
| Units list | феҳристи Unit (объекти фурӯш) | `unit.view` |
| Unit detail | атрибут, нарх, статус, ҳуҷҷат | `unit.view` |
| Unit create/edit | сохтани/таҳрири Unit | `unit.manage` |
| **Chessboard** | grid building×floor×unit статус (→ [chessboard-ui.md](./chessboard-ui.md)) | `unit.view` |
| Pricing / price list | нарх, price rule | `unit.price.manage` |
| Excel import | воридоти оммавии Unit/нарх | `unit.import` |

### 5.5 CRM (Lead≠Client≠Customer)
| Экран | Мақсад | Perm |
|---|---|---|
| **CRM board (pipeline)** | воронкаи Lead бо stage (kanban) | `lead.view` |
| Leads list | феҳристи Lead (контакти воронка) | `lead.view` |
| **Lead detail** | профил, фаъолият, конверсия→Client | `lead.view` |
| Lead create/edit | сабти Lead | `lead.create` / `lead.update` |
| Lead assign | таъини агент | `lead.assign` |
| Clients list | Client (субъекти сабтшуда) | `client.view` |
| Client detail | профил+таърих+booking/contract | `client.view` |
| Client create/edit | сабти Client | `client.create` / `client.update` |
| Activities/timeline | занг/вохӯрӣ/вазифа | `activity.view` / `activity.create` |

### 5.6 Sales (Booking≠Contract≠Sale)
| Экран | Мақсад | Perm |
|---|---|---|
| **Booking create** | банди муваққатии Unit (optimistic+409, → [chessboard-ui.md](./chessboard-ui.md)) | `booking.create` |
| Bookings list | феҳристи бandҳо | `booking.view` |
| Booking detail | ҳолат, мӯҳлат, конверсия | `booking.view` |
| **Discount request** | дархости тахфиф | `discount.request` |
| **Discount approval** | тасдиқ/рад (SoD, ниг. [user-roles.md](../02-product/user-roles.md)) | `discount.approve` |
| **Contract create** | шартномаи ҳуқуқӣ аз booking | `contract.create` |
| Contracts list | феҳристи шартнома | `contract.view` |
| Contract detail | шартҳо, ҳуҷҷат, статус | `contract.view` |

### 5.7 Finance (money=Decimal, ledger-like immutable)
| Экран | Мақсад | Perm |
|---|---|---|
| **Payment schedule** | ҷадвали пардохт per contract | `payment.schedule.view` |
| Schedule edit | таҳрири ҷадвал | `payment.schedule.manage` |
| **Payments list** | феҳристи пардохт (immutable) | `payment.view` |
| Payment register | сабти пардохт (Idempotency-Key, → [../06-api/idempotency.md](../06-api/idempotency.md)) | `payment.create` |
| **Payment reverse (сторно)** | реверс, на edit | `payment.reverse` |
| Receipts | receipt/квитанция | `payment.receipt.view` |
| Debtors/aging | қарздорон | `report.finance.view` |

### 5.8 Construction / Project execution
| Экран | Мақсад | Perm |
|---|---|---|
| **Construction progress** | пешрафт per Building/Unit (foreman, → [responsive-strategy.md §9](./responsive-strategy.md)) | `project.progress.view` |
| Progress update | навсозии пешрафт+акс | `project.progress.update` |
| Tasks/issues | вазифа/масъала (basic) | `project.task.view` |

### 5.9 Warehouse / Procurement (core MVP, қисми future)
| Экран | Мақсад | Perm |
|---|---|---|
| **Warehouse stock** | мавҷудӣ (immutable ledger, optimistic lock) | `warehouse.view` |
| Stock movement | воридот/содирот | `warehouse.move` |
| Suppliers | таъминкунандагон | `procurement.supplier.view` |
| Purchase order (PO) | фармоиши харид | `procurement.po.manage` |

> **Note:** Warehouse/Procurement сатҳи амиқ = баъзан future; MVP = core. Ниг. [user-roles.md](../02-product/user-roles.md), root [README.md](../README.md).

### 5.10 Notifications
| Экран | Мақсад | Perm |
|---|---|---|
| Notifications center | огоҳиҳо (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)) | — (own) |
| Notification settings | танзими канал | — (own) |

---

## 6. customer-portal — экранҳо

| Экран | Мақсад | Perm |
|---|---|---|
| Login (phone+OTP) | воридшавӣ Customer | — |
| Portal home | обзор объектҳо/пардохт | `portal.view` |
| My units/contracts | Unit/шартномаи харидор | `portal.contract.view` |
| Payment schedule (portal) | ҷадвали пардохти ман | `portal.payment.view` |
| Payment history/receipts | таърих+квитанция | `portal.payment.view` |
| Documents | ҳуҷҷатҳо (signed URL, → [../04-architecture/file-storage.md](../04-architecture/file-storage.md)) | `portal.document.view` |
| Profile | профил | `portal.profile.manage` |
| Support/message | муроҷиат (basic) | `portal.view` |

> Customer permission set ҷудо; ҳеҷ staff permission (→ [permissions-ui.md §12](./permissions-ui.md)).

---

## 7. public-website — экранҳо

| Экран | Мақсад | Perm |
|---|---|---|
| Home/landing | маркетинг (LCP-opt) | public |
| **Public catalog** | Unit-ҳои available аз рӯи лоиҳа | public |
| Project/Unit public detail | тафсил+акс+нарх (агар оммавӣ) | public |
| Lead capture form | тамос → Lead (воронка) | public → `lead.create` (сервер) |
| Contact/about | иттилоот | public |

> Public catalog танҳо Unit-и статуси намоён; нарх/дастрасӣ аз backend филтр. Cross-tenant қатъӣ манъ (→ [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 8. super-admin — экранҳо

| Экран | Мақсад | Perm |
|---|---|---|
| Login (platform) | Super Admin/Support | — |
| Tenants list | феҳристи Company | `platform.tenant.view` |
| Tenant detail | ҳолат, plan, suspend | `platform.tenant.manage` |
| Billing/subscriptions | обуна | `platform.billing.manage` |
| Feature flags | rollout | `platform.feature.manage` |
| Support/impersonation | дастгирӣ (audit-heavy) | `platform.support` |
| Platform audit | audit-и глобалӣ | `platform.audit.view` |

> Platform matrix ҷудо (→ [permissions-matrix.md §17](../02-product/permissions-matrix.md)). Impersonation ҳатман audit (→ root DECISIONS).

---

## 9. Permission mapping qoida

- Ҳар route дар guard-config permission (ё `public`) дорад — route-и бе таъин CI fail (→ [permissions-ui.md §17](./permissions-ui.md)).
- Экран permission-и **асосӣ**-ро талаб мекунад; амали дохилӣ (тугма) permission-и худ (масалан `booking.create` дар chessboard).
- Scope дар matrix; front-end coarse gate + backend row-level (→ [permissions-ui.md](./permissions-ui.md)).

---

## 10. Edge cases

| Ҳолат | Рафтор |
|---|---|
| Корбар route-и бе permission кушод | route guard → 403 page/redirect |
| Экран ҳаст, амал нест | тугмаҳо hide/disable (§7 permissions-ui) |
| Company switch | permission refetch, route revalidate |
| Deep-link ба объекти дигар tenant | backend 404/403 (tenant isolation) |

---

## 11. Testing

- Ҳар route: guard-тест бо permission дуруст/нодуруст.
- Per-role snapshot: менюи дуруст барои ҳар роли MVP (санҷиш бо matrix).
- Public catalog бе auth дастрас; portal/staff талаб мекунад.

---

## 12. Open questions

- Оё «Tasks/issues» ва «Warehouse deep» дар MVP-и аввал ё фаза-2? → root [README.md](../README.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Экрани "Support/message" дар portal — MVP ё future?

---

## 13. Acceptance

- [ ] Ҳар экран permission-и худро аз [permissions-matrix.md](../02-product/permissions-matrix.md) дорад (ё public/own).
- [ ] Ҳар route дар guard-config таъиншуда.
- [ ] 4 app пӯшонида; Customer/staff/platform permission ҷудо.
- [ ] Per-role menu snapshot бо matrix мувофиқ.

---
_Марбут: [permissions-matrix.md](../02-product/permissions-matrix.md) · [permissions-ui.md](./permissions-ui.md) · [chessboard-ui.md](./chessboard-ui.md) · [responsive-strategy.md](./responsive-strategy.md) · [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · [../02-product/user-journeys.md](../02-product/user-journeys.md)_
