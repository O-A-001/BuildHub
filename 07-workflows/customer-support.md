# Customer support — раванди дастгирӣ (Ticket lifecycle: Customer + Internal, SLA, escalation, CSAT)

> **Workflow-ҳуҷҷат** (не domain-spec). Ин ҷо **ҷараёни амалиётии end-to-end** тасвир мешавад:
> аз пайдо шудани дархост (обращение) то ҳал (resolution), баста шудан (close) ва пурсиши
> қаноатмандӣ (CSAT) — пайдарпайии қадамҳо, ҳолатҳо (states), event-ҳо, escalation-и SLA,
> роллбэк ва race-protection. **Модели пурраи маълумот, enum-ҳо, invariant-ҳо ва қоидаҳои домен
> дар домен-спек ҳастанд — ин ҷо такрор намекунем, link мекунем:** → [../03-domains/support.md](../03-domains/support.md).
>
> Матни асосӣ — тоҷикӣ (кириллӣ); истилоҳ — English (ҳамон тавре дар код); русӣ дар қавс ҷои фоиданок:
> (обращение), (жалоба), (стол дастгирӣ), (эскалация), (сторно), (внутренняя заметка).

**Domain:** `support` · **Layer:** operations/back-office · **Store:** PostgreSQL (shared DB + shared schema, ҳар сатр `company_id`).
**Марҳила:** Support desk (SupportTicket) — қисми Core (Марҳилаи 1). Omnichannel inbound (email-to-ticket, боти WhatsApp/Telegram) ва KB/AI-triage **NOT MVP** (→ [../03-domains/support.md](../03-domains/support.md) §2, O-SUP-2).

Ҳуҷҷатҳои алоқаманд:
- Domain spec (манбаи асосӣ) → [../03-domains/support.md](../03-domains/support.md) · Customer Portal → [../03-domains/customer-portal.md](../03-domains/clients.md) · Clients → [../03-domains/clients.md](../03-domains/clients.md) · Notifications → [../03-domains/notifications.md](../03-domains/notifications.md) · Companies/business-hours → [../03-domains/companies.md](../03-domains/companies.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) (BR-SUP-01..13) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) (INV-SUP-1..6)
- API principles → [../06-api/api-principles.md](../06-api/api-principles.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · Concurrency/locking → [../06-api/concurrency.md](../06-api/concurrency.md)
- Events/outbox → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Realtime/WS → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md) · Background jobs (Celery Beat) → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) · File storage → [../04-architecture/file-storage.md](../04-architecture/file-storage.md)
- Threats/файл-security → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) (A-SUP-1..5) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) (O-SUP-1..7) · Decisions → [../DECISIONS.md](../DECISIONS.md)
- Workflow-ҳои ҳамсоя: Lead→Sale → [./lead-to-sale.md](./lead-to-sale.md) · Payment processing → [./payment-processing.md](./payment-processing.md) · Unit booking → [./unit-booking.md](./unit-booking.md)

---

## 1. Purpose (Мақсади workflow)

Тавсифи **як гардиши пурраи дархости дастгирӣ** дар доираи як Company (Tenant): аз лаҳзаи сохта шудани
**SupportTicket** (аз ҷониби Customer дар Portal ё корманд/агент дар dashboard), тавассути assignment,
ҷавоби аввал (first response), thread-и муколама, ҳисоб ва назорати **SLA** (first-response +
resolution deadline), **escalation** ҳангоми наздикшавӣ/вайрон шудани мӯҳлат, то **resolution**,
**close** (дастӣ ё auto-close) ва пурсиши **CSAT**.

Ин workflow ба саволҳои амалиётии зерин ҷавоб медиҳад:
1. **Кай** ва **чӣ тавр** тикет сохта, routing ва assign мешавад (ду манбаъ: Customer ва Internal).
2. Чӣ гуна **SLA clock** оғоз, **pause/resume** (ҳангоми интизори requester) ва **breach** мешавад.
3. Чӣ гуна **escalation** (warning → breach → роҳбар) ба таври худкор (Celery Beat) кор мекунад.
4. Чӣ мешавад ҳангоми **reopen**, **auto-close**, race-и ду агент ва хатогиҳо (storage/event/worker).
5. Чӣ гуна **idempotency** ва **optimistic lock** такрор ва конфликтро идора мекунанд.
6. Чӣ гуна **CSAT** пас аз resolution ҷамъ ва ба Reports/Analytics дода мешавад.

**Хориҷ аз ин workflow (ба домен/дигар ҳуҷҷат):** модели пурраи ҷадвалҳо ва invariant-ҳо
(→ [../03-domains/support.md](../03-domains/support.md) §5–6, §11), authentication-и Customer (phone+OTP →
[../03-domains/customer-portal.md](../03-domains/clients.md)), CRM-и Lead/pre-sale
(→ [./lead-to-sale.md](./lead-to-sale.md); **Support ≠ CRM**), ва **иҷрои ислоҳи воқеӣ** (масалан refund/сторно-и
пул) — Support танҳо **дархост** мегирад; ислоҳ дар домени дахлдор бо audit/сторно иҷро мешавад
(BR-SUP-12, → [./payment-processing.md](./payment-processing.md)).

---

## 2. Actors (Иштирокчиён)

Роллҳои дақиқ → [../02-product/user-roles.md](../02-product/user-roles.md); permission mapping → §7; шарҳи муфассал → [../03-domains/support.md](../03-domains/support.md) §3.

| Actor | Нақш дар workflow |
|---|---|
| **Customer** (харидори portal) | месозад/мебинад/ҷавоб медиҳад **фақат тикети худ** (own-record); CSAT медиҳад; паёми `INTERNAL` намебинад (BR-SUP-06) |
| **Support agent** (агенти дастгирӣ) | қабул/assign(self), public reply, internal note, change status, resolve — дар доираи assigned/team |
| **Support lead / Branch manager** | assign ба дигарон, change priority, reopen, назорати SLA, гирандаи **escalation** |
| **Internal requester** (корманди ширкат) | месозад тикети `INTERNAL` (help-desk), ба он ҷавоб медиҳад (own) |
| **Company admin** | танзими category / SLA policy / team; ҳама амал дар company |
| **System — Celery Beat** | **SLA breach sweep**, warning, CSAT request, **auto-close**-и RESOLVED; actor=`system` дар audit |
| **Outbox dispatcher** | фиристодани domain event баъди COMMIT (§5, §9) → Notifications/Reports/WS |
| **Super-admin (platform)** | **бе** дастрасии контенти тикети tenant (isolation, §14 support.md); platform support канали ҷудо (O-SUP-6) |

> **SoD (ҷудосозии ваколат):** `support.reply` (public) ва `support.internal_note` **ҷудо** нигоҳ дошта
> мешаванд — то эзоҳи дохилӣ тасодуфан ба Customer нарасад (§8, Risk §12; leak = CRITICAL).

---

## 3. Trigger (Оғозгар)

Workflow метавонад аз якчанд нуқта оғоз шавад:

| # | Trigger | Оғози ҷараён |
|---|---|---|
| T1 | Customer дар Portal дархост/шикоят месозад | `POST /api/v1/portal/support/tickets` → тикети `CUSTOMER`, `source=PORTAL` (§4.A) |
| T2 | Корманд ба help-desk муроҷиат мекунад (INTERNAL) | `POST /api/v1/support/tickets` бо `ticket_type=INTERNAL`, `source=WEB_DASHBOARD` (§4.B) |
| T3 | Агент аз номи Customer тикет месозад (занг/email дастӣ сабт) | `POST /api/v1/support/tickets` бо `source=PHONE`/`EMAIL`, `requester_customer_id` (A-SUP-5) |
| T4 | Requester баъди `RESOLVED`/`CLOSED` дубора ҷавоб мефиристад | reopen (§4.E) агар дар window; вагарна тикети **нав** бо линк ба кӯҳна |
| T5 | Celery Beat: `*_due_at < now` ва ҳанӯз ҷавоб/ҳал нест | breach sweep → `support.sla_breached` → **escalation** (§4.D) |
| T6 | Celery Beat: `RESOLVED` беш аз `auto_close_days` монд | auto-close → `CLOSED` (§4.F) |
| T7 | Celery Beat: 80% / <30 дақ то deadline | `support.sla_breach_warning` → огоҳии агент+lead (§4.D) |

**Пешзамина барои T1:** Customer дорои **portal access-и фаъол** (Client-и `ACTIVE`) — вагарна
`customer_portal_inactive` (§10, BR-SUP-03; → [../03-domains/customer-portal.md](../03-domains/clients.md)).

---

## 4. Preconditions (Пешзаминаҳо) — умумӣ

- **Company (Tenant) context** дар ҳар дархост муайян (tenant middleware); ҳар query бо `company_id` filter (CRITICAL, §11 support.md).
- **SupportCategory**, **SupportSlaPolicy** ва (агар routing) **SupportTeam** барои company конфигуратсияшуда; вагарна fallback: `is_default` SLA policy + unassigned.
- Барои тикети `CUSTOMER`: requester = **Customer**-и фаъоли ҳамон company; `category.applies_to ∈ {CUSTOMER, BOTH}`.
- Барои тикети `INTERNAL`: requester = **User**-и ҳамон company; `category.applies_to ∈ {INTERNAL, BOTH}`.
- Барои assign/status/reply: actor дорои permission-и дахлдор (§7) ва scope (assigned/team/branch/company).
- **Business-hours + timezone** аз Company config (`Asia/Dushanbe` default) барои ҳисоби SLA дар soатҳои корӣ.

---

## 5. Steps (Қадамҳо — раванди амалиётии end-to-end)

> Ҳар қадам бо permission (§7), event (§9) ва гузариши state (§6) ҳамоҳанг. Транзаксия: тағйири
> state + insert-и `audit_log` + insert ба **outbox** дар **як** транзаксия (atomicity); event баъди
> COMMIT дар relay фиристода мешавад (→ [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)).

### 4.A — Customer-created flow (Portal) — happy path

1. **Create.** Customer дар Portal форма пур мекунад: `subject`, `category` (танҳо `CUSTOMER`/`BOTH`), `body`, attachments (ихтиёрӣ), интихоби контекст (booking/contract/payment/unit-и **худ**). → `POST /portal/support/tickets` бо `Idempotency-Key`.
2. **Validate & persist.** Service месанҷад: Customer фаъол (BR-SUP-03), category ↔ type (BR-SUP-05), контекст ба ҳамон Customer/Client (§10). Месозад: `SupportTicket(status=NEW, source=PORTAL)`, паёми аввал `SupportMessage(is_first=true, author_type=CUSTOMER, visibility=PUBLIC)`, `client_id` denormalize.
3. **Routing + SLA start.** Аз `category.default_team_id` → `team_id`; SLA policy аз priority → `first_response_due_at` ҳисоб (soатҳои корӣ). Emit `support.ticket_created`.
4. **Notify.** Consumer-и event: Notification ба team/агент ("тикети нав"); Reports projection; audit.
5. **Assign.** Агент худро assign мекунад (`self`) ё lead assign мекунад → `NEW → OPEN`. Emit `support.ticket_assigned`. (Агар агент "resolve on create" накунад, гузариш ба `OPEN`.)
6. **First response.** Агент public reply мефиристад → `POST /.../messages {visibility:PUBLIC}`. Аввалин **AGENT** reply → `first_responded_at` сабт, `sla_first_response_state=MET`. Emit `support.message_added` + `support.first_response_recorded`. Customer notification (PUBLIC).
7. **Dialogue.** Муколама идома: агент/Customer public reply. Агар агент интизори маълумоти Customer шавад → `OPEN → PENDING` (SLA **pause**, §4.C). Ҳангоми ҷавоби Customer → `PENDING → OPEN` (resume).
8. **Resolve.** Агент ҳал пешниҳод мекунад → `POST /.../status {status:RESOLVED, resolution_summary}` → `RESOLVED`. Emit `support.resolved` + `support.csat_requested`. Customer notification (ҳал шуд) + пурсиши CSAT.
9. **Close.** Дастӣ (агент) ё **auto-close** (Celery, баъди `auto_close_days`, пешфарз 3) → `CLOSED` бо `close_reason=SOLVED`. Emit `support.closed`.
10. **CSAT.** Customer дар Portal баҳо (1–5) + эзоҳ медиҳад → `POST /.../csat`. Emit `support.csat_submitted`; `csat_score` cache; Reports/Analytics.

### 4.B — Internal flow (help-desk)

1. Корманд дар web-dashboard `POST /support/tickets` бо `ticket_type=INTERNAL`, category-и `INTERNAL`/`BOTH` (масалан `data_correction`, `it_access`, `bug_report`).
2. Routing ба team-и дахлдор (масалан `data_correction` → back-office team).
3. Ҳамон lifecycle (`NEW→OPEN→…→RESOLVED→CLOSED`). Агар натиҷа **ислоҳи маълумот** бошад — амали ислоҳ дар домени дахлдор бо **сторно/audit** иҷро мешавад ([./payment-processing.md](./payment-processing.md)); тикет `RESOLVED` бо линк ба `request_id`-и амал (traceability). Support худаш ислоҳ **намекунад** (BR-SUP-12).

### 4.C — SLA lifecycle (ҳисоб, pause/resume)

1. **Start.** Ҳангоми create → `first_response_due_at`; ҳангоми аввалин `OPEN` → `resolution_due_at`. Ҳисоб дар **soатҳои корӣ** (working-hours calendar + Company timezone), аз SLA policy-и priority (пешфарз §5.8 support.md).
2. **Pause.** `→ PENDING` ё `→ ON_HOLD` (агар `pause_on_pending=true`): `sla_paused_at=now`, `SlaState=PAUSED`. "Clock муштарӣ моро интизор аст" аз SLA хориҷ мешавад.
3. **Resume.** `→ OPEN`: `sla_paused_ms += now − sla_paused_at`; deadline-ҳо мутаносибан ба оянда гузаронида мешаванд.
4. **Met.** Аввалин AGENT reply пеш аз `first_response_due_at` → `sla_first_response_state=MET`. Resolve пеш аз `resolution_due_at` → `sla_resolution_state=MET`.

### 4.D — Escalation (breach warning → breach → роҳбар)

1. **Warning.** Celery Beat sweep: тикетҳои дар остонаи deadline (масалан 80% ё <30 дақиқа, ва ҳанӯз ҷавоб/ҳал нест) → emit `support.sla_breach_warning` → Notification ба **агент + lead**.
2. **Breach.** Sweep-и навбатӣ: `first_response_due_at < now AND first_responded_at IS NULL AND status ∈ активӣ` → `sla_first_response_state=BREACHED`; ҳамин мантиқ барои resolution (`resolution_due_at < now AND status ∉ terminal`). Emit `support.sla_breached`.
3. **Escalate.** Consumer-и `support.sla_breached`: Notification-и **escalation** ба **Support lead / Branch manager** (роҳбар); тикет дар report-и breach; audit (`source=system`). Ихтиёран (config, O-SUP): auto-raise priority ё reassign ба lead.

> **Decision — escalation бо event-driven notification, НЕ auto-reassign ҳатмӣ.**
> - Rationale: escalation аввал **намоён** (роҳбар мебинад) — қарори reassign/priority ба одам мемонад; аз reassign-и худкори нодуруст дурӣ.
> - Trade-off: то дахолати роҳбар тикет назди агенти аслӣ мемонад.
> - Risk: агар роҳбар notification-ро надида монад → тикет breached мемонад; коҳиш: escalation дар dashboard-и lead (SLA board) + report-и рӯзона.
> - Alternative (рад/config): auto-reassign ба lead ё raise priority ба URGENT — метавон ҳамчун policy фаъол кард, вале default = notify-only.

### 4.E — Reopen

1. Requester/агент баъди `RESOLVED`/`CLOSED` дубора мехоҳад → `POST /.../reopen`. Guard: `status ∈ {RESOLVED,CLOSED}` ва `now − resolved_at/closed_at ≤ reopen_window_days` (пешфарз 7, A-SUP-4).
2. Агар дар window → `→ OPEN`, `reopen_count++`, SLA resolution clock аз нав (policy). Emit `support.reopened`. CSAT-и нав дар resolution cycle-и оянда имконпазир.
3. Агар берун аз window → `ticket_not_reopenable`; UI тикети **нав** пешниҳод мекунад (метавонад ба кӯҳна линк шавад).

### 4.F — Auto-close (Celery)

1. Beat sweep: `status=RESOLVED AND now − resolved_at ≥ auto_close_days` → `→ CLOSED` (`close_reason=SOLVED`, actor=`system`). Emit `support.closed`.
2. **Race guard:** агар requester пеш аз auto-close reply дод → тикет `OPEN` мемонад; sweep дубора `status=RESOLVED`-ро месанҷад (idempotent) — тикети `OPEN` бастаа намешавад.

---

## 6. States (Ҳолатҳо ва гузаришҳо)

Enum-ҳо ва state machine-и пурра (диаграмма, transition table, гузаришҳои манъ) → [../03-domains/support.md](../03-domains/support.md) §5.7, §7.1–7.2; каталоги ягона → [../05-data/status-transitions.md](../05-data/status-transitions.md).

`TicketStatus = NEW | OPEN | PENDING | ON_HOLD | RESOLVED | CLOSED | CANCELLED`

| State | Маъно | SLA clock | Гузариши баромад (workflow) |
|---|---|---|---|
| `NEW` | сохта шуд, касе кор накард | **first-response фаъол** | → `OPEN` (assign), → `CANCELLED` |
| `OPEN` | агент кор мекунад | **resolution фаъол** | → `PENDING`, → `ON_HOLD`, → `RESOLVED`, → `CANCELLED` |
| `PENDING` | интизори **requester** | **PAUSED** (BR-SUP-08) | → `OPEN` (ҷавоб/бозкушоӣ) |
| `ON_HOLD` | интизори тарафи дигар/домени дигар | **PAUSED** (config) | → `OPEN` |
| `RESOLVED` | ҳал пешниҳод, интизори тасдиқ/auto-close | стоп; CSAT дархост | → `CLOSED` (дастӣ/auto), → `OPEN` (reopen) |
| `CLOSED` | баста (terminal-и мулоим) | стоп | → `OPEN` (reopen ≤ window) |
| `CANCELLED` | бекор (дубликат/спам/withdrawn) | стоп | terminal — ҳеҷ гузариш |

**SLA sub-states:** `SlaState = PENDING | MET | BREACHED | PAUSED` (алоҳида барои first-response ва resolution).

**Гузаришҳои МАНЪ (намуна):** `CANCELLED → *`; `CLOSED → RESOLVED` (фақат `CLOSED → OPEN` reopen); reopen баъди window.

---

## 7. Permissions (Ваколатҳо)

Permission = string `"support.action"`. RBAC + scope (company / branch / team / own-record). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md); шарҳи домен → [../03-domains/support.md](../03-domains/support.md) §8.

| Қадам (§5) | Permission | Scope-и маъмул |
|---|---|---|
| create (staff / аз номи Customer) | `support.create` | branch / company |
| дидан | `support.view` / `support.view_all` | assigned·team·branch / company |
| public reply | `support.reply` | assigned / team |
| internal note (INTERNAL) | `support.internal_note` | assigned / team |
| assign / reassign | `support.assign` | team / branch (lead) |
| change status (pending/hold/resolve/close) | `support.change_status`, `support.close` | assigned / team / branch |
| change priority | `support.change_priority` | team / branch |
| reopen | `support.reopen` | team / branch (ё requester own) |
| SLA/category/team config | `support.manage_sla` | company (admin) |
| export | `support.export` | company (бо audit) |

**Customer (portal, own-record, НЕ RBAC-и корманд):** create (танҳо `CUSTOMER` type + category иҷозатшуда + контексти худ), view own (танҳо паёми `PUBLIC`), public reply own, attachment, CSAT (баъди RESOLVED/CLOSED). Тикети бегона → **404** (не 403 — пешгирии leak-и мавҷудият).

> `support.internal_note` аз `support.reply` **ҷудо**; Super-admin **бе** дастрасии контенти тикети tenant.

---

## 8. Idempotency & concurrency (Идемпотентӣ ва ҳамзамонӣ)

Принсипҳо → [../06-api/idempotency.md](../06-api/idempotency.md), [../06-api/concurrency.md](../06-api/concurrency.md).

- **Idempotency-Key** барои амалҳои unsafe-repeatable: `create`, `messages` (reply), `status`/`resolve`, `assign`, `reopen`, `csat`. Такрор бо ҳамон key → **як** натиҷа (ҳамон тикет/паём), НЕ дубликат. Барои portal ин пешгирии дубликати "клики дукарата".
- **Optimistic lock (`row_version`)** барои тағйири state/priority/assign: клиент `If-Match: <row_version>` мефиристад; номувофиқат → `409 optimistic_lock_conflict`; клиент refetch + retry. Паём (`SupportMessage`) append-only — конфликти кам; вале `status`/`priority`/`assignee` муҳофизат мешавад.
- **Celery sweeps (SLA breach, warning, auto-close, CSAT request)** — **idempotent аз рӯи ҳолати ҷорӣ**: sweep ҳамеша `status`/`*_due_at`/`first_responded_at`-и ҷориро месанҷад; такрори scan ё restart-и worker натиҷаро дубора намекунад (масалан `sla_first_response_state` аллакай `BREACHED` → skip; `status=OPEN` → auto-close skip).
- **Race-и ду агент** — reply/status ҳамзамон → яке `409`; retry. (§12.)
- **First-response race** — `first_responded_at` фақат **аввалин** AGENT public reply мегузорад (guard: `first_responded_at IS NULL`); паёми SYSTEM ё requester онро қонеъ намекунад (BR-SUP-07).

> **Decision — breach detection бо Beat-scan (idempotent), НЕ per-ticket ETA task.**
> - Rationale: барқароршаванда; агар deadline бо pause/priority-change иваз шуд ё worker хобид, scan ҳамеша ҳолати ҷориро мебинад.
> - Trade-off: то 1 интервали scan (1–5 дақ) таъхир дар қайди breach.
> - Risk: scan-и калон дар ширкати сербор → index `(company_id, status, *_due_at)` + `LIMIT`/batch/chunk.
> - Alternative (рад/иловагӣ): `apply_async(eta=due_at)` — метавон илова кард (double-guard бо state check), вале scan манбаи ҳақиқат мемонад.

---

## 9. Events (Domain events)

Publish тавассути **outbox pattern** (atomicity) → event bus; consumer-ҳо: Notifications, Reports/Analytics, WS, Audit. Ҷадвали пурра ва payload → [../03-domains/support.md](../03-domains/support.md) §10; архитектура → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); WS → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md); notif-mapping → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

| Event | Қадам (§5) | Consumer-и намуна |
|---|---|---|
| `support.ticket_created` | 4.A.3 / 4.B.1 | Routing, Notifications (агент/team), Reports, Audit |
| `support.ticket_assigned` | 4.A.5 | Notifications (агенти нав), Audit |
| `support.message_added` | 4.A.6–7 | Notifications (тарафи дигар, **танҳо PUBLIC ба Customer**), WS (thread), Audit |
| `support.internal_note_added` | reply INTERNAL | Notifications **танҳо дохилӣ** (агент/team), Audit — **НЕ ба Customer** |
| `support.first_response_recorded` | 4.A.6 | SLA (MET), Reports (TTFR) |
| `support.status_changed` | 4.A.7, 4.E | Notifications, SLA pause/resume, Audit |
| `support.sla_breach_warning` | 4.D.1 | Notifications (агент + lead) |
| `support.sla_breached` | 4.D.2 | Notifications (**escalation → lead**), Reports (breach rate), Audit |
| `support.resolved` | 4.A.8 | Notifications (requester), CSAT request, Reports (TTR) |
| `support.csat_requested` | 4.A.8 | Notifications (requester) |
| `support.csat_submitted` | 4.A.10 | Reports/Analytics (CSAT avg), Audit |
| `support.closed` | 4.A.9 / 4.F | Notifications, Reports, Audit |
| `support.reopened` | 4.E.2 | Notifications (агент), Audit |

> **Payload minimal:** `{event, company_id, ticket_id, ticket_type, actor_id|system, request_id, occurred_at, data:{…}}` — **бе** матни паём, PII-и барзиёд ва **бе** контенти internal note. Recipient-и Customer танҳо event-и PUBLIC мегирад (§9 support.md).

---

## 10. Validation (Санҷишҳо)

Санҷишҳои пурра → [../03-domains/support.md](../03-domains/support.md) §11; кодҳои хато → [../06-api/errors.md](../06-api/errors.md). Асосӣ дар ҷараён:

- **Requester xor (INV-SUP-1):** `CUSTOMER` ⟹ `requester_customer_id` set, `requester_user_id` null; акс — `INTERNAL`. Вайронӣ → `requester_mismatch`. `ticket_type` immutable → `ticket_type_immutable`.
- **Portal access (BR-SUP-03):** Customer-и фаъоли ҳамон `company_id`; вагарна `customer_portal_inactive`.
- **Category ↔ type (BR-SUP-05):** `category.applies_to` мувофиқ бо `ticket_type`; вагарна `category_not_allowed`.
- **Контексти худ:** ҳар `context.*` (booking/contract/payment/unit) ба ҳамон `company_id`; агар `CUSTOMER`, объект ба ҳамон Client/Customer (пешгирии контексти бегона).
- **Visibility guard:** `visibility=INTERNAL` фақат бо `support.internal_note`; Customer/portal INTERNAL → `internal_note_forbidden`.
- **Reopen:** `status ∈ {RESOLVED,CLOSED}` ва дар window; вагарна `ticket_not_reopenable`.
- **CSAT:** `status ∈ {RESOLVED,CLOSED}`, requester=actor, `score ∈ 1..5`; вагарна `csat_not_allowed` (INV-SUP-4).
- **Close/Cancel:** `close_reason` **required** (`SOLVED|DUPLICATE|NO_RESPONSE|NOT_APPLICABLE|SPAM|WITHDRAWN`).
- **Attachment:** андоза ≤ `max_attachment_mb` (пешфарз 10, A-SUP-3) → `attachment_too_large`; mime ∈ allowlist → `attachment_type_not_allowed`.
- **Locking:** `row_version` mismatch → `409 optimistic_lock_conflict`; такрори Idempotency-Key бо body-и дигар → `409 idempotency_key_conflict`.

---

## 11. Edge cases (Ҳолатҳои канорӣ)

Рӯйхати муфассал → [../03-domains/support.md](../03-domains/support.md) §12. Муҳимтарин дар ҷараён:

- **Агент internal note-ро тасодуфан public фиристод** — server default `PUBLIC` барои reply, `INTERNAL` танҳо возеҳан; UI бояд visibility-ро равшан фарқ кунад (ранг/тамға). Leak = CRITICAL (§12).
- **Requester баъди RESOLVED ҷавоб дод** — reopen (§4.E) агар window; вагарна тикети нав.
- **SLA breach ҳангоми PENDING** — агар `pause_on_pending=true`, clock истода, breach ба ҳисоб намеравад; агар policy pause-ро хомӯш кунад → breach эҳтимол → escalation.
- **Priority дар мобайн URGENT шуд** — `resolution_due_at` бо policy-и нав аз нав ҳисоб (аз `now` ё `created_at`? — **O-SUP-4**); event `status_changed`/warning.
- **Customer portal access бекор шуд (Client BLOCKED/ARCHIVED)** — тикети кушода мемонад; Customer login-и read-only; агент кор идома медиҳад ([../03-domains/customer-portal.md](../03-domains/clients.md)).
- **Auto-close ва requester reply race** — reply пеш аз auto-close → `OPEN` мемонад; sweep idempotent (§4.F.2).
- **CSAT такрорӣ** — як пурсиши фаъол per resolution cycle; такрор → update-и ҳамон сабт ё `csat_not_allowed`; reopen → пурсиши нав.
- **Тикети INTERNAL data-correction** — ҳал = ислоҳ дар домени дигар бо сторно/audit; тикет линк ба `request_id`-и амал; худаш ислоҳ намекунад (BR-SUP-12).

---

## 12. Failure scenarios & rollback (Хатогиҳо ва роллбэк)

| Ҳолат | Рафтор | Коҳиш / rollback |
|---|---|---|
| Object storage (замима) дастнорас | тикет/паём сабт мешавад, замима нопурра | upload retry (Celery); "баъдтар бор кунед"; паём бе файл идома (транзаксия rollback намешавад аз болои паём) |
| Event bus нафиристод (`ticket_created`) | DB commit шуд, routing/notif дер | **outbox pattern** + relay retry (eventual); reconcile job |
| Celery worker хобид (SLA sweep) | breach/warning/auto-close дер қайд | Beat scan **idempotent** — баъди барқарорӣ ҳолати ҷориро мегирад; ҳеҷ дубли notification |
| Ду reply/status ҳамзамон | яке `409 optimistic_lock_conflict` | `row_version` (INV-SUP-6), refetch + retry-и клиент |
| **Internal note leak ба Customer** | **CRITICAL** — маълумоти дохилӣ | portal query **ҳамеша** `visibility=PUBLIC` (default-safe); тести махсус §17 support.md |
| **Cross-tenant тикет/замима** | **CRITICAL** | tenant-scoped base manager + `file.company_id==ctx` **пеш аз** signing; 404 |
| CSAT notification (sms/email) нафиристод | тикет resolved, CSAT дар portal in-app мемонад | канали fallback (in_app), resend |
| Signed URL leak | дастрасии кӯтоҳмуддат | TTL кӯтоҳ (≈5 дақ), authz пеш аз signing, як-объектӣ |
| Idempotency-Key store дастнорас | эҳтимоли дубли create/reply | клиент retry бо ҳамон key баъди барқарорӣ; unique constraint (`company_id, ticket_number`) як хатти дифоъ |

**Rollback-и амал:** тикет **hard-delete** намешавад (BR-SUP-10); бекор = `CANCELLED` бо `close_reason`; ислоҳи хатои маълумот дар домени дигар = **сторно/reversal + audit**, НЕ таҳрири беному-нишон (ledger-like, ADR-0005-и Money барои амалҳои молиявии алоқаманд).

---

## 13. Audit (Аудит)

Append-only `audit_log` (immutable, ledger-like). Пурра → [../03-domains/support.md](../03-domains/support.md) §15. Дар ин workflow ҳатман сабт мешаванд:

- **Амалҳо:** create, assign/reassign, status change (open/pending/hold/resolve/close/cancel), priority change, reopen, message add (**бо флаги `visibility` PUBLIC/INTERNAL**), attachment add, CSAT submit, **SLA breach** (`source=system`).
- **Fields:** `actor` (User; ё `customer:<id>` барои portal; ё `system` барои Celery), `company`, `branch`, `role`, `action`, `entity_type` (`SupportTicket`/`SupportMessage`), `entity_id`, `old`, `new`, `reason` (`close_reason`/reopen reason), `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Close/Cancel** ҳатман `close_reason`; **reopen** сабаб (тавсия); **SLA breach** `actor=null, source=system`.
- **Internal note** дар audit бо `visibility=INTERNAL` — то намоён бошад кӣ ва кай эзоҳи дохилӣ навишт (масъулиятпазирӣ).

---

## 14. Acceptance criteria (Меъёрҳои қабул)

- [ ] Тикети `CUSTOMER` (Portal, T1) ва `INTERNAL` (help-desk, T2) end-to-end сохта, routing ва assign мешавад; xor (INV-SUP-1) риоя; `ticket_type` immutable.
- [ ] Lifecycle `NEW→OPEN→PENDING/ON_HOLD→RESOLVED→CLOSED` + reopen (дар window) + cancel кор мекунад; гузаришҳои манъ блок.
- [ ] **SLA:** `first_response_due_at`/`resolution_due_at` дар soатҳои корӣ ҳисоб; **pause** дар `PENDING`/`ON_HOLD` ва **resume** дуруст; first-response фақат аз **AGENT** reply (BR-SUP-07).
- [ ] **Escalation:** Celery Beat breach sweep → `sla_*_state=BREACHED` + `support.sla_breached` → notification-и **escalation** ба lead; warning дар остона; sweep **idempotent**.
- [ ] **Auto-close:** `RESOLVED` баъди `auto_close_days` → `CLOSED` (system); reply пеш аз auto-close → `OPEN` мемонад (race guard).
- [ ] **CSAT:** 1–5 + эзоҳ танҳо баъди `RESOLVED`/`CLOSED`, танҳо requester; reopen → пурсиши нав; `csat_score` ба Reports.
- [ ] **Customer Portal:** сохтан/дидан/reply/CSAT-и **фақат own**; тикети бегона → **404**; паёми `INTERNAL` ҳеҷ гоҳ намоён нест (тест сабз).
- [ ] **Idempotency-Key** (create/reply/status/assign/reopen/csat) → як натиҷа; **optimistic lock** (`row_version`) → `409` ҳангоми race.
- [ ] Ҳар амали муҳим (аз ҷумла SLA breach-и system) дар `audit_log` бо actor/old/new/reason/request_id + флаги visibility барои note.
- [ ] Ягон query cross-tenant тикет/паём/замима бармегардонад **НЕ** (тест сабз, CRITICAL).
- [ ] Event-ҳо (§9) тавассути **outbox** баъди COMMIT фиристода мешаванд; payload бе PII-и барзиёд ва бе internal note.

---

## 15. Open questions (ин workflow)

Пурра → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) (O-SUP-1..7). Марбут ба ҷараён:
- **O-SUP-4** — ҳангоми priority change, `resolution_due_at` аз `now` ё `created_at` аз нав ҳисоб шавад?
- **O-SUP-5** — team routing-и MVP лозим ё танҳо assign-и мустақим ба агент?
- **O-SUP-7** — канали CSAT reminder (in_app vs sms) ва оё NPS-и ҷудогона?
- **Escalation policy** — оё auto-reassign/auto-raise-priority ҳамчун config фаъол шавад ё танҳо notify-only (§4.D)?
