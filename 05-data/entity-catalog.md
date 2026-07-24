# Entity Catalog — Феҳристи entity-ҳо

> **Ин файл = SOURCE-OF-TRUTH барои феҳристи entity-ҳо** (ном, aggregate, майдонҳои калидӣ, FK, tenant-scoped?, status enum). Домейнҳои дигар ба **ин файл** link мекунанд, такрор намекунанд.
> Конвенсияҳои умумӣ (PK/UUID, `company_id`, soft delete, timestamps, money) → [`data-model-overview.md`](./data-model-overview.md). Гузаришҳои status → [`status-transitions.md`](./status-transitions.md). Invariant → [`invariants.md`](./invariants.md). Диаграмма → [`er-diagram.mmd`](./er-diagram.mmd).
> Истилоҳот → [`../GLOSSARY.md`](../GLOSSARY.md). Матни асосӣ тоҷикӣ; истилоҳ англисӣ.

---

## 1. Purpose & Scope

Феҳристи ягона ва пурраи entity-ҳои BuildHub аз рӯи домейн (Django app). Ҳар сатр: **ном**, **aggregate root**, **майдонҳои калидӣ**, **FK**, **tenant-scoped?**, **status enum**. Тафсили пурраи ҳар домейн → файли домейн дар [`../03-domains/`](../03-domains/).

**Легенда:**
- **Aggregate:** entity-и root, ки транзаксия/invariant-ро идора мекунад (§3 дар [`data-model-overview.md`](./data-model-overview.md)).
- **Tenant?:** `✅` = `company_id NOT NULL`; `Reg` = tenant-registry; `Global` = reference муштарак (бе tenant); `Plat` = platform/cross-tenant (`company_id` nullable).
- Ҳар tenant entity **инчунин** дорад: `id UUID PK`, `company_id FK`, `created_at`, `updated_at` (ledger — танҳо `created_at`), soft-delete `deleted_at` агар қайд шуда. Инҳо дар ҷадвалҳо **такрор намешаванд**.
- **MVP** = дар доираи Марҳилаи 1; **Post-MVP** = ҷудошуда (ниг. §16).

---

## 2. Companies & Tenancy (домейн: `companies`) — MVP
Файл: [`../03-domains/companies.md`](../03-domains/companies.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Company** | Company | `name`, `legal_name`, `tin` (ИНН/ЕИН), `currency_default`(TJS), `locale`, `is_active` | — | Reg (решаи tenant) | `active` \| `suspended` \| `closed` |
| **CompanySettings** | Company | `key`, `value` (JSON), `timezone`, `booking_ttl_hours` | `company_id` | ✅ | — |
| **Branch** (филиал) | Company | `name`, `code`, `address`, `is_active` | `company_id` | ✅ | `active` \| `inactive` |

## 3. Accounts, Auth & RBAC (домейн: `accounts`) — MVP
Файл: [`../03-domains/accounts-memberships.md`](../03-domains/accounts-memberships.md) · Auth → [`../06-api/authentication.md`](../06-api/authentication.md) · Роль/permission → [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **User** | User | `email`(unique), `username`, `phone`, `password_hash`, `totp_enabled`, `is_active`, `last_login_at` | — | НЕ (identity глобалӣ) | `active` \| `disabled` |
| **Membership** | Membership | `role`, `scope`, `is_active`, `invited_at`, `accepted_at` | `company_id`, `user_id`, `branch_id?` | ✅ | `invited` \| `active` \| `revoked` |
| **Role** | Role | `name`, `code`(`domain.role`), `is_system`, `description` | `company_id?` (system=global) | ✅/Global | — |
| **Permission** | (reference) | `code`(`domain.action`), `description` | — | Global | — |
| **RolePermission** | Role | (join) `role_id`, `permission_id` | `role_id`, `permission_id` | Global/✅ | — |
| **RefreshToken** / Session | User | `token_hash`, `device`, `ip`, `expires_at`, `rotated_from`, `revoked_at` | `user_id`, `company_id?` | Plat | `active` \| `rotated` \| `revoked` |
| **OtpChallenge** (customer) | User | `phone`, `code_hash`, `attempts`, `expires_at`, `verified_at` | — | Plat | `pending` \| `verified` \| `expired` |

> **Изоҳ:** Permission = `"domain.action"`; RBAC + scope(`company`/`branch`/`project`/`own`). Манбаъ → [`../06-api/authorization.md`](../06-api/authorization.md), [ADR-007](../06-api/authorization.md).

## 4. Properties / Inventory hierarchy (домейн: `properties`) — MVP
Файл: [`../03-domains/properties.md`](../03-domains/properties.md) · Иерархия: **Project → Building → Block → Entrance → Floor → Unit**

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Project** | Project | `name`, `code`, `address`, `start_date`, `handover_date` | `company_id`, `branch_id?` | ✅ (soft-del) | `planning` \| `active` \| `on_hold` \| `completed` \| `archived` |
| **Building** (бино) | Project | `name`, `code`, `floors_count` | `company_id`, `project_id` | ✅ | `active` \| `archived` |
| **Block** (блок) | Project | `name`, `code` | `company_id`, `building_id` | ✅ | — |
| **Entrance** (подъезд) | Project | `number`, `label` | `company_id`, `block_id` | ✅ | — |
| **Floor** (этаж) | Project | `number`, `label` | `company_id`, `entrance_id` | ✅ | — |
| **Unit** (объекти фурӯшшаванда) | Unit | `unit_code`(unique/tenant), `type`(flat/office/parking/…), `area_total`, `area_living`, `rooms`, `floor_no`, `status`, `row_version` | `company_id`, `floor_id` | ✅ (soft-del) | **`available` \| `reserved`* \| `contracted` \| `sold` \| `blocked`** |
| **UnitAttribute** | Unit | `key`, `value` (планировка, вид, ремонт) | `company_id`, `unit_id` | ✅ | — |

> **`*` Изоҳи истилоҳ:** манбаи данавӣ = **`reserved`** (Unit booking-и фаъол дорад); GLOSSARY-и кӯтоҳ баъзан «booked» мегӯяд — ҳамон маъно. Гузаришҳо → [`status-transitions.md`](./status-transitions.md), BR-011 дар [`../02-product/business-rules.md`](../02-product/business-rules.md).
> **Business unique:** `UNIQUE(company_id, unit_code) WHERE deleted_at IS NULL`.

## 5. Pricing & Chessboard (домейн: `properties`/`pricing`) — MVP
Файл: [`../03-domains/properties.md`](../03-domains/properties.md) · Chessboard (шахматка) = view рӯи Unit.status

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **UnitPrice** / PriceList item | Unit | `base_price`, `price_per_m2`, `currency`, `valid_from`, `valid_to`, `is_current` | `company_id`, `unit_id` | ✅ | — |
| **PriceListVersion** | Project | `name`, `effective_from`, `published_at` | `company_id`, `project_id` | ✅ | `draft` \| `published` \| `archived` |

> **Chessboard** = проекция (шахматка): матритсаи Unit аз рӯи Floor×Entrance бо ранги `status`. НЕ jadval-и алоҳида — read model рӯи `Unit`.

## 6. CRM — Leads & Activities (домейн: `crm`) — MVP
Файл: [`../03-domains/crm.md`](../03-domains/crm.md) · **Lead ≠ Client ≠ Customer**

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Lead** (контакти воронка) | Lead | `full_name`, `phone`, `source`, `interest`, `assigned_to`, `score` | `company_id`, `assigned_user_id?`, `branch_id?` | ✅ (soft-del) | `new` \| `contacted` \| `qualified` \| `converted` \| `lost` |
| **Activity** (амал: занг/вохӯрӣ) | Lead | `type`(call/meeting/note/task), `subject`, `body`, `due_at`, `done_at`, `result` | `company_id`, `lead_id?`, `client_id?`, `user_id` | ✅ | `planned` \| `done` \| `cancelled` |
| **Pipeline/Stage** | (config) | `name`, `order`, `probability` | `company_id` | ✅ | — |

## 7. Clients (домейн: `clients`) — MVP
Файл: [`../03-domains/clients.md`](../03-domains/clients.md) · **Client = субъекти сабтшуда** (ҳуқуқӣ/воқеӣ)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Client** | Client | `type`(individual/legal), `full_name`/`org_name`, `doc_type`, `doc_number`, `tin`, `phone`, `email` | `company_id`, `lead_id?`(source) | ✅ (soft-del) | `active` \| `blocked` \| `archived` |
| **ClientContact** | Client | `name`, `phone`, `role`, `is_primary` | `company_id`, `client_id` | ✅ | — |

> **Customer (portal)** = Client-и дорои дастрасии Customer Portal (login phone+OTP). Ниг. §14.

## 8. Bookings (домейн: `bookings`) — MVP
Файл: [`../03-domains/bookings.md`](../03-domains/bookings.md) · **Booking ≠ Contract ≠ Sale** (муваққатӣ)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Booking** (бронь муваққатӣ) | Booking | `price_snapshot`, `currency`, `expires_at`, `created_by`, `row_version` | `company_id`, `unit_id`, `client_id`, `branch_id?` | ✅ (soft-del) | `draft` \| `active` \| `expired` \| `cancelled` \| `converted` |

> **Invariant:** як `Unit` дар як лаҳза ≤1 booking-и `active` — `UNIQUE(unit_id) WHERE status='active'` + `SELECT FOR UPDATE` (BR-030/034). Booking танҳо агар `unit.status=available`. Ниг. [`invariants.md`](./invariants.md).

## 9. Discount approval (домейн: `approvals`) — MVP
Файл: [`../03-domains/approvals.md`](../03-domains/approvals.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **ApprovalRequest** | ApprovalRequest | `type`(discount/…), `entity_type`, `entity_id`, `requested_amount`, `reason`, `decided_by`, `decided_at` | `company_id`, `requested_by`, `booking_id?`/`contract_id?` | ✅ | `pending` \| `approved` \| `rejected` \| `cancelled` |
| **ApprovalStep** | ApprovalRequest | `level`, `approver_role`, `decision`, `comment` | `company_id`, `request_id`, `approver_id?` | ✅ | `pending` \| `approved` \| `rejected` |

## 10. Contracts (домейн: `contracts`) — MVP
Файл: [`../03-domains/contracts.md`](../03-domains/contracts.md) · **Contract = субъекти ҳуқуқӣ**

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Contract** | Contract | `number`(unique/tenant), `contract_type`, `total_amount`, `currency`, `discount_amount`, `signed_at`, `row_version` | `company_id`, `unit_id`, `client_id`, `booking_id?` | ✅ (soft-del) | `draft` \| `pending_signature` \| `signed` \| `active` \| `terminated` \| `cancelled` \| `completed` |
| **ContractParty** | Contract | `role`(buyer/seller/guarantor), `name`, `doc_number`, `share` | `company_id`, `contract_id`, `client_id?` | ✅ | — |
| **Amendment** (санади иловагӣ) | Contract | `number`, `body`, `effective_date`, `signed_at` | `company_id`, `contract_id` | ✅ | `draft` \| `signed` \| `cancelled` |
| **ContractTemplate** | ContractTemplate | `name`, `body`, `variables` | `company_id` | ✅ | — |
| **ContractTemplateVersion** | ContractTemplate | `version`, `body`, `published_at` | `company_id`, `template_id` | ✅ | `draft` \| `in_review` \| `published` \| `deprecated` |
| **Sale** (амали фурӯш) | Contract | `sold_at`, `final_amount` | `company_id`, `contract_id`, `unit_id` | ✅ | — |

> **Invariant:** баъди `signed` майдонҳои моҳиятӣ immutable → тағйир танҳо тавассути Amendment/termination бо approval+audit (BR-090). `Sale` танҳо аз contract `signed`/`active` → `unit.status=sold`. Як contract-и фаъол ба Unit: `UNIQUE(unit_id) WHERE status IN ('signed','active')`. Ниг. [`status-transitions.md`](./status-transitions.md).

## 11. Payments — Plans, Schedule, Payments, Receipts (домейн: `payments`) — MVP
Файл: [`../03-domains/payments.md`](../03-domains/payments.md) · [`../03-domains/finance.md`](../03-domains/finance.md) · **immutable ledger**

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **PaymentPlan** (график) | PaymentPlan | `total_amount`, `currency`, `installments_count`, `down_payment`, `row_version` | `company_id`, `contract_id` | ✅ | `draft` \| `active` \| `closed` \| `cancelled` |
| **PaymentScheduleItem** (взнос) | PaymentPlan | `seq_no`, `due_date`, `amount_due`, `amount_paid`, `currency` | `company_id`, `plan_id` | ✅ | `pending` \| `partial` \| `paid` \| `overdue` \| `cancelled` |
| **Payment** (пардохт — ledger) | Payment | `amount`, `currency`, `method`, `value_date`, `direction`(in/reversal), `reversal_of?`, `reference` | `company_id`, `schedule_item_id?`, `client_id`, `contract_id?` | ✅ (**immutable**, бе delete) | `draft` \| `confirmed` \| `reversed` |
| **Receipt** (квитансия) | Receipt | `number`(unique/tenant), `issued_at`, `amount`, `currency` | `company_id`, `payment_id` | ✅ (immutable) | `issued` \| `void` |

> **Invariant (money):** `Decimal`, currency-aware (TJS default/USD); Payment & Receipt **immutable ledger** — ислоҳ = **reversal (сторно)** сатри нав, НЕ edit/delete; ҳеҷ float. Ниг. [`invariants.md`](./invariants.md), [`data-model-overview.md`](./data-model-overview.md) §9.

## 12. Public catalog (домейн: `properties`/public) — MVP
Файл: [`../03-domains/properties.md`](../03-domains/properties.md) · [`../02-product/product-map.md`](../02-product/product-map.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **PublicListing** | (projection) | `is_published`, `public_slug`, `display_price`, `photos_ref` | `company_id`, `unit_id`/`project_id` | ✅ | `draft` \| `published` \| `hidden` |

> Read model рӯи Unit-ҳои `available` бо нархи ошкор; presentation дар `public-website`. Authorization пеш аз ошкор.

## 13. Notifications (домейн: `notifications`) — MVP
Файл: [`../03-domains/notifications.md`](../03-domains/notifications.md) · Матритса → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **Notification** | Notification | `type`, `channel`(inapp/email/sms/push), `title`, `body`, `read_at`, `sent_at` | `company_id`, `recipient_user_id?`/`client_id?` | ✅ | `pending` \| `sent` \| `delivered` \| `read` \| `failed` |
| **NotificationTemplate** | NotificationTemplate | `code`, `channel`, `subject`, `body`, `locale` | `company_id?` | ✅/Global | `active` \| `inactive` |
| **NotificationPreference** | User | `channel`, `type`, `enabled` | `company_id`, `user_id`/`client_id` | ✅ | — |

## 14. Customer Portal (домейн: `clients`/portal) — MVP (basic)
Файл: [`../03-domains/clients.md`](../03-domains/clients.md), [`../03-domains/support.md`](../03-domains/support.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **CustomerAccess** | Client | `phone`, `is_enabled`, `last_login_at` | `company_id`, `client_id` | ✅ | `enabled` \| `disabled` |

> Customer = Client бо дастрасии portal (login **phone + OTP**, ниг. §3 OtpChallenge). Дар portal мебинад: contract-ҳои худ, график/пардохтҳо, квитансия, огоҳиҳо.

## 15. Audit & Documents/Files (муштарак) — MVP
Файлҳо: [`../08-security/audit-policy.md`](../08-security/audit-policy.md), [`../03-domains/documents.md`](../03-domains/documents.md), [`../08-security/file-security.md`](../08-security/file-security.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **AuditLogEntry** | AuditLog | `actor_id`, `role`, `action`, `entity_type`, `entity_id`, `old`(JSON), `new`(JSON), `reason`, `request_id`, `ip`, `user_agent`, `source`, `ts` | `company_id?`, `actor_id`, `branch_id?` | Plat (**append-only**) | — |
| **FileMetadata** | FileMetadata | `bucket_key`, `filename`, `mime`, `size`, `checksum`, `entity_type`, `entity_id` | `company_id`, `uploaded_by` | ✅ (soft-del) | `uploaded` \| `scanning` \| `ready` \| `quarantined` |
| **Document** | Document | `type`, `title`, `file_id`, `entity_type`, `entity_id` | `company_id`, `file_id` | ✅ | `draft` \| `active` \| `archived` |

> Файл: S3/MinIO binary, метадода дар PG, **private bucket + signed URL**, **authorization пеш аз signing**. Key: `{company_id}/{domain}/{entity}/{uuid}.{ext}`. Ниг. [ADR-008](../14-decisions/ADR-006-object-storage.md).

## 16. Import / Export (домейн: `imports-exports`) — MVP (Excel import)
Файл: [`../03-domains/imports-exports.md`](../03-domains/imports-exports.md)

| Entity | Aggregate | Майдонҳои калидӣ | FK | Tenant? | Status enum |
|---|---|---|---|---|---|
| **ImportJob** | ImportJob | `type`(units/clients/…), `source_file_id`, `rows_total`, `rows_ok`, `rows_error`, `mapping`(JSON) | `company_id`, `file_id`, `created_by` | ✅ | `pending` \| `validating` \| `running` \| `completed` \| `failed` \| `partially_completed` |
| **ImportRowError** | ImportJob | `row_no`, `column`, `error_code`, `message`, `raw`(JSON) | `company_id`, `job_id` | ✅ | — |

## 17. Dashboard & Reports (муштарак) — MVP (basic)
Файл: [`../03-domains/analytics.md`](../03-domains/analytics.md) · Каталог → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)

> Dashboard/Report = **read models / aggregation** рӯи entity-ҳои боло (Sales, Payments due/overdue, Unit status pie, Lead funnel). Одатан **jadval-и нав нест** (эҳтимол materialized view). Манбаи метрика → [`../00-vision/success-metrics.md`](../00-vision/success-metrics.md).

---

## 18. Post-MVP entities (ҷудошуда — НЕ MVP)

Домейнҳои зерин **ба Марҳилаи 1 дохил намешаванд**; entity-ҳои пурра дар файли домейни онҳо, дар ин каталог **эъломшуда вале Post-MVP**:

| Домейн (файл) | Марҳила | Мисоли entity |
|---|---|---|
| [`../03-domains/construction.md`](../03-domains/construction.md) | Operations | ConstructionStage, WorkProgress, Milestone |
| [`../03-domains/contractors.md`](../03-domains/contractors.md) | Operations | Contractor, ContractorContract |
| [`../03-domains/suppliers.md`](../03-domains/suppliers.md) · [`../03-domains/procurement.md`](../03-domains/procurement.md) | Operations | Supplier, PurchaseOrder, RFQ |
| [`../03-domains/warehouses-inventory.md`](../03-domains/warehouses-inventory.md) | Operations | Warehouse, StockItem, StockMovement (ledger) |
| [`../03-domains/employees.md`](../03-domains/employees.md) | Operations | Employee, Position, Attendance |
| [`../03-domains/tasks-daily-reports.md`](../03-domains/tasks-daily-reports.md) | Operations | Task, DailyReport |
| [`../03-domains/support.md`](../03-domains/support.md) | Operations | Ticket, TicketMessage |
| [`../03-domains/subscriptions.md`](../03-domains/subscriptions.md) | Platform/Billing | Subscription, Plan, Invoice (платформа) |
| [`../03-domains/analytics.md`](../03-domains/analytics.md) (AI) | Intelligence | — |

---

## 19. Cross-cutting қоидаҳо (хулоса)

- Ҳар tenant entity: `id UUID`, `company_id NOT NULL`, `created_at`, `updated_at` (ledger — танҳо `created_at`). → [`data-model-overview.md`](./data-model-overview.md).
- Immutable ledger (Payment, Receipt, AuditLog, StockMovement): **бе update/delete** — ислоҳ бо reversal.
- Business unique = composite бо `company_id` + partial `WHERE deleted_at IS NULL`.
- `row_version` дар: Unit, Booking, Contract, PaymentPlan.
- Status enum-ҳо — манбаи расмии гузариш → [`status-transitions.md`](./status-transitions.md).

## 20. Open Questions & Assumptions

- **Assumption:** ном/enum-и field-ҳо аз файлҳои домейн ҷамъ шуда; баъзе (масалан `PublicListing`, `CustomerAccess`) projection/model-и содда — сохти ниҳоӣ ҳангоми migration тасдиқ мешавад. → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md).
- **OQ-EC-1:** `Unit.status` — истилоҳи расмӣ `reserved` vs `booked` дар GLOSSARY якхела карда шавад (§4 изоҳ). → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).
- **OQ-EC-2:** `Role`/`NotificationTemplate` — system(global) vs tenant-owned марз (кадомаш `company_id` nullable).
- **OQ-EC-3:** Chessboard/PublicListing/Dashboard — materialized view vs on-the-fly aggregation (performance).
- Enum-ҳои дақиқ ва гузаришҳо → [`status-transitions.md`](./status-transitions.md) (source), НЕ ин ҷо.

---

### Алоқа (See also)
[`data-model-overview.md`](./data-model-overview.md) · [`status-transitions.md`](./status-transitions.md) · [`invariants.md`](./invariants.md) · [`er-diagram.mmd`](./er-diagram.mmd) · [`../03-domains/`](../03-domains/) · [`../02-product/business-rules.md`](../02-product/business-rules.md) · [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · [`../GLOSSARY.md`](../GLOSSARY.md)
