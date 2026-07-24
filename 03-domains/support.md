# Support — домени Support (тикетҳои дастгирӣ: Customer + Internal)

> Домени BuildHub Core — **Support desk (стол дастгирӣ)** барои дохили як Company (Tenant):
> **SupportTicket** ҳамчун дархости дастгирӣ, ки метавонад аз ду манбаъ ояд — **Customer**
> (харидори portal) ё **Internal user** (корманди ширкат). Ин ҳуҷҷат lifecycle-и тикет
> (`NEW → … → CLOSED`), category / priority / **SLA** (first-response + resolution),
> assignment (агент/team), thread-и паёмҳо (messages) + attachments, satisfaction (**CSAT**)
> ва пайванди Customer Portal-ро муайян мекунад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст: (стол дастгирӣ), (обращение), (жалоба), (сторно).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md)
- Customer Portal → [./customer-portal.md](./clients.md) · Client → [./clients.md](./clients.md) · Bookings → [./bookings.md](./bookings.md) · Contracts → [./contracts.md](./contracts.md) · Payments → [./payments.md](./payments.md) · Properties/Unit → [./properties.md](./properties.md) · Company/branch/business-hours → [./companies.md](./companies.md) · Users/агентҳо → [./accounts-memberships.md](./accounts-memberships.md) · SLA-и CRM (намунаи ҳамоҳанг) → [./crm.md](./crm.md)
- Роллҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Threats/файл-security → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose

Домени **Support** имконияти сабт, пайгирӣ ва ҳалли **дархостҳои дастгирӣ (обращения)**-ро дар
дохили як Company медиҳад. Ду ҷараёни воридотро дар **як** модел муттаҳид мекунад:

- **Customer support** — харидори дорои Portal access (**Customer**) дар бораи объекти худ, шартнома,
  пардохт, супоридани калид (handover) ё нуқсони (дефект) Unit дархост/шикоят месозад.
- **Internal support / help desk (дохилӣ)** — корманди ширкат (**User**) ба back-office / IT /
  роҳбарӣ муроҷиат мекунад: дархости ислоҳи маълумот, хатогии ҳисобот, дастрасӣ, савол.

Ин домен ҷавобгар аст барои:
- Сохтани **SupportTicket** (subject + category + priority + requester + контексти алоқаманд).
- **Thread-и паёмҳо** (public reply) ва **internal note (эзоҳи дохилӣ)** — эзоҳи дохилӣ ба Customer нишон дода намешавад.
- **Attachments** (замима) — метадата дар Postgres, binary дар object storage (private bucket + signed URL, authorization **пеш аз** signing).
- **Assignment** — таъини агент ё team; routing аз рӯи category.
- **SLA** — first-response ва resolution deadline, business-hours-aware, breach detection (Celery Beat) + escalation.
- **State machine** — `NEW → OPEN → PENDING/ON_HOLD → RESOLVED → CLOSED`, reopen.
- **Satisfaction (CSAT)** — пурсиши қаноатмандӣ баъди resolution.
- Тавлиди domain event барои Notifications, Audit ва Reports.

Ин домен **ҷавобгар нест** барои:
- Иҷрои амали воқеии ислоҳ (масалан refund/сторно-и пул) — Support танҳо **дархост** мегирад; ислоҳ дар домени дахлдор ([./payments.md](./payments.md), [./bookings.md](./bookings.md)) бо audit/сторно иҷро мешавад.
- Authentication-и Customer (phone + OTP) → [./customer-portal.md](./clients.md).
- CRM-и Lead / follow-up SLA-и фурӯш → [./crm.md](./crm.md) (Support ≠ CRM; ниг. §4).
- Тасдиқи ваколат-ҳассос (approval chain) → [./approvals.md](./approvals.md).
- **Platform support** (Tenant ширкат → BuildHub super-admin) — ҷудо, ниг. §2 (Out of scope) ва O-SUP-6.

---

## 2. Scope

**In scope (MVP):**
- CRUD-и `SupportTicket` бо tenant isolation (`company_id`) ва scope (own / branch / company).
- Ду `ticket_type`: `CUSTOMER` (requester = Customer) ва `INTERNAL` (requester = User).
- `SupportMessage` (thread) бо visibility `PUBLIC` / `INTERNAL`, `SupportAttachment` (FileObject).
- Category (config per company), Priority (`LOW..URGENT`), Status lifecycle (§7), reopen.
- Assignment ба агент/team; routing-и содда аз рӯи category (default team).
- SLA policy per company: first-response + resolution minutes, business-hours-aware; breach sweep (Celery Beat) + escalation notification.
- CSAT (рейтинг 1–5 + эзоҳ) баъди resolution; линк ба тикет.
- Пайванди контекст: `client_id`, `booking_id`, `contract_id`, `payment_id`, `unit_id` (ихтиёрӣ).
- Customer Portal: Customer тикети худро месозад, паём мефиристад, файл замима мекунад, статусро мебинад, CSAT медиҳад — **фақат own-record**.
- Domain events + audit-и пурра.

**Out of scope (ин домен / MVP):**
- **Omnichannel inbound** (email-to-ticket parsing, WhatsApp/Viber ботҳо) — **NOT IN MVP** (ниг. §19, O-SUP-2). MVP: `PORTAL` ва `WEB_DASHBOARD`; `EMAIL`/`PHONE` танҳо ҳамчун `source`-и дастӣ сабтшуда.
- **Knowledge base / self-service articles**, чатбот, AI-triage/auto-reply — **future** (Intelligence phase).
- **Platform-level support** (ширкат → BuildHub) — канали ҷудогона (super-admin), ин ҷо нест (O-SUP-6).
- SLA-и мураккаби бисёрзинагӣ бо OLA/vendor — содда нигоҳ дошта мешавад (D-SUP-1).
- Billing/тикети subscription-и Tenant → [./subscriptions.md](./subscriptions.md).

---

## 3. Actors

| Actor | Тавсиф | Муносибат бо Support |
|---|---|---|
| Customer (харидор) | харидори дорои Portal access | месозад/мебинад/ҷавоб медиҳад **фақат тикети худ** (own-record); CSAT медиҳад; `INTERNAL` тикет намебинад |
| Support agent (агенти дастгирӣ) | корманди масъули ҷавоб | `view`/`reply`/`internal_note`/`assign`(self)/`change_status`/`resolve` дар доираи assigned/team |
| Support lead / Branch manager | роҳбари дастгирӣ/филиал | `view` дар branch/team, `assign` ба дигарон, `change_priority`, `reopen`, назорати SLA |
| Internal requester (корманд) | ҳар корманде ки help-desk-ро истифода мебарад | месозад `INTERNAL` тикет, ба он ҷавоб медиҳад (own) |
| Company admin | админи ширкат (Tenant) | ҳама амалҳо, танзими category/SLA/team |
| System (Celery Beat) | breach sweep, CSAT request, auto-close | гузариши SLA breach flag, ирсоли reminder/CSAT, auto-close-и RESOLVED |
| Super-admin (platform) | оператори BuildHub | **бе** дастрасии контенти тикети tenant (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)); platform support ҷудо |

Роллҳо ва scope → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions — Support ≠ CRM, Customer ≠ Client ≠ Lead (қатъӣ)

Манбаи ягона → [../GLOSSARY.md](../GLOSSARY.md).

- **SupportTicket (тикет / обращение)** — воҳиди дархости дастгирӣ бо lifecycle, SLA ва thread.
- **Requester (дархосткунанда)** — сарчашмаи тикет: **Customer** (агар `CUSTOMER`) ё **User** (агар `INTERNAL`). Ҳамеша маҳз якеаш.
- **Assignee (масъул)** — агенти (User) масъули ҳалли тикет. Ҳамеша User, ҳатто барои тикети Customer.
- **Public reply (ҷавоби оммавӣ)** — паёме ки Customer/requester мебинад.
- **Internal note (эзоҳи дохилӣ / внутренняя заметка)** — паёми байни кормандон, requester **ҳеҷ гоҳ** намебинад (INV-SUP-3).
- **SLA (Service Level Agreement)** — мӯҳлати ваъдашуда: `first_response_due_at` ва `resolution_due_at`.
- **CSAT (Customer Satisfaction)** — рейтинги қаноатмандӣ (1–5) + эзоҳ баъди resolution.
- **Reopen** — кушодани дубораи тикети RESOLVED/CLOSED дар давоми мӯҳлати иҷозат.

**Support ≠ CRM.** CRM ([./crm.md](./crm.md)) бо **Lead** ва воронкаи фурӯш (pre-sale) кор мекунад;
Support бо муштарии **мавҷуд** (Customer) ё корманд баъд аз фурӯш/дар ҷараёни кор. SLA-и ҳарду
консепсияи ба ҳам монанд дорад (deadline + breach sweep), вале объект ва домени ҷудогона.

**Requester ≠ Client.** Дар тикети `CUSTOMER`, requester сабти **Customer** (portal auth) аст, на
бевосита Client. Client-и алоқаманд тавассути `Customer.client_id` (→ [./clients.md](./clients.md)) ва
инчунин `SupportTicket.client_id`-и denormalized барои context/filter дастрас аст.

---

## 5. Data model

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID. Optimistic locking = `row_version`. Файлҳо: metadata дар Postgres, binary дар object storage (private bucket + signed URL). Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.1 `SupportTicket` (jadval: `support_ticket`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; **ҳамеша** дар filter; index |
| `branch_id` | FK→Branch | ҳа | филиали масъул (scope/routing) |
| `ticket_number` | varchar | не | хондашаванда per company (масалан `SUP-2026-000123`); unique per `company_id` |
| `ticket_type` | enum `TicketType` | не | `CUSTOMER` \| `INTERNAL` — immutable баъди сабт (INV-SUP-1) |
| `subject` | varchar(200) | не | сарлавҳаи кӯтоҳ |
| `category_id` | FK→SupportCategory | не | ниг. §5.5; аз рӯи `ticket_type` маҳдуд (BR-SUP-05) |
| `priority` | enum `Priority` | не | default аз category/SLA policy; ниг. §5.7 |
| `status` | enum `TicketStatus` | не | ниг. §5.7 ва §7; default `NEW` |
| `source` | enum `TicketSource` | не | `PORTAL` \| `WEB_DASHBOARD` \| `EMAIL` \| `PHONE` \| `IMPORT` \| `SYSTEM` |
| `requester_customer_id` | FK→Customer | ҳа | пур агар `CUSTOMER`; null агар `INTERNAL` (INV-SUP-1) |
| `requester_user_id` | FK→User | ҳа | пур агар `INTERNAL`; null агар `CUSTOMER` (INV-SUP-1) |
| `client_id` | FK→Client | ҳа | denormalized аз Customer (context/filter) → [./clients.md](./clients.md) |
| `assignee_user_id` | FK→User | ҳа | агенти масъул (User); null = unassigned |
| `team_id` | FK→SupportTeam | ҳа | team-и масъул (routing) |
| `sla_policy_id` | FK→SupportSlaPolicy | ҳа | policy-и татбиқшуда (snapshot-и мӯҳлат поён) |
| `first_response_due_at` | timestamptz | ҳа | deadline-и ҷавоби аввал (SLA, business-hours) |
| `resolution_due_at` | timestamptz | ҳа | deadline-и resolution (SLA) |
| `first_responded_at` | timestamptz | ҳа | лаҳзаи аввалин public reply-и агент |
| `resolved_at` | timestamptz | ҳа | лаҳзаи гузариш ба `RESOLVED` |
| `closed_at` | timestamptz | ҳа | лаҳзаи гузариш ба `CLOSED` |
| `sla_first_response_state` | enum `SlaState` | не | `PENDING` \| `MET` \| `BREACHED` \| `PAUSED` (§7.5) |
| `sla_resolution_state` | enum `SlaState` | не | ҳамон enum |
| `sla_paused_at` | timestamptz | ҳа | лаҳзаи охирини pause (PENDING/ON_HOLD) — барои ҳисоби soатҳои "фаъол" |
| `sla_paused_ms` | bigint | не | ҷамъи муддати pause (accumulator, default 0) |
| `reopen_count` | int | не | default 0 |
| `last_public_reply_at` | timestamptz | ҳа | охирин паёми PUBLIC (агар/requester) |
| `last_public_reply_author` | enum `AuthorType` | ҳа | `CUSTOMER` \| `AGENT` \| `SYSTEM` — кӣ охир навишт |
| `context` | jsonb | ҳа | линкҳои ихтиёрӣ: `{booking_id, contract_id, payment_id, unit_id}` (ниг. §5.6) |
| `tags` | text[] | ҳа | segmentation/filter |
| `csat_score` | smallint | ҳа | 1..5, cache аз `SupportSatisfaction` (§5.4) |
| `close_reason` | enum `CloseReason` | ҳа | ҳатмӣ ҳангоми `CLOSED`/`CANCELLED` (§5.7) |
| `resolution_summary` | text | ҳа | эзоҳи ҳалли масъала (ҳангоми RESOLVED) |
| `row_version` | int | не | optimistic locking (INV-SUP-6) |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | (null барои portal-created / system / import) |

### 5.2 `SupportMessage` (jadval: `support_message`) — thread

Як тикет → 1..N паём. Паёми аввал (`is_first=true`) матни ибтидоии тикет аст.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope |
| `ticket_id` | FK→SupportTicket | не | index `(company_id, ticket_id, created_at)` |
| `author_type` | enum `AuthorType` | не | `CUSTOMER` \| `AGENT` \| `SYSTEM` |
| `author_customer_id` | FK→Customer | ҳа | пур агар `author_type=CUSTOMER` |
| `author_user_id` | FK→User | ҳа | пур агар `author_type=AGENT` |
| `visibility` | enum `MessageVisibility` | не | `PUBLIC` \| `INTERNAL` — INTERNAL ба Customer нашон дода намешавад (INV-SUP-3) |
| `body` | text | не | матни паём (plain/markdown-lite) |
| `is_first` | bool | не | паёми ибтидоӣ (як дона per тикет) |
| `is_system` | bool | не | `true` барои паёми худкор (status change note) |
| `created_at` | timestamptz | не | index барои тартиби thread |

> **Қоида.** `author_type=CUSTOMER` ⟹ `visibility=PUBLIC` ҳатмӣ (Customer internal note сохта наметавонад). `author_type=SYSTEM` метавонад PUBLIC (масалан "тикет ҳал шуд") ё INTERNAL (масалан "SLA breach") бошад.

### 5.3 `SupportAttachment` (jadval: `support_attachment`)

Замима ба паём (ё тикет). Binary дар object storage; ин ҷо танҳо метадата + линк ба `FileObject`.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope |
| `ticket_id` | FK→SupportTicket | не | барои list-и сатҳи тикет |
| `message_id` | FK→SupportMessage | ҳа | замимаи паёми мушаххас (null = замимаи умумӣ) |
| `file_id` | FK→FileObject | не | private bucket; ниг. §14 (authz пеш аз signing) |
| `visibility` | enum `MessageVisibility` | не | мерос аз паём (INTERNAL замима ба Customer намерасад) |
| `created_at` | timestamptz | не | |

> `FileObject` (метадата: filename, mime, size, storage_key, checksum) → [../05-data/entity-catalog.md](../05-data/entity-catalog.md). Маҳдудияти андоза/навъ дар §11.

### 5.4 `SupportSatisfaction` (jadval: `support_csat`) — CSAT

0..1 сабти фаъол per тикет (охирин пурсиш). Дар reopen пурсиши нав имконпазир (таърих нигоҳ дошта мешавад).

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope |
| `ticket_id` | FK→SupportTicket | не | index |
| `score` | smallint | не | **1..5** (CHECK) — 1=бад, 5=аъло |
| `comment` | text | ҳа | эзоҳи ихтиёрии requester |
| `submitted_by_customer_id` | FK→Customer | ҳа | агар CUSTOMER ticket |
| `submitted_by_user_id` | FK→User | ҳа | агар INTERNAL ticket |
| `requested_at` | timestamptz | не | вақти ирсоли пурсиш (баъди RESOLVED) |
| `submitted_at` | timestamptz | ҳа | null то ҷавоб |

> CSAT танҳо вақте иҷозат аст, ки `status ∈ {RESOLVED, CLOSED}` (INV-SUP-4) ва танҳо requester ҷавоб дода метавонад (BR-SUP-11).

### 5.5 `SupportCategory` (jadval: `support_category`) — config per company

| Field | Type | Тавсиф / қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `code` | varchar | machine code (масалан `payment`, `unit_defect`) |
| `name_tg` / `name_ru` | varchar | номи намоишӣ (localization → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)) |
| `applies_to` | enum `CategoryApplies` | `CUSTOMER` \| `INTERNAL` \| `BOTH` — маҳдудкунандаи `ticket_type` (BR-SUP-05) |
| `default_team_id` | FK→SupportTeam null | routing-и пешфарз |
| `default_priority` | enum `Priority` null | priority-и пешфарз ҳангоми сохт |
| `sla_policy_id` | FK→SupportSlaPolicy null | override-и SLA per category |
| `is_active` | bool | archive бе ҳазф |
| `sort_order` | int | тартиби намоиш |

**Seed values (пешфарз, конфигуратсияшаванда):**

| code | applies_to | Тавсиф |
|---|---|---|
| `payment` | CUSTOMER | савол/масъалаи пардохт, квитансия |
| `contract` | CUSTOMER | шартнома, ҳуҷҷат, имзо |
| `booking` | CUSTOMER | бронь, мӯҳлат |
| `unit_defect` | CUSTOMER | нуқсони объект/дефект (после сдачи) |
| `handover` | CUSTOMER | супоридани калид, қабули объект |
| `portal_access` | CUSTOMER | вуруд/OTP/дастрасии кабинет |
| `complaint` | CUSTOMER | шикоят (жалоба) — метавонад HIGH бошад |
| `general` | BOTH | савол/дигар |
| `data_correction` | INTERNAL | дархости ислоҳи маълумот (ба домен) |
| `it_access` | INTERNAL | дастрасӣ/аккаунт/нақш |
| `bug_report` | INTERNAL | хатои система |
| `report_issue` | INTERNAL | масъалаи ҳисобот/рақам |

### 5.6 `context` (embedded jsonb) — линки контекст

Барои тикети Customer одатан ба объекти алоқаманд ишора мекунад (барои агент контекст диҳад).

```json
{
  "booking_id":  "…uuid…",
  "contract_id": "…uuid…",
  "payment_id":  "…uuid…",
  "unit_id":     "…uuid…"
}
```

> Ҳар ID бояд ба ҳамон `company_id` тааллуқ дошта бошад (validation §11). Support ин объектҳоро **тағйир намедиҳад** — фақат линки read-only барои контекст (dependency rule: cross-domain фақат тавассути service + event, direct ORM reach-in манъ).

### 5.7 Enums (ҷамъбаст)

```
TicketType        = CUSTOMER | INTERNAL
Priority          = LOW | NORMAL | HIGH | URGENT
TicketStatus      = NEW | OPEN | PENDING | ON_HOLD | RESOLVED | CLOSED | CANCELLED
TicketSource      = PORTAL | WEB_DASHBOARD | EMAIL | PHONE | IMPORT | SYSTEM
AuthorType        = CUSTOMER | AGENT | SYSTEM
MessageVisibility = PUBLIC | INTERNAL
SlaState          = PENDING | MET | BREACHED | PAUSED
CategoryApplies   = CUSTOMER | INTERNAL | BOTH
CloseReason       = SOLVED | DUPLICATE | NO_RESPONSE | NOT_APPLICABLE | SPAM | WITHDRAWN
```

**Статусҳо (маъно):**
- `NEW` — сохта шуд, ҳанӯз касе кор накард (SLA first-response clock фаъол).
- `OPEN` — агент қабул/кор мекунад (SLA resolution clock фаъол).
- `PENDING` — интизори requester (ҷавоб/маълумот аз Customer); **SLA pause** (BR-SUP-08).
- `ON_HOLD` — интизори тарафи дигар/домени дигар (масалан ислоҳ дар Payments); **SLA pause** (config).
- `RESOLVED` — ҳал пешниҳод шуд; интизори тасдиқ/auto-close; CSAT дархост мешавад.
- `CLOSED` — баста (terminal-и мулоим; reopen дар мӯҳлати иҷозат мумкин).
- `CANCELLED` — бекор (дубликат/спам/withdrawn); terminal.

**Terminal (мулоим):** `CLOSED`, `CANCELLED`. Reopen танҳо аз `RESOLVED`/`CLOSED` ва танҳо дар мӯҳлати `reopen_window_days` (BR-SUP-09).

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 5.8 `SupportSlaPolicy` (jadval: `support_sla_policy`) — config

| Field | Type | Тавсиф / қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `name` | varchar | масалан "Пешфарз", "Шикоят" |
| `priority` | enum `Priority` null | агар пур — policy барои ин priority; null = ҳама |
| `first_response_minutes` | int | мӯҳлати ҷавоби аввал (дар вақти корӣ) |
| `resolution_minutes` | int | мӯҳлати resolution |
| `business_hours_only` | bool | ҳисоб танҳо дар соатҳои корӣ (аз Company config) |
| `pause_on_pending` | bool | оё дар `PENDING`/`ON_HOLD` clock истад (default true) |
| `is_default` | bool | policy-и пешфарзи company |

**Намунаи пешфарз (Assumption A-SUP-2, конфигуратсияшаванда):**

| Priority | First response | Resolution |
|---|---|---|
| `URGENT` | 1 соат | 8 соати корӣ |
| `HIGH` | 4 соати корӣ | 1 рӯзи корӣ |
| `NORMAL` | 1 рӯзи корӣ | 3 рӯзи корӣ |
| `LOW` | 2 рӯзи корӣ | 5 рӯзи корӣ |

> Business hours/timezone аз Company (`Asia/Dushanbe`, ниг. [./companies.md](./companies.md) ва [../02-product/notification-matrix.md](../02-product/notification-matrix.md)). Ҳисоби SLA дар soатҳои корӣ — ҳамоҳанг бо намунаи CRM ([./crm.md](./crm.md) §11).

### 5.9 `SupportTeam` (jadval: `support_team`) — routing (MVP-lite)

| Field | Type | Тавсиф |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `name` | varchar | масалан "Молия-дастгирӣ", "Техникӣ" |
| `member_user_ids` | M2M→User | аъзоён (агентҳо) |
| `is_active` | bool | |

> Team = гурӯҳи routing, **на** нақш/permission. Permission аз RBAC меояд (§8). Team танҳо "ба ин гурӯҳ равона кун"-ро муайян мекунад.

### 5.10 Relations (диаграмма)

```
Company (1) ──< SupportTicket
SupportTicket (1) ──< SupportMessage ──< SupportAttachment ── FileObject   # thread + замима
SupportTicket (1) ── SupportSatisfaction (0..1 фаъол)                      # CSAT
SupportTicket (0..1) ── Customer   (requester, агар CUSTOMER)  → ./customer-portal.md
SupportTicket (0..1) ── User       (requester, агар INTERNAL)  → ./accounts-memberships.md
SupportTicket (0..1) ── User       (assignee, ҳамеша User)
SupportTicket (0..1) ── Client     (denormalized context)      → ./clients.md
SupportTicket (0..1) ── SupportTeam · SupportSlaPolicy · SupportCategory   # config
context → Booking | Contract | Payment | Unit  (read-only линк)  → ./bookings.md, ./contracts.md, ./payments.md, ./properties.md
```

---

## 6. Business rules

BR-идентификаторҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд (ин ҷо контексти домен).

- **BR-SUP-01** — Тикет ҳамеша ба **як** Company тааллуқ дорад; `company_id` immutable. Cross-tenant reference манъи қатъӣ (CRITICAL, §14).
- **BR-SUP-02** — `ticket_type` immutable баъди сабт. `CUSTOMER` ⟹ маҳз `requester_customer_id`; `INTERNAL` ⟹ маҳз `requester_user_id` (INV-SUP-1). Ду манбаъ дар як тикет манъ.
- **BR-SUP-03** — Тикети `CUSTOMER` фақат аз Customer-и дорои **portal access-и фаъол** сохта мешавад; `Customer.company_id == ticket.company_id` (INV-SUP-2). (Ниг. [./customer-portal.md](./clients.md).)
- **BR-SUP-04** — Customer тавассути портал танҳо тикетҳои **худ** (own-record) — сохтан/дидан/ҷавоб/CSAT. Тикети корманди дигар/`INTERNAL` намебинад.
- **BR-SUP-05** — `category.applies_to` бояд бо `ticket_type` мувофиқ бошад (`BOTH` ба ҳар ду; `CUSTOMER`/`INTERNAL` танҳо ба ҳамон навъ). Вагарна `category_not_allowed`.
- **BR-SUP-06** — **Internal note (visibility=INTERNAL) ҳеҷ гоҳ** ба requester (Customer/internal requester) намерасад — на дар API, на дар notification, на дар export-и портал (INV-SUP-3, CRITICAL барои маълумоти дохилӣ).
- **BR-SUP-07** — `first_responded_at` танҳо аз **аввалин public reply-и агент (AGENT)** гузошта мешавад; паёми SYSTEM ё худи requester first-response-ро қонеъ **намекунад**.
- **BR-SUP-08** — Дар `PENDING`/`ON_HOLD` (агар `pause_on_pending=true`) SLA clock **истода** (accumulate `sla_paused_ms`); ҳангоми бозгашт ба `OPEN` deadline мутаносибан ба пеш гузаронида мешавад (§7.5).
- **BR-SUP-09** — Reopen танҳо аз `RESOLVED`/`CLOSED` ва танҳо дар давоми `reopen_window_days` (config, пешфарз 7); берун аз он → тикети **нав** (метавонад ба тикети кӯҳна линк шавад). `reopen_count++`.
- **BR-SUP-10** — Тикет **hard-delete** намешавад; бекор → `CANCELLED` бо `close_reason`. Thread/attachments/audit нигоҳ дошта мешавад.
- **BR-SUP-11** — CSAT танҳо баъди `RESOLVED`/`CLOSED`, танҳо аз requester, як пурсиши фаъол per resolution cycle; `score ∈ 1..5` (INV-SUP-4).
- **BR-SUP-12** — Support **ислоҳи воқеӣ** (refund/сторно, тағйири бронь/шартнома)-ро худаш иҷро **намекунад**; он танҳо дархостро сабт ва ба домени дахлдор равона мекунад; ислоҳ он ҷо бо audit/сторно иҷро мешавад (ledger-like, [./payments.md](./payments.md)).
- **BR-SUP-13** — Assignee ҳамеша **User** (агент)-и ҳамон Company аст; team routing ихтиёрӣ. Auto-close-и `RESOLVED` баъди `auto_close_days` (config, пешфарз 3) тавассути Celery.

---

## 7. Workflow & state

### 7.1 State machine — диаграмма

```
   [NEW] ──(agent picks / assign)──> [OPEN] ──(public reply-и агент)──> first_responded_at сабт
     │  ▲                              │  │  ▲
 cancel│  │ reopen (≤window)     resolve│  │  │ requester reply
     ▼  │                              ▼  │  │
 [CANCELLED]                      [RESOLVED] │ [PENDING] ──(агент кор мекунад)──> [OPEN]
                                     │  ▲    │
                            auto/close│  │reopen [ON_HOLD] ──(тайёр)──────────> [OPEN]
                                     ▼  │
                                  [CLOSED] ──(reopen ≤window)──> [OPEN]
```

### 7.2 Transition table (қатъӣ)

| # | Аз | Ба | Trigger / action | Guard | Actor | Event |
|---|---|---|---|---|---|---|
| S1 | (нав) | `NEW` | `support.create` | INV-SUP-1/2; category ↔ type (BR-SUP-05) | Customer / User / Agent | `support.ticket_created` |
| S2 | `NEW`/`OPEN` | `OPEN` | assign / agent picks | assignee = User-и ҳамон company | Agent/Lead | `support.ticket_assigned` |
| S3 | `OPEN`/`PENDING`/`ON_HOLD` | — | public reply | permission `support.reply` | Agent/Requester | `support.message_added` (+ `first_response_recorded` агар аввалин AGENT reply) |
| S4 | `OPEN` | `PENDING` | агент интизори requester | `support.change_status` | Agent | `support.status_changed` (SLA pause) |
| S5 | `PENDING` | `OPEN` | requester ҷавоб дод / агент бозкушод | — | Requester/Agent | `support.status_changed` (SLA resume) |
| S6 | `OPEN` | `ON_HOLD` | интизори домени дигар (масалан ислоҳи Payment) | `support.change_status` | Agent | `support.status_changed` (SLA pause) |
| S7 | `OPEN`/`PENDING`/`ON_HOLD` | `RESOLVED` | `support.resolve` | `resolution_summary` тавсия; permission | Agent | `support.resolved` + `csat_requested` |
| S8 | `RESOLVED` | `CLOSED` | close дастӣ ё auto-close (Celery) | `close_reason` | Agent/System | `support.closed` |
| S9 | `RESOLVED`/`CLOSED` | `OPEN` | `support.reopen` | дар `reopen_window_days` (BR-SUP-09) | Agent/Lead/Requester | `support.reopened` |
| S10 | `NEW`/`OPEN`/`PENDING`/`ON_HOLD` | `CANCELLED` | `support.cancel` | `close_reason` (DUPLICATE/SPAM/…) | Agent/Lead/Admin | `support.status_changed` |
| S11 | `RESOLVED`/`CLOSED` | — | `support.csat_submit` | INV-SUP-4; requester | Requester | `support.csat_submitted` |

**Гузаришҳои МАНЪ (намуна):**
- `CANCELLED → *` — terminal, ҳеҷ гузариш.
- `CLOSED → RESOLVED` — манъ; фақат `CLOSED → OPEN` (reopen) дар мӯҳлат.
- `NEW → RESOLVED` бе OPEN — иҷозат нест дар UI (аввал OPEN), вале агент метавонад "resolve on create" кунад — он гоҳ S1+S2+S7 дар як amal (system).
- Reopen баъди `reopen_window_days` — манъ; тикети нав.

### 7.3 Customer-created flow (Portal)

1. Customer дар Portal `support.portal_create` мезанад: subject, category (танҳо `CUSTOMER`/`BOTH`), body, attachments (ихтиёрӣ), интихоби контекст (booking/contract/payment/unit-и **худ**).
2. Service: санҷиши Customer-и фаъол (BR-SUP-03), `client_id` denormalize, `company_id` аз context-и Customer, тикет `NEW`, паёми аввал `is_first`, source=`PORTAL`.
3. Event `support.ticket_created` → routing (default team аз category), Notification ба агент/team; SLA `first_response_due_at` ҳисоб.
4. Customer дар Portal статус ва thread-и **PUBLIC**-ро мебинад; агент ҷавоб медиҳад (S3).

### 7.4 Internal flow (help desk)

1. Корманд дар web-dashboard `support.create` бо `ticket_type=INTERNAL`, category-и `INTERNAL`/`BOTH`.
2. Routing ба team-и дахлдор (масалан `data_correction` → back-office team).
3. Ҳамон lifecycle; агар натиҷа ислоҳи маълумот бошад — амали ислоҳ дар домени дахлдор (audit/сторно), тикет `RESOLVED` бо линк ба амал (BR-SUP-12).

### 7.5 SLA — ҳисоб, pause/resume, breach (Celery)

- **Ҳисоби deadline:** ҳангоми сохт (`first_response_due_at`) ва ҳангоми аввалин `OPEN` (`resolution_due_at`), бо policy-и priority ва business hours (Company timezone). Мӯҳлат дар **soатҳои корӣ** илова мешавад (working-hours calendar).
- **Pause/resume:** ҳангоми `→ PENDING`/`→ ON_HOLD` (агар `pause_on_pending`), `sla_paused_at=now`. Ҳангоми `→ OPEN`, `sla_paused_ms += now − sla_paused_at`, deadline-ҳо мутаносибан ба оянда гузаронида мешаванд. Ин "clock муштарӣ моро интизор аст"-ро аз SLA хориҷ мекунад.
- **Breach sweep (Celery Beat):** вазифаи давравӣ (масалан ҳар 1–5 дақ) тикетҳои `first_response_due_at < now AND first_responded_at IS NULL AND status ∈ активӣ`-ро ёфта `sla_first_response_state='BREACHED'` мегузорад ва event `support.sla_breached` мебарорад (escalation). Ҳамин мантиқ барои resolution.
- **Warning:** дар остонаи наздикшавӣ (масалан 80% ё <30 дақиқа то deadline) → `support.sla_breach_warning` (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).

> **Decision — SLA clock дар soатҳои корӣ ва pause ҳангоми интизори муштарӣ.**
> - Rationale: адолати ченкунӣ — вақти интизори ҷавоби Customer ё домени дигар ба агент таҳмил нашавад; ҳамоҳанг бо CRM working-hours SLA ([./crm.md](./crm.md)).
> - Trade-off: мураккабии ҳисоб (working-hours calendar + pause accumulator).
> - Risk: хатои timezone/working-hours → deadline-и нодуруст; коҳиш бо тестҳои соат/минтақа ва Company config-и ягона.
> - Alternative (рад): SLA-и wall-clock 24/7 — содда, вале breach-и бардурӯғ шабона ва рӯзи истироҳат; барои дастгирии одам номувофиқ.

### 7.6 Breach sweep — идемпотентӣ

> **Decision — breach detection бо Beat-scan, НЕ per-ticket ETA task.**
> - Rationale: idempotent ва барқароршаванда; агар deadline бо pause/priority-change иваз шуд ё worker хобид, scan ҳамеша ҳолати ҷориро мебинад.
> - Trade-off: то 1 интервали scan таъхир дар қайди breach.
> - Risk: scan-и калон дар ширкати сербор → index `(company_id, status, first_response_due_at)` / `(…, resolution_due_at)` + `LIMIT`/batch.
> - Alternative (рад/иловагӣ): `apply_async(eta=due_at)` — метавон illova кард, вале scan манбаи ҳақиқат мемонад (double-guard бо state check).

---

## 8. Permissions

Permission = string `"domain.action"`. RBAC + scope (company / branch / team / own-record). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

**Staff (web-dashboard):**

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `support.view` | дидани рӯйхат/тикет | own(assigned) / team / branch / company |
| `support.create` | сохтани тикет (аз ҷумла аз номи Customer) | branch / company |
| `support.reply` | public reply | assigned / team |
| `support.internal_note` | эзоҳи дохилӣ (INTERNAL) | assigned / team |
| `support.assign` | таъин/reassign ба агент/team | team / branch (lead) |
| `support.change_status` | тағйири статус (pending/hold/resolve) | assigned / team |
| `support.change_priority` | тағйири priority | team / branch |
| `support.reopen` | бозкушоӣ | team / branch |
| `support.close` | close/cancel | assigned / team / branch |
| `support.view_all` | дидани ҳамаи тикетҳо (аз ҷумла дигар team) | branch / company |
| `support.manage_sla` | танзими SLA/category/team | company (admin) |
| `support.export` | export (CSV/Excel) | company (бо audit) |

**Customer (customer-portal) — own-record, portal auth, НЕ RBAC-и корманд:**

| Portal amal | Маҳдудият |
|---|---|
| сохтани тикет | танҳо `CUSTOMER` type, category-и иҷозатшуда, контексти **худ** |
| дидани тикети худ | танҳо own; танҳо паёми `PUBLIC` (BR-SUP-06) |
| public reply | танҳо own, дар статуси фаъол |
| замима | андоза/навъи иҷозатшуда (§11) |
| CSAT | танҳо баъди RESOLVED/CLOSED-и тикети худ |

**Scope-и муҳим:** агент танҳо тикетҳои **assigned/team** (ё branch агар lead); `support.view_all` ҷудо.
`support.internal_note` аз `support.reply` **ҷудо** — то тасодуфан эзоҳи дохилӣ public нашавад. Super-admin **бе** дастрасии контенти тикети tenant.

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, **Idempotency-Key** барои unsafe repeatable (create/reply/resolve), **optimistic lock** бо `If-Match: <row_version>`. Каталоги пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

**Staff endpoints:**

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/support/tickets` | рӯйхат | filter: `type`, `status`, `priority`, `category`, `assignee`, `team`, `sla_breached`, `q`; pagination |
| `POST /api/v1/support/tickets` | сохтан | Idempotency-Key; body §9.1 |
| `GET /api/v1/support/tickets/{id}` | тикет + thread | includes SLA state, context, attachments |
| `PATCH /api/v1/support/tickets/{id}` | priority/category/team | `If-Match` (row_version) |
| `POST /api/v1/support/tickets/{id}/messages` | reply | `{body, visibility, attachments[]}`; Idempotency-Key |
| `POST /api/v1/support/tickets/{id}/assign` | таъин | `{assignee_user_id | team_id}` |
| `POST /api/v1/support/tickets/{id}/status` | тағйири статус | `{status, close_reason?, resolution_summary?}` |
| `POST /api/v1/support/tickets/{id}/reopen` | бозкушоӣ | guard: reopen window |
| `POST /api/v1/support/tickets/{id}/attachments` | замима | upload → `file_id` (private bucket) |
| `GET  /api/v1/support/tickets/{id}/attachments/{aid}/url` | signed URL | **authz пеш аз signing** (§14) |
| `GET /api/v1/support/tickets/{id}/csat` | натиҷаи CSAT | |
| `GET /api/v1/support/config/categories` \| `/sla` \| `/teams` | config | `support.manage_sla` барои тағйир |

**Customer portal endpoints (own-record, portal auth):**

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/portal/support/tickets` | тикетҳои худ | танҳо own; паёми PUBLIC |
| `POST /api/v1/portal/support/tickets` | сохтан | `CUSTOMER` type; category иҷозатшуда |
| `GET /api/v1/portal/support/tickets/{id}` | тикети худ + thread PUBLIC | 404 агар не own (НЕ 403 — leak-и мавҷудият) |
| `POST /api/v1/portal/support/tickets/{id}/messages` | public reply | статуси фаъол |
| `POST /api/v1/portal/support/tickets/{id}/csat` | CSAT | баъди RESOLVED/CLOSED |

### 9.1 Namunaи POST (staff, short)

```json
{
  "ticket_type": "CUSTOMER",
  "requester_customer_id": "…uuid…",
  "subject": "Квитансияи пардохт дар кабинет намоён нест",
  "category_id": "…payment…",
  "priority": "NORMAL",
  "context": { "contract_id": "…uuid…", "payment_id": "…uuid…" },
  "message": { "body": "Муштарӣ мегӯяд receipt-и 20 июл дар portal нест." },
  "attachments": ["…file_id…"]
}
```

Response (201): `{ "id", "ticket_number", "status": "NEW", "sla": { "first_response_due_at", "resolution_due_at" }, "row_version": 1 }`.

### 9.2 Namunaи error envelope (short)

```json
{
  "error": {
    "code": "category_not_allowed",
    "message": "Ин category ба тикети INTERNAL иҷозат нест.",
    "details": [{ "field": "category_id", "code": "applies_to_mismatch" }],
    "request_id": "req_01H…"
  }
}
```

**Кодҳои хоси домен** (→ [../06-api/errors.md](../06-api/errors.md)): `ticket_type_immutable`, `requester_mismatch` (INV-SUP-1), `category_not_allowed`, `internal_note_forbidden` (Customer INTERNAL сохта наметавонад), `ticket_not_reopenable` (берун аз window), `csat_not_allowed` (статус ё не-requester), `attachment_too_large`, `attachment_type_not_allowed`, `optimistic_lock_conflict` (409), `idempotency_key_conflict` (409), `customer_portal_inactive`.

---

## 10. Events (domain events)

Publish тавассути event bus (cross-domain фақат бо service + events; **outbox pattern** барои atomicity; ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Consumer-и намуна | Таъсир |
|---|---|---|---|
| `support.ticket_created` | сохт (S1) | Routing, Notifications (агент/team), Audit, Reports | routing + SLA start |
| `support.ticket_assigned` | assign/reassign (S2) | Notifications (агенти нав), Audit | — |
| `support.message_added` | public reply (S3) | Notifications (тарафи дигар), WS (thread), Audit | `last_public_reply_*` |
| `support.internal_note_added` | эзоҳи дохилӣ | Notifications (агент/team) **танҳо дохилӣ**, Audit | НЕ ба Customer |
| `support.first_response_recorded` | аввалин AGENT reply (BR-SUP-07) | SLA (MET), Reports | `first_responded_at` |
| `support.status_changed` | S4/S5/S6/S10 | Notifications, SLA pause/resume, Audit | SLA state |
| `support.sla_breach_warning` | наздик ба deadline | Notifications (агент + lead) | — |
| `support.sla_breached` | breach sweep | Notifications (lead, escalation), Reports, Audit | `SlaState=BREACHED` |
| `support.resolved` | S7 | Notifications (requester), CSAT request, Audit | resolved_at |
| `support.csat_requested` | баъди resolved | Notifications (requester) | пурсиш |
| `support.csat_submitted` | S11 | Reports/Analytics, Audit | `csat_score` |
| `support.closed` | S8 | Notifications, Reports, Audit | closed_at |
| `support.reopened` | S9 | Notifications (агент), Audit | `reopen_count++` |

Event payload: `{event, company_id, ticket_id, ticket_type, actor_id|actor:system, request_id, occurred_at, data:{…}}` — минималӣ, **бе** матни паём/PII-и барзиёд ва **бе** контенти internal note.

> **Изоҳи ҳамоҳангсозӣ (Notifications).** Recipient-и Customer танҳо ба event-и PUBLIC (`message_added` бо visibility PUBLIC, `resolved`, `csat_requested`) мегирад; `internal_note_added` ва `sla_*` танҳо ба кормандон (ниг. [../02-product/notification-matrix.md](../02-product/notification-matrix.md), recipient `CUSTOMER` vs `SUPPORT`/`ADMIN`).

---

## 11. Validation

- `ticket_type=CUSTOMER` → `requester_customer_id` **required**, `requester_user_id` **бояд null**; акс — `INTERNAL` (INV-SUP-1, DB `CHECK` xor).
- Customer-и requester бояд `company_id`-и якхела ва portal access-и фаъол дошта бошад (BR-SUP-03) — вагарна `customer_portal_inactive`.
- `category.applies_to` бояд бо `ticket_type` мувофиқ (BR-SUP-05) — вагарна `category_not_allowed`.
- `context.*` (booking/contract/payment/unit) — ҳар ID ба ҳамон `company_id`; агар тикет `CUSTOMER`, объект бояд ба ҳамон Client/Customer тааллуқ дошта бошад (пешгирии контексти бегона).
- `subject` 3..200 аломат; `body`-и паём ≥ 1 аломат.
- `priority` ∈ enum; агар набошад — аз category/SLA default.
- Attachment: андоза ≤ `max_attachment_mb` (config, пешфарз 10 MB; Assumption A-SUP-3), mime ∈ allowlist (image/pdf/doc/xls/…); вагарна `attachment_too_large`/`attachment_type_not_allowed`.
- `visibility=INTERNAL` фақат бо permission `support.internal_note`; Customer/portal бо INTERNAL → `internal_note_forbidden`.
- Reopen: `status ∈ {RESOLVED, CLOSED}` ва `now − resolved_at/closed_at ≤ reopen_window_days` — вагарна `ticket_not_reopenable`.
- CSAT: `status ∈ {RESOLVED, CLOSED}`, requester=actor, `score ∈ 1..5` — вагарна `csat_not_allowed` (INV-SUP-4).
- `close_reason` **required** барои `CLOSED`/`CANCELLED`.
- `row_version` mismatch дар PATCH/status → `409 optimistic_lock_conflict`.

---

## 12. Edge cases

- **Customer тикети объекти бегонаро мехоҳад** — `context.unit_id`/`contract_id` ба Client-и дигар → validation блок (контексти худ танҳо); агент метавонад тикети умумӣ бе context созад.
- **Агент internal note-ро тасодуфан public фиристод** — UI бояд visibility-ро равшан фарқ кунад (ранг/тамға); server default `PUBLIC` барои reply, `INTERNAL` танҳо возеҳан. Ниг. Risk (§18).
- **Requester баъди RESOLVED ҷавоб дод** — S9 (reopen) агар дар window; вагарна тикети нав бо линк ба кӯҳна.
- **SLA breach ҳангоми PENDING** — агар `pause_on_pending=true`, clock истода, breach ба ҳисоб намеравад; агар policy pause-ро хомӯш кунад, breach эҳтимол → escalation.
- **Priority дар мобайн боло рафт (URGENT)** — `resolution_due_at` бо policy-и нав аз нав ҳисоб мешавад (аз `now` ё аз `created_at`? — O-SUP-4); event `status_changed`/warning.
- **Customer portal access бекор шуд (Client BLOCKED/ARCHIVED)** — тикетҳои кушода мемонанд, вале Customer login-и маҳдуд (read-only) — қоида дар [./customer-portal.md](./clients.md); агент кор идома медиҳад.
- **Файли замима scan-и вирус нашуд (future)** — MVP бе scan; тавсия дар §14/O-SUP-3; то он замон mime allowlist + private bucket.
- **Ду агент ҳамзамон reply/status** — `row_version` (optimistic) → яке `409`; retry. Паём append-only, конфликт кам, вале status-change муҳофизат мешавад.
- **Auto-close ва requester reply race** — агар reply пеш аз auto-close омад → тикет `OPEN` мемонад; sweep `status=RESOLVED`-ро дубора месанҷад (idempotent).
- **CSAT такрорӣ** — як пурсиши фаъол per resolution; такрор → update-и ҳамон сабт ё `csat_not_allowed` (қоида: як ҷавоб per cycle; reopen пурсиши нав).
- **Тикети INTERNAL дархости data-correction** — ҳал = амали ислоҳ дар домени дигар бо сторно/audit; тикет линк ба request_id-и амал (traceability), худаш ислоҳ намекунад (BR-SUP-12).

---

## 13. Failure scenarios & race protection

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| Object storage (замима) дастнорас | тикет/паём сабт, замима нопурра/retry | upload retry (Celery); "баъдтар бор кунед"; паём бе файл идома |
| Event bus нафиристод (`ticket_created`) | DB commit шуд, routing/notif дер | **outbox pattern** + relay retry (eventual) |
| Celery worker хобид (SLA sweep) | breach-и қайднашуда | Beat scan idempotent — баъди барқарорӣ ҳолати ҷориро мегирад |
| Ду reply/status ҳамзамон | яке `409 optimistic_lock_conflict` | `row_version` (INV-SUP-6), retry-и клиент |
| Internal note leak ба Customer | **CRITICAL** — маълумоти дохилӣ | filter `visibility=PUBLIC` дар ҳама portal query + notif; тест §17 |
| Cross-tenant тикет/замима | **CRITICAL** | tenant-scoped base manager + `file.company_id==ctx` пеш аз signing; тест §17 |
| SMS/email OTP-и CSAT нафиристод | тикет resolved, CSAT дар portal in-app мемонад | канали дубора (in_app fallback), resend |
| Signed URL leak | дастрасии кӯтоҳмуддат | TTL кӯтоҳ (масалан 5 дақ), authz пеш аз signing, як-объектӣ |

---

## 14. Security

Домени Support метавонад **PII** (маълумоти Customer, контенти шикоят) ва **маълумоти дохилӣ** (internal note) дошта бошад. Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` filter аз tenant-scoped base manager; тикет/паём/замимаи Company A аз context-и Company B ҳатто бо ID дастрас нест. Тести махсус (§17).
- **Internal note confidentiality (CRITICAL)** — `visibility=INTERNAL` ҳеҷ гоҳ дар portal API, notification ё export ба Customer/requester намеравад (BR-SUP-06, INV-SUP-3). Portal query **ҳамеша** `visibility=PUBLIC` filter мекунад — default-safe.
- **Own-record enforcement (Customer)** — Customer танҳо тикети худ; `GET`-и тикети бегона → **404** (на 403 — то мавҷудияти тикет leak нашавад).
- **Attachment security** — binary дар **private bucket**; **authorization ПЕШ аз signing** — signed URL танҳо баъди санҷиши permission/own-record + `file.company_id == current_company` тавлид мешавад; TTL кӯтоҳ (масалан 5 дақ), як-объектӣ (ниг. [../02-product/business-rules.md](../02-product/business-rules.md), [./companies.md](./companies.md) INV-CO-6).
- **Virus scan** — recommended/future (O-SUP-3); MVP: mime allowlist + маҳдудияти андоза + private bucket.
- **PII дар event/log** — payload-и event/log **бе** контенти паём, PII-и Customer ва **бе** internal note; фақат ID + request_id.
- **Injection/XSS** — `body` sanitize (markdown-lite render-и бехавф) — то паёми Customer script-и зараровар дар dashboard-и агент иҷро накунад.
- **Rate-limit** — create/reply-и portal rate-limited (пешгирии спам/DoS); create-и оммавӣ маҳдуд.
- **Super-admin boundary** — оператори платформа контенти тикети tenant-ро **намебинад** (platform support канали ҷудо, O-SUP-6).

---

## 15. Audit

Append-only `audit_log` (ниг. context/business rules). Ҳар амали муҳими Support сабт мешавад:

- **Амалҳо:** create, assign/reassign, status change (open/pending/hold/resolve/close/cancel), priority change, reopen, message add (public/internal — бо флаги visibility), attachment add, CSAT submit, SLA breach (source=system).
- **Fields:** `actor` (User; ё `customer:<id>` барои portal; ё `system` барои Celery), `company`, `branch`, `role`, `action`, `entity_type=SupportTicket` (ё `SupportMessage`), `entity_id`, `old`, `new`, `reason` (`close_reason`/reopen reason), `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Close/Cancel** ҳатман `close_reason`; **reopen** сабаб (тавсия).
- **SLA breach** сабти `source=system`, `actor=null` (Celery).
- **Internal note** дар audit бо флаги `visibility=INTERNAL` — то дидан шавад кӣ ва кай эзоҳи дохилӣ навишт.
- Audit **immutable**; таҳрир/ҳазф намешавад (ledger-like).

---

## 16. Performance

- Index-ҳо: `(company_id, status)`, `(company_id, assignee_user_id, status)`, `(company_id, team_id, status)`, `(company_id, ticket_type, status)`, `(company_id, status, first_response_due_at)` ва `(company_id, status, resolution_due_at)` (SLA sweep), `(company_id, requester_customer_id)` (portal list), unique `(company_id, ticket_number)`, GIN-и `q` (trigram дар `subject`).
- **Thread load** — паёмҳо бо pagination (тартиб `created_at`); portal `WHERE visibility='PUBLIC'` (partial index имконпазир).
- **SLA sweep** — query бо index `(status, *_due_at)`, `LIMIT`/batch, transaction per тикет; chunking барои ширкати калон.
- **List-view бе N+1** — prefetch assignee/requester/category summary; attachments/CSAT lazy.
- **Reports** (CSAT-и миёна, breach rate, TTFR/TTR) — тавассути event-driven projection/aggregate, на query-и вазнин дар вақти воқеӣ (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md) reports-catalog-и алоқаманд).

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** тикет/паём/замимаи Company A аз context-и Company B ҳатто бо ID дастрас **НЕ** (API, service, portal, signed URL).
- **Internal note confidentiality (CRITICAL):** portal API/notif/export **ҳеҷ гоҳ** `visibility=INTERNAL`-ро бармегардонад НЕ; тести махсус бо агент+Customer.
- **Requester xor (INV-SUP-1):** `CUSTOMER`⟹customer set/user null; `INTERNAL`⟹баръакс; вайронӣ → `requester_mismatch`; `ticket_type` immutable.
- **State machine:** ҳамаи гузаришҳои иҷозатӣ/манъи §7.2; reopen дар/берун аз window; terminal `CANCELLED`.
- **SLA:** deadline дар soатҳои корӣ; pause дар PENDING/ON_HOLD ва resume; breach sweep (Celery) → BREACHED + escalation event; first-response фақат аз AGENT reply (BR-SUP-07).
- **CSAT:** танҳо баъди RESOLVED/CLOSED, танҳо requester, `1..5`; reopen → пурсиши нав.
- **Own-record (Customer):** тикети бегона → 404; reply/CSAT танҳо own.
- **Category ↔ type:** `applies_to` mismatch → `category_not_allowed`.
- **Attachment security:** signed URL танҳо баъди authz; андоза/mime guard; cross-tenant file блок.
- **Optimistic lock:** reply/status-и параллел → 409.
- **Idempotency:** create/reply/resolve такрор бо ҳамон key → як натиҷа.
- **Auto-close:** RESOLVED баъди `auto_close_days` → CLOSED (Celery); reply пеш аз auto-close → OPEN мемонад.

---

## 18. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Internal note leak ба Customer | **CRITICAL** | default-safe `PUBLIC` filter дар portal, visibility guard, permission ҷудо, тест §17 |
| Cross-tenant data/attachment leak | **CRITICAL** | tenant-scoped manager + `file.company_id==ctx` пеш аз signing + тест |
| Attachment зараровар (malware) | High | private bucket, mime allowlist, андоза-limit; virus scan future (O-SUP-3) |
| SLA-и нодуруст (timezone/working-hours) | Medium | Company config ягона, тестҳои соат/минтақа, pause accumulator |
| Спам-и тикети portal (DoS) | Medium | rate-limit, captcha (future), category limit |
| Reply/status race → ҳолати номувофиқ | Medium | `row_version` optimistic + status guard |
| Event нафиристод → routing/notif дер | Medium | outbox pattern + relay retry + reconcile |
| Скоуп-и Support бо CRM/approval омехта | Low | сарҳади равшан §4 (Support ≠ CRM ≠ Approvals) |

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-SUP-1** — Customer тикетро **фақат** дар бораи объект/шартнома/пардохти **худ** месозад (own-context). Тикети "умумӣ" бе context иҷозат.
- **A-SUP-2** — SLA-и пешфарз (§5.8) фарзия; тасдиқи бизнес лозим; per company/category override.
- **A-SUP-3** — `max_attachment_mb=10`, allowlist-и mime — config; тасдиқ лозим.
- **A-SUP-4** — `reopen_window_days=7`, `auto_close_days=3` — config-и пешфарз.
- **A-SUP-5** — MVP: `EMAIL`/`PHONE` танҳо ҳамчун `source`-и дастӣ (агент сабт мекунад), НЕ inbound-и худкор.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-SUP-1** — Оё internal help-desk (INTERNAL) дар MVP лозим аст ё танҳо Customer support? (Ҳоло ҳарду моделсозӣ шуд; агар танҳо Customer — INTERNAL-ро ба future бурдан мумкин.)
- **O-SUP-2** — Omnichannel inbound (email-to-ticket, WhatsApp/Telegram bot) — кай ва бо кадом канал?
- **O-SUP-3** — Virus scan-и замима — ClamAV/сервиси беруна — кай (recommended/future)?
- **O-SUP-4** — Ҳангоми priority change, `resolution_due_at` аз `now` ё аз `created_at` аз нав ҳисоб шавад?
- **O-SUP-5** — Оё team routing-и MVP лозим аст ё танҳо assign-и мустақим ба агент (SupportTeam-ро содда кардан)?
- **O-SUP-6** — Platform support (Tenant → BuildHub super-admin) — канали ҷудо, кадом домен/абзор? (эҳтимол берун аз Core.)
- **O-SUP-7** — CSAT reminder/канал (in_app vs sms) ва оё NPS-и ҷудогона лозим?

---

## 20. Acceptance criteria

- [ ] `SupportTicket`-ро ҳамчун `CUSTOMER` (requester=Customer) ва `INTERNAL` (requester=User) сохтан мумкин; xor риоя (INV-SUP-1); `ticket_type` immutable.
- [ ] Category ↔ `ticket_type` мувофиқат мешавад (`applies_to`); mismatch → `category_not_allowed`.
- [ ] Thread: паёми PUBLIC ва INTERNAL note; **Customer ҳеҷ гоҳ INTERNAL-ро намебинад** (тест сабз).
- [ ] Attachment: private bucket + signed URL, authz пеш аз signing; андоза/mime guard.
- [ ] State machine `NEW→OPEN→PENDING/ON_HOLD→RESOLVED→CLOSED` + reopen (дар window) + cancel; гузаришҳои манъ блок.
- [ ] SLA: `first_response_due_at`/`resolution_due_at` дар soатҳои корӣ; pause дар PENDING/ON_HOLD; breach sweep (Celery) → BREACHED + escalation; first-response фақат аз AGENT reply.
- [ ] Assignment ба агент/team; routing аз category default team.
- [ ] CSAT (1–5 + эзоҳ) танҳо баъди RESOLVED/CLOSED, танҳо requester; reopen → пурсиши нав.
- [ ] Customer Portal: сохтан/дидан/reply/CSAT-и **фақат own**; тикети бегона → 404.
- [ ] Idempotency-Key (create/reply/resolve) + optimistic lock (`row_version`) → 409 ҳангоми низоъ.
- [ ] Ҳар амали муҳим (аз ҷумла SLA breach-и system) дар `audit_log` бо actor/old/new/reason/request_id ва флаги visibility барои note.
- [ ] Ягон query cross-tenant тикет/паём/замима бармегардонад НЕ (тест сабз).
