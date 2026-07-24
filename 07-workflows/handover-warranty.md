# Workflow — Handover & Warranty (супоридани калид + кафолат)

> **Навъи ҳуҷҷат:** Workflow (сенарияи амалиётӣ, end-to-end). Ин ҳуҷҷат раванди **супоридани Unit ба харидор** (акти қабул-супурдан / акт приёма-передачи), **checklist-и бозрасӣ**, **defect-list (нақс/недоделки)**, **супоридани калид (передача ключей)**, сипас **дархости кафолат (гарантийная заявка)** ва пайванди онҳоро бо **Contract** ва **Customer Portal** қадам-ба-қадам тасвир мекунад — аз trigger то terminal state.
>
> **Марҳила:** домени пурраи Handover/Warranty = **Operations (Later)**; дар **Core/MVP** танҳо **linkage** аз [Contract](../03-domains/contracts.md) (майдонҳои `planned_handover_date`, `handover_act_id`) мавҷуд аст. Ин workflow сохтори пурраи Operations-ро муайян мекунад, то Core FK/event-ҳои дурустро эҷод кунад.
>
> Манбаи ҳақиқати домен (data model, enums, business rules) → [../03-domains/contracts.md](../03-domains/contracts.md) (§13 Handover linkage) ва домени ояндаи `03-domains/handover.md` (Operations). Ин ҷо **такрор намешавад** — линк карда мешавад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (акт приёма-передачи), (недоделки), (гарантийная заявка), (передача ключей).

Ҳуҷҷатҳои алоқаманд:
- Contract (source of truth, linkage) → [../03-domains/contracts.md](../03-domains/contracts.md) · Properties/Unit → [../03-domains/properties.md](../03-domains/properties.md) · Clients → [../03-domains/clients.md](../03-domains/clients.md) · Payments → [../03-domains/payments.md](../03-domains/payments.md) · Documents → [../03-domains/documents.md](../03-domains/documents.md) · Support (тикет) → [../03-domains/support.md](../03-domains/support.md) · Tasks/Daily reports → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md) · Contractors → [../03-domains/contractors.md](../03-domains/contractors.md)
- Contract lifecycle workflow (upstream) → [./lead-to-sale.md](./lead-to-sale.md) · Payment processing → [./payment-processing.md](./payment-processing.md) · Project progress → [./project-progress.md](./project-progress.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · Concurrency → [../06-api/concurrency.md](../06-api/concurrency.md)
- Event architecture (outbox) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · File storage → [../04-architecture/file-storage.md](../04-architecture/file-storage.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · ADRs → [../14-decisions/](../14-decisions/)

**Диаграммаи ду ҳолат (state machines):** HandoverAct (§5.1) ва WarrantyRequest (§5.2) — mermaid inline; артефактҳои алоҳида → `./diagrams/handover-state.mmd`, `./diagrams/warranty-state.mmd` (Open, §14).

---

## 1. Actors

| Actor | Роль дар workflow | Амалҳои асосӣ |
|---|---|---|
| **Sales manager** (менеҷери фурӯш) | оғози handover пас аз шартҳои Contract | schedule, дидан, огоҳкунии Customer (scope: own/branch) |
| **Handover engineer / Foreman** (муҳандиси қабул / прораб) | бозрасии физикии Unit + пуркунии checklist | inspection, defect qayd, re-inspect, sign (тарафи ширкат) |
| **Construction / Site manager** | масъули ислоҳи нақс (недоделки) | assign defect, тасдиқи ислоҳ (→ [../03-domains/construction.md](../03-domains/construction.md), [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md)) |
| **Customer** (харидор, portal) | тарафи қабулкунандаи калид | тасдиқи сана, иштирок дар бозрасӣ, имзо, submit warranty request |
| **Sales head / Branch manager** | назорат, override сана | view (branch), reschedule, cancel |
| **Legal / Company admin** | шакли акт (template), давраи кафолат, реквизит | template.manage, warranty policy config |
| **Warranty coordinator** (ҳамоҳангсози кафолат) | коркарди дархостҳои кафолат | triage, assign, resolve, reject, close |
| **Contractor / Subcontractor** (пудратчӣ) | иҷрокунандаи ислоҳи кафолатӣ | дидани assignment, ворид кардани натиҷа (→ [../03-domains/contractors.md](../03-domains/contractors.md)) |
| **System — Celery Beat** | автоматизатсия | warranty expiry sweep, SLA reminder, no-show reminder, auto-close |

Rollҳо ва scope → [../02-product/user-roles.md](../02-product/user-roles.md). Segregation: имзокунандаи тарафи ширкат ≠ Customer; тасдиқи ислоҳи нақс ≠ шахси эҷодкунандаи нақс (тавсия).

---

## 2. Trigger

| # | Trigger | Оғозгар | Нуқтаи вуруд |
|---|---|---|---|
| T-1 | Contract ба ҳолати шарти handover расид (пардохти пурра ва/ё milestone «супоридани калид») | Sales manager / System | `POST /api/v1/handovers` (create act draft) |
| T-2 | Building/Block ба commissioning расид (санади қабули давлатӣ) — handover-и оммавӣ | Construction / System | bulk create аз unit-list |
| T-3 | Менеҷер санаи бозрасиро таъин мекунад | Sales manager | `POST /api/v1/handovers/{id}/schedule` |
| T-4 | Customer санаро аз portal тасдиқ/дархости тағйир мекунад | Customer | `POST /api/v1/handovers/{id}/confirm-slot` (portal) |
| T-5 | Ду тараф санади акт-ро имзо мекунанд | Engineer + Customer | `POST /api/v1/handovers/{id}/sign` |
| T-6 | Customer пас аз супоридан нақс/муаммо ошкор мекунад | Customer | `POST /api/v1/warranty-requests` (portal) |
| T-7 | Celery Beat: SLA/warranty-expiry/no-show sweep | System | Beat tasks (§11) |

Асоси workflow = **T-1 → T-5** (handover) ва **T-6** (warranty). Handover **downstream**-и Contract (`active`) ва **upstream**-и `Contract.completed` + `Sale` мебошад (→ [../03-domains/contracts.md](../03-domains/contracts.md#13-handover-linkage-пайванди-супоридани-калид)).

---

## 3. Preconditions

**Барои HandoverAct (T-1):**
- **Auth & tenant:** корбар authenticated; `company_id` context; tenant middleware фаъол (→ [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).
- **Permission:** `handover.create` бо scope-и мувофиқ (branch/project) — → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **Contract:** `contract_id` ба ҳамон `company_id`, `status='active'` (ё `signed` вобаста ба сиёсат — Assumption **A-HND-1**), `handover_act_id IS NULL` (single-active handover per Contract, INV-HND-1).
- **Unit:** `unit.status='contracted'` (ба ин Contract); бино/лоиҳа ба commissioning расида (Assumption **A-HND-2**).
- **Payment gate:** шарти пардохт тибқи `contract_type` — барои `sale` пардохти пурра ё тибқи қоида (BR-CTR-11, → [../03-domains/payments.md](../03-domains/payments.md)); барои `installment` метавонад handover пеш аз пардохти пурра иҷозат бошад (Assumption **A-HND-3**, config `allow_handover_before_full_payment`).
- **Checklist template:** template-и checklist-и фаъол барои навъи Unit мавҷуд (§4.B).

**Барои WarrantyRequest (T-6):**
- HandoverAct-и марбут `SIGNED`/`COMPLETED`; `warranty_until >= now` (давраи кафолат кушода, §6.2).
- Customer authenticated (phone+OTP, portal) ва Client = buyer party-и ҳамон Contract.

---

## 4. Steps (numbered)

### 4.A — Сохтани HandoverAct (T-1)

1. **API.** Менеҷер `POST /api/v1/handovers` бо header `Idempotency-Key: <uuid>` ва body (`contract_id`, ихтиёрӣ `checklist_template_id`, `notes`).
2. **Idempotency guard.** Санҷиши key дар idempotency store — retry бо ҳамон key+payload → ҳамон response (акти дубора сохта НАМЕшавад). Ниг. §11.
3. **AuthZ + tenant scope.** `handover.create` + scope; ҳама query tenant-scoped.
4. **Guard-ҳо (INV-HND-1).** `Contract.status='active'`, `handover_act_id IS NULL`; вагарна `handover.already_exists` (**409**) ё `contract.not_active` (**422**).
5. **INSERT.** `HandoverAct{status='DRAFT', row_version=1, planned_date = Contract.planned_handover_date}`; snapshot-и Unit/Client минималӣ (код, адрес, buyer) барои акт.
6. **Checklist инстансиатсия.** Аз `checklist_template` сатрҳои `HandoverChecklistItem` (status `PENDING`) сохта мешавад (§4.B).
7. **Outbox emit** `handover.created` (ҳамон tx). Contract дар ин ҷо **бевосита тағйир НАМЕёбад** (cross-domain танҳо тавассути event; dependency rule → [../DECISIONS.md](../DECISIONS.md)).
8. **Response `201`** `{id, status:'DRAFT', planned_date, checklist_item_count, row_version:1}`.

### 4.B — Checklist (чек-лист қабул)

1. **Template** (`HandoverChecklistTemplate`) аз тарафи Admin/Legal танзим — рӯйхати банди бозрасӣ бо `category` (electrical, plumbing, finishing, doors_windows, heating, meters, keys…), `severity_default`, `is_blocking`.
2. Ҳангоми бозрасӣ (§4.C) муҳандис ҳар банди checklist-ро баҳо медиҳад: `OK` | `DEFECT` | `NA`; барои `DEFECT` — тавсиф + severity (`minor`|`major`|`critical`) + акс (фото-и нақс → [../04-architecture/file-storage.md](../04-architecture/file-storage.md), private bucket).
3. Ҳар банди `DEFECT` як сатри `HandoverDefect` (defect-list / недоделки) месозад бо status (§5.3).
4. **Blocking rule:** акт наметавонад `READY_TO_SIGN` шавад, агар банди `is_blocking=true` ё `severity='critical'` нақс кушода бошад (§8, BR-HND-04).

### 4.C — Бозрасӣ ва reschedule (T-3, T-4)

1. **Schedule.** Менеҷер `POST /handovers/{id}/schedule {planned_date, slot}` → `SCHEDULED`; event `handover.scheduled` → Notification ба Customer (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).
2. **Customer confirm-slot** (portal, T-4): тасдиқ ё дархости тағйир (`request_reschedule` бо санаи пешниҳодӣ). Ҳар reschedule `reschedule_count++`, event `handover.rescheduled`.
3. **Start inspection.** Муҳандис дар макон `POST /handovers/{id}/start-inspection` → `INSPECTION`; checklist пур мешавад (§4.B).
4. **Натиҷаи бозрасӣ:**
   - Ягон нақси blocking нест → `READY_TO_SIGN`.
   - Нақси blocking ҳаст → `DEFECTS_PENDING`; defect-list ба Construction/Tasks assign (→ [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md)); Customer акт имзо намекунад.

### 4.D — Ислоҳи нақс ва re-inspection

1. Construction нақсҳоро ислоҳ мекунад; ҳар `HandoverDefect` `OPEN → IN_PROGRESS → FIXED`.
2. Муҳандис re-inspect: `POST /handovers/{id}/re-inspect` → нақсҳои `FIXED` → `VERIFIED` ё бозгашт ба `OPEN` (агар ислоҳ қобил нест).
3. Вақте ҳама нақси blocking `VERIFIED`/`WAIVED` → акт `DEFECTS_PENDING → READY_TO_SIGN`.

### 4.E — Имзо ва супоридани калид (T-5)

1. **Sign.** `POST /handovers/{id}/sign` бо `If-Match: <row_version>` + Idempotency-Key. Ду имзо лозим: **тарафи ширкат** (engineer/head) ва **Customer** (portal signature ё scan-и wet-ink → [../03-domains/documents.md](../03-domains/documents.md)).
2. **Двухфазагӣ:** имзои аввал → `sign_company_at`/`sign_customer_at` set; вақте ҳар ду set → `SIGNED`.
3. **Супоридани калид (передача ключей):** ҳангоми имзо `keys_handed=true`, `key_set_count`, ихтиёрӣ `key_receipt_no`; акс/расид имзои Customer.
4. **Акт-и PDF** (акт приёма-передачи) render (Celery) + `sha256_hash` → `HandoverDocument` (private bucket, signed URL). QR/verify ихтиёрӣ (мисли Contract §10).
5. **Warranty оғоз.** `warranty_start = sign_date`, `warranty_until = warranty_start + warranty_months` (config per project/contract_type, §6.2).
6. **Outbox emit** `handover.signed` → сипас (агар шартҳо иҷро) `handover.completed`.

### 4.F — Completion & linkage ба Contract/Sale (downstream)

1. Event `handover.completed` → **Contract** consumer: агар (пардохти пурра иҷро) → `Contract.status='active' → 'completed'`, `handover_act_id` set, create **Sale**, Unit `contracted → sold` (BR-CTR-11 → [../03-domains/contracts.md](../03-domains/contracts.md#134-cancellation--termination-эффектҳо)).
2. Агар пардохт ҳанӯз пурра нест (`installment`, A-HND-3) → Contract `active` мемонад, вале `handover_act_id` set + Unit метавонад `sold` ё `handed_over` шавад (Open Question **O-HND-2**: ҳолати Unit «фурӯхта вале нопардохт»).
3. Customer Portal акт-и имзошуда + давраи кафолатро мебинад (→ Customer Portal).

### 4.G — Warranty request (T-6)

1. **Submit.** Customer (portal) `POST /api/v1/warranty-requests` бо `Idempotency-Key` ва body (`handover_act_id` ё `contract_id`, `category`, `description`, `photos[]`, ихтиёрӣ `preferred_slot`).
2. **Guard.** `warranty_until >= now` (вагарна `warranty.period_expired`, **422**); Client = buyer; category ∈ enum.
3. **INSERT** `WarrantyRequest{status='NEW', request_no (per company), sla_due_at = now + sla_by_severity}`; event `warranty.request.created` → Notification ба coordinator.
4. **Triage.** Coordinator `POST /warranty-requests/{id}/triage {severity, is_covered}` → `TRIAGED` (ё `REJECTED` агар берун аз кафолат — масалан зарари корбар, бо `reject_reason` ҳатмӣ).
5. **Assign & fix.** `assign` ба Contractor/Construction → `IN_PROGRESS`; иҷрокунанда натиҷа + акс ворид мекунад (→ [../03-domains/contractors.md](../03-domains/contractors.md), [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md)).
6. **Resolve.** `resolve` → `RESOLVED`; Customer тасдиқ (`confirm`) → `CLOSED`, ё эътироз (`reopen`) → `REOPENED` (§5.2).
7. **Auto-close.** Агар Customer дар X рӯз тасдиқ накунад → Celery `RESOLVED → CLOSED` (auto, config, §11).

> **Пайванди Support:** WarrantyRequest метавонад ҳамчун навъи махсуси тикет дар домени [Support](../03-domains/support.md) татбиқ шавад ё entity-и алоҳида; интихоб → Open Question **O-HND-3**. Ин workflow онро entity-и мустақил бо reference ба Support/SLA меҳисобад.

---

## 5. States

### 5.1 HandoverAct — state table (source of truth → [../05-data/status-transitions.md](../05-data/status-transitions.md))

```
HandoverStatus = DRAFT | SCHEDULED | INSPECTION | DEFECTS_PENDING
               | READY_TO_SIGN | SIGNED | COMPLETED | CANCELLED
Terminal = { COMPLETED, CANCELLED }
```

| # | Аз | Ба | Trigger | Guard (кӯтоҳ) | Event |
|---|---|---|---|---|---|
| H1 | (нав) | `DRAFT` | create | Contract active; INV-HND-1 | `handover.created` |
| H2 | `DRAFT` | `SCHEDULED` | schedule | `planned_date`; permission | `handover.scheduled` |
| H3 | `SCHEDULED` | `SCHEDULED` | reschedule | `reschedule_count < max` (BR-HND-05) | `handover.rescheduled` |
| H4 | `SCHEDULED` | `INSPECTION` | start-inspection | санаи бозрасӣ расид | `handover.inspection_started` |
| H5 | `INSPECTION` | `READY_TO_SIGN` | complete inspection (бе blocking) | ягон blocking defect нест | `handover.ready` |
| H6 | `INSPECTION` | `DEFECTS_PENDING` | complete inspection (blocking) | ≥1 blocking defect | `handover.defects_found` |
| H7 | `DEFECTS_PENDING` | `READY_TO_SIGN` | re-inspect | ҳама blocking `VERIFIED`/`WAIVED` | `handover.ready` |
| H8 | `READY_TO_SIGN` | `SIGNED` | sign (ҳар ду тараф) | `sign_company_at` ∧ `sign_customer_at` | `handover.signed` |
| H9 | `SIGNED` | `COMPLETED` | completion | payment gate (BR-CTR-11 ё A-HND-3) | `handover.completed` |
| H10 | `DRAFT`/`SCHEDULED`/`INSPECTION`/`DEFECTS_PENDING`/`READY_TO_SIGN` | `CANCELLED` | cancel | `cancel_reason` ҳатмӣ | `handover.cancelled` |

**Гузаришҳои МАНЪ:** terminal → ҳеҷ; `SIGNED → CANCELLED` манъ (баъди имзо танҳо тавассути Contract termination / amendment → [../03-domains/contracts.md](../03-domains/contracts.md)); `DRAFT → SIGNED` манъ (бояд бозрасӣ гузарад); ба қафо аз `SIGNED` манъ.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: create (аз Contract)
    DRAFT --> SCHEDULED: schedule
    DRAFT --> CANCELLED: cancel
    SCHEDULED --> SCHEDULED: reschedule (≤ лимит)
    SCHEDULED --> INSPECTION: start-inspection
    SCHEDULED --> CANCELLED: cancel
    INSPECTION --> READY_TO_SIGN: бе blocking defect
    INSPECTION --> DEFECTS_PENDING: blocking defect
    INSPECTION --> CANCELLED: cancel
    DEFECTS_PENDING --> READY_TO_SIGN: re-inspect (verified)
    DEFECTS_PENDING --> CANCELLED: cancel
    READY_TO_SIGN --> SIGNED: sign (ширкат + Customer)
    READY_TO_SIGN --> CANCELLED: cancel
    SIGNED --> COMPLETED: payment gate OK
    COMPLETED --> [*]
    CANCELLED --> [*]
```

### 5.2 WarrantyRequest — state table

```
WarrantyStatus = NEW | TRIAGED | IN_PROGRESS | RESOLVED
               | CLOSED | REJECTED | REOPENED
Terminal = { CLOSED, REJECTED }
```

| # | Аз | Ба | Trigger | Guard | Event |
|---|---|---|---|---|---|
| W1 | (нав) | `NEW` | submit (Customer) | warranty кушода | `warranty.request.created` |
| W2 | `NEW` | `TRIAGED` | triage (covered) | severity set | `warranty.request.triaged` |
| W3 | `NEW`/`TRIAGED` | `REJECTED` | reject (not covered) | `reject_reason` ҳатмӣ | `warranty.request.rejected` |
| W4 | `TRIAGED` | `IN_PROGRESS` | assign + start | assignee set | `warranty.request.in_progress` |
| W5 | `IN_PROGRESS` | `RESOLVED` | resolve | resolution note | `warranty.request.resolved` |
| W6 | `RESOLVED` | `CLOSED` | Customer confirm / auto-close | — | `warranty.request.closed` |
| W7 | `RESOLVED` | `REOPENED` | Customer эътироз | дар давра; `reopen_count < max` | `warranty.request.reopened` |
| W8 | `REOPENED` | `IN_PROGRESS` | re-assign | — | `warranty.request.in_progress` |

**Манъ:** terminal → ҳеҷ; reopen танҳо агар `warranty_until >= now` ва `reopen_count < max` (BR-HND-08); `REJECTED → *` манъ (Customer акти нав месозад).

```mermaid
stateDiagram-v2
    [*] --> NEW: submit (portal)
    NEW --> TRIAGED: triage (covered)
    NEW --> REJECTED: reject (not covered)
    TRIAGED --> REJECTED: reject
    TRIAGED --> IN_PROGRESS: assign
    IN_PROGRESS --> RESOLVED: resolve
    RESOLVED --> CLOSED: confirm / auto-close
    RESOLVED --> REOPENED: Customer эътироз
    REOPENED --> IN_PROGRESS: re-assign
    CLOSED --> [*]
    REJECTED --> [*]
```

### 5.3 HandoverDefect (недоделки) — sub-states

```
DefectStatus = OPEN | IN_PROGRESS | FIXED | VERIFIED | WAIVED | REJECTED
```
`OPEN → IN_PROGRESS → FIXED → VERIFIED` (муҳандис тасдиқ) ё `FIXED → OPEN` (re-inspect ноком). `WAIVED` = Customer сарфи назар кард (бо ризоияти хаттӣ); `REJECTED` = нақс воқеӣ нест. Танҳо `VERIFIED`/`WAIVED`/`REJECTED` (яъне нақси blocking-и кушода нест) иҷозати `READY_TO_SIGN` медиҳанд.

---

## 6. Data model (кӯтоҳ — source of truth → [../05-data/entity-catalog.md](../05-data/entity-catalog.md))

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id UUID FK→Company NOT NULL` + `created_at/updated_at`. Money = Decimal, currency-aware. Optimistic lock = `row_version`. Домени пурра = Operations (Later).

### 6.1 Entity-ҳои асосӣ

| Entity | Майдонҳои калидӣ |
|---|---|
| `HandoverAct` | `id, company_id, branch_id, contract_id (FK, unique-active), unit_id, client_id, status, planned_date, slot, reschedule_count, sign_company_at, sign_company_by, sign_customer_at, keys_handed(bool), key_set_count, key_receipt_no, warranty_start, warranty_until, document_id (FK→HandoverDocument), cancel_reason, row_version` |
| `HandoverChecklistTemplate` | `id, company_id, code, name(TJ/RU), unit_type, is_active` |
| `HandoverChecklistItem` (template line) | `template_id, category, title, is_blocking(bool), severity_default, order` |
| `HandoverChecklistResult` (per act) | `handover_id, item_ref, result(OK|DEFECT|NA), note, photo_file_ids[]` |
| `HandoverDefect` (недоделки) | `id, handover_id, checklist_result_id, category, severity(minor|major|critical), is_blocking, status(§5.3), assignee_id, fixed_at, verified_by, photo_file_ids[]` |
| `HandoverDocument` | `id, handover_id, kind(act|keys_receipt|defect_list), file_id (private bucket), sha256_hash, verify_token, generated_at` |
| `WarrantyRequest` | `id, company_id, request_no, handover_id, contract_id, unit_id, client_id, category, severity, description, status(§5.2), is_covered, reject_reason, sla_due_at, assignee_id, resolution_note, reopen_count, photo_file_ids[], row_version` |
| `WarrantyPolicy` (config) | `company_id, scope(project/contract_type), warranty_months, sla_hours_by_severity{critical,major,minor}, auto_close_days` |

### 6.2 Warranty period (давраи кафолат)

- `warranty_start = HandoverAct.sign_date`; `warranty_until = warranty_start + WarrantyPolicy.warranty_months`.
- Пешфарзи маъмул: 12–24 моҳ (Assumption **A-HND-4**; қонунан TJ тасдиқ лозим — Open Question **O-HND-1**).
- Пас аз `warranty_until` дархости нав манъ (`warranty.period_expired`); дархостҳои кушода дар давра боқӣ мемонанд.

### 6.3 Индексҳо (пешниҳод)

- `HandoverAct`: `(company_id, status)`, `(company_id, contract_id) WHERE status NOT IN ('CANCELLED')` **unique** (INV-HND-1), `(company_id, planned_date) WHERE status IN ('SCHEDULED')`.
- `WarrantyRequest`: `(company_id, status)`, `(company_id, sla_due_at) WHERE status IN ('NEW','TRIAGED','IN_PROGRESS')`, `(company_id, warranty_until)`.

---

## 6bis. Business rules (калидӣ)

> Reference → [../02-product/business-rules.md](../02-product/business-rules.md); Invariants → [../05-data/invariants.md](../05-data/invariants.md).

- **BR-HND-01.** Ҳар Contract-и `active` **як HandoverAct-и фаъол** дорад (INV-HND-1); дубора = манъ.
- **BR-HND-02.** HandoverAct танҳо аз Contract-и `active` (ё `signed`, A-HND-1) сохта мешавад — на аз Booking, на мустақим.
- **BR-HND-03.** Имзо талаб мекунад **ҳар ду тараф** (ширкат + Customer); як тараф → `READY_TO_SIGN` мемонад.
- **BR-HND-04.** Акт `READY_TO_SIGN` намешавад, агар нақси **blocking** ё `critical`-и кушода бошад (§4.B).
- **BR-HND-05.** `reschedule_count <= max_reschedule` (config, A-HND-5); зиёдтар → `handover.reschedule_limit`.
- **BR-HND-06.** `handover.completed` танҳо баъди `SIGNED` **ва** payment gate (BR-CTR-11 ё A-HND-3).
- **BR-HND-07.** WarrantyRequest танҳо агар `warranty_until >= now` ва Client = buyer party.
- **BR-HND-08.** `reopen_count <= max_reopen` ва дар давраи кафолат; вагарна дархости нав.
- **BR-HND-09.** Ислоҳ/бекоркунӣ = event/service ба Contract/Payments, **на** тағйири мустақими онҳо (dependency rule).

---

## 7. Permissions

Permission = `"domain.action"`, RBAC + scope. Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission | Қадам | Scope-и маъмул |
|---|---|---|
| `handover.view` | list/card | own / branch / project / company |
| `handover.create` | 4.A | branch / project |
| `handover.schedule` | 4.C | branch |
| `handover.inspect` | 4.B/4.C/4.D | branch (engineer) |
| `handover.sign` | 4.E (тарафи ширкат) | branch (engineer/head) |
| `handover.cancel` | H10 | branch (head) |
| `handover.template.manage` | checklist template | company (Admin) |
| `warranty.view` | дархостҳо | own / branch / company |
| `warranty.triage` | 4.G.4 | branch (coordinator) |
| `warranty.assign` | 4.G.5 | branch |
| `warranty.resolve` | 4.G.6 | branch / contractor |
| `warranty.policy.manage` | config давра/SLA | company (Admin) |

**Customer (portal):** `handover.view` (own) + confirm-slot + sign (тарафи Customer) + `warranty.create`/`warranty.view` (own) — тавассути [Customer Portal](../02-product/user-roles.md); ҳеҷ дастрасӣ ба акти дигар Client. Cross-tenant = **CRITICAL** манъ.

---

## 8. Validation

Error codes → [../06-api/errors.md](../06-api/errors.md):

- `contract_id` → ҳамон `company_id`, `status='active'` (A-HND-1), `handover_act_id IS NULL`; вагарна `contract.not_active` / `handover.already_exists` (**409**).
- **Sign guard:** акт `READY_TO_SIGN`; ягон blocking defect кушода нест (`handover.blocking_defects_open`, **422**); ҳар ду signature пеш аз `SIGNED`.
- **Completion guard:** payment gate — барои `sale` пардохти пурра (аз [../03-domains/payments.md](../03-domains/payments.md)); вагарна `handover.payment_incomplete` (агар config талаб кунад).
- **Reschedule:** `reschedule_count < max`; вагарна `handover.reschedule_limit`.
- **Keys:** агар `keys_handed=true` → `key_set_count >= 1`.
- **WarrantyRequest:** `warranty_until >= now` (`warranty.period_expired`, **422**); `category ∈ enum`; `description` ≥ min length; ≤ N фото.
- **Reject warranty:** `reject_reason` ҳатмӣ.
- `If-Match`/`row_version` mismatch дар sign/schedule/resolve → **409** `optimistic_lock_conflict`.
- Фото/файл → private bucket, authorization ПЕШ аз signed URL (→ [../04-architecture/file-storage.md](../04-architecture/file-storage.md)).

---

## 9. Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E-1 | **Customer дар санаи бозрасӣ ҳозир нашуд (no-show)** | reschedule (BR-HND-05); Beat reminder; баъди max → escalation ба head, акт `SCHEDULED` мемонад |
| E-2 | **Ду менеҷер ҳамзамон акт барои як Contract месозанд** | `SELECT FOR UPDATE` Contract + unique index INV-HND-1 → яке `201`, дигаре `409 handover.already_exists` |
| E-3 | **Retry-и шабака ҳангоми create/sign/warranty** | ҳамон Idempotency-Key → ҳамон натиҷа, дубора сохта НАМЕшавад |
| E-4 | **Имзо шуд, вале пардохт нопурра (installment)** | акт `SIGNED`; `handover.completed` то payment gate таъхир; Contract `active` мемонад (A-HND-3, O-HND-2) |
| E-5 | **Нақси blocking пас аз имзо ошкор** | акт баъди `SIGNED` тағйирнопазир → Customer тавассути **WarrantyRequest** (4.G), на бозгашти акт |
| E-6 | **Warranty request баъди `warranty_until`** | `warranty.period_expired`; агар дар давра submit шуда буд → коркард идома |
| E-7 | **Customer resolved-ро тасдиқ намекунад** | auto-close баъди `auto_close_days` (Beat); реопен то он вақт имконпазир |
| E-8 | **Bulk handover (Building commissioning)** | ҳар Unit акти алоҳида; идемпотентии bulk бо `Idempotency-Key` per unit |
| E-9 | **Contract terminated пас аз handover** | ҳолати истиснопазир (O-CTR-5 → contracts) → reversal-и Sale/Payment; акт «revoked» дар audit, warranty баста |
| E-10 | **Калид супорида, вале акт имзо нашуд** | манъ — `keys_handed` танҳо дар қадами sign; калид бе акт = нақзи қоида (audit alert) |
| E-11 | **Warranty request такрорӣ барои ҳамон нақс** | дедуп-и мулоим (огоҳӣ), вале ҷудо сабт; coordinator merge мекунад (Assumption) |

---

## 10. Failure scenarios & rollback

| Ҳолати ноком | Рафтор / rollback | Коҳиш |
|---|---|---|
| Ду create-и ҳамзамон ба як Contract | tx-и дуюм рад — `409`; ҳеҷ акти нохост | `SELECT FOR UPDATE` Contract + unique index INV-HND-1 |
| Хатои DB дар байни sign | tx rollback атомик; signature/status бетағйир; калид «супорида» сабт намешавад | `transaction.atomic()` |
| `handover.completed` event нафиристод | акт `SIGNED`, вале Contract ҳанӯз `active` (номувофиқии муваққатӣ) | **outbox** + relay retry (eventual); reconcile job акт↔Contract (A-HND-6) |
| Contract consumer `completed`-ро ду бор гирифт | idempotent consumer (дедуп бо `event_id`); Sale дубора сохта намешавад | consumer idempotency + INV дар Contract |
| PDF render (акт) ноком | акт `SIGNED` мемонад, `document_id` null → retry Celery; download то омода 202/pending | async render + retry |
| Celery worker хобид (SLA/expiry sweep) | reminder/auto-close таъхир, вале гум намешавад | Beat scan idempotent (double-guard status) |
| Sign параллел (ду тараф ҳамзамон) | `row_version`/`If-Match` → яке `409`, refetch+retry; ҳар ду signature бехатар set | optimistic lock + partial set |
| Cross-tenant акт/warranty | **CRITICAL** блок дар manager/middleware | tenant-scoped manager + тест isolation |
| Warranty assign ба Contractor-и tenant-и дигар | манъ (scope validation) | tenant + scope check |

---

## 11. Idempotency & concurrency

- **Idempotency-Key** (header, ҳатмӣ барои `create`/`sign`/`warranty create`/`resolve` — unsafe repeatable). Store `(company_id, key)` → response snapshot; retry бо ҳамон key+payload → ҳамон натиҷа; payload-и дигар → `idempotency_key_conflict` (**409**). → [../06-api/idempotency.md](../06-api/idempotency.md).
- **Pessimistic lock (`SELECT FOR UPDATE`):** дар create → рӯи **Contract** (INV-HND-1 double-guard); дар sign/complete → рӯи **HandoverAct**. Транзаксия кӯтоҳ.
- **Optimistic lock (`row_version`/`If-Match`):** барои sign/schedule/reschedule/resolve; mismatch → `409 optimistic_lock_conflict`.
- **Unique index** `(company_id, contract_id) WHERE status != 'CANCELLED'` — кафолати ниҳоии single-active-handover дар сатҳи DB.
- **Two-phase sign concurrency:** ҳар ду тарафи имзо метавонанд ҳамзамон submit кунанд; ҳар `sign_*_at` бо lock set мешавад; гузариш ба `SIGNED` танҳо вақте **ҳар ду** set (санҷиш дар ҳамон tx).
- **Beat sweeps (idempotent):** `warranty.scan_sla` (SLA breach reminder), `warranty.scan_auto_close` (`RESOLVED` кӯҳна → `CLOSED`), `handover.scan_noshow` (reminder). Double-guard status пеш аз тағйир (пешгирии race).
- **Outbox** — event ва DB commit атомик; relay at-least-once; consumer-ҳо (Contract, Notifications, Audit) идемпотент.

> **Decision — completion тавассути event `handover.completed`, НЕ тағйири мустақими Contract.**
> **Rationale:** Handover домени Operations-и алоҳида; Contract/Sale/Unit дар домени худ идора мешаванд (dependency rule, direct ORM reach-in манъ → [../DECISIONS.md](../DECISIONS.md)). **Trade-off:** eventual consistency (акт `SIGNED` пеш аз Contract `completed`). **Risk:** relay ноком → номувофиқӣ → mitigations: outbox + retry + reconcile job (A-HND-6). **Alternative (рад):** Handover бевосита `Contract.status`/`Sale`-ро навишт — сода, вале coupling-и қатъӣ ва вайронии dependency rule; ҳангоми ҷудошавии оянда ба сервис (Operations) шикастан.

> **Decision — акти имзошуда immutable; ислоҳ = WarrantyRequest, НЕ таҳрири акт.**
> **Rationale:** акт санади ҳуқуқии қабул-супурдан аст (мисли Contract snapshot §10 → [../03-domains/contracts.md](../03-domains/contracts.md)). **Trade-off:** нақси баъдиимзо канали алоҳида (warranty) мехоҳад. **Risk:** Customer интизори «бозкушоии акт» дорад → mitigation: UX равшан «дархости кафолат». **Alternative (рад):** таҳрири акт баъди имзо — бутунии ҳуқуқӣ ва аудитро вайрон мекунад.

---

## 12. Audit

Append-only `audit_log` (immutable) → context DECISIONS. Ҳар қадам сабт мешавад:

- **Амалҳо:** handover create, schedule, reschedule, inspect (checklist submit), defect create/fix/verify/waive, sign (company/customer ҷудо), keys handed, complete, cancel; warranty create, triage, reject, assign, resolve, close, reopen; template/policy manage.
- **Fields:** `actor` (ё `system` барои Beat), `company`, `branch`, `role`, `action`, `entity_type` (HandoverAct | HandoverDefect | WarrantyRequest), `entity_id`, `old`, `new`, `reason` (cancel/reject/waive), `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Sign** → сабти ҷудогонаи ҳар signature (company vs customer) бо timestamp, IP, user-agent — барои non-repudiation-lite.
- **Keys handed** → `key_set_count`, `key_receipt_no` дар `new` (traceability-и физикӣ).
- **Auto-close/expiry** → `source=system`, `actor=null`.
- **Cross-tenant дастрасии Super Admin** ба акт/warranty → сабти explicit (support flow → [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 13. Acceptance criteria

- [ ] HandoverAct танҳо аз Contract-и `active` сохта мешавад; INV-HND-1 (як акти фаъол per Contract) — ду create-и concurrent → яке `201`, дигаре `409` (тест-и concurrent сабз).
- [ ] Checklist аз template инстансиатсия; ҳар банд `OK|DEFECT|NA`; нақси `DEFECT` сатри defect месозад (акс дар private bucket).
- [ ] Нақси **blocking/critical** кушода → акт ба `READY_TO_SIGN` намегузарад (`handover.blocking_defects_open`).
- [ ] Re-inspection нақсҳоро `VERIFIED`/`WAIVED` → `READY_TO_SIGN`.
- [ ] Имзо талаб мекунад **ҳар ду тараф**; вақте ҳар ду set → `SIGNED`; калид (`keys_handed`, `key_set_count`) сабт.
- [ ] Акт-и PDF + `sha256_hash` + (ихтиёрӣ) QR verify тавлид (private bucket, authorization пеш аз signed URL).
- [ ] `warranty_start`/`warranty_until` аз санаи имзо + policy ҳисоб.
- [ ] `handover.completed` → Contract event-driven `completed` + Sale + Unit `sold` (payment gate риоя); consumer idempotent (Sale дубора НЕ).
- [ ] State machine (§5.1, §5.2) риоя; гузаришҳои манъ блок (`SIGNED→CANCELLED`, `DRAFT→SIGNED`, terminal→*).
- [ ] WarrantyRequest танҳо дар давраи кафолат (`warranty_until>=now`) ва аз buyer-и ҳамон Contract.
- [ ] Warranty lifecycle: triage → assign → resolve → confirm/auto-close; reopen то лимит дар давра.
- [ ] SLA/no-show/auto-close Beat sweeps идемпотент (double-guard status).
- [ ] **Idempotency:** create/sign/warranty create/resolve такрор бо ҳамон key → як натиҷа.
- [ ] **Optimistic lock:** sign/schedule/resolve-и параллел → `409 optimistic_lock_conflict`.
- [ ] Ҳар амал (аз ҷумла system sweeps) дар `audit_log` бо actor/old/new/reason/request_id; имзои ҳар тараф ҷудо сабт.
- [ ] Ягон query cross-tenant акт/warranty бармегардонад НЕ (тест isolation сабз).
- [ ] Customer Portal: акт-и имзошуда, давраи кафолат, submit/track warranty (танҳо own).

---

## 14. Open questions & Assumptions (workflow-specific)

Манбаи пурра → [../ASSUMPTIONS.md](../ASSUMPTIONS.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md); Contract linkage → [../03-domains/contracts.md](../03-domains/contracts.md#13-handover-linkage-пайванди-супоридани-калид).

**Assumptions:**
- **A-HND-1** — HandoverAct аз Contract-и `active`; оё `signed` ҳам иҷозат — тасдиқи бизнес.
- **A-HND-2** — handover талаб мекунад бино/лоиҳа commissioning (санади қабули давлатӣ); линк ба milestone (→ [./project-progress.md](./project-progress.md)).
- **A-HND-3** — config `allow_handover_before_full_payment` per `contract_type` (installment).
- **A-HND-4** — давраи кафолати пешфарз 12–24 моҳ; per project/contract_type танзимшаванда.
- **A-HND-5** — `max_reschedule` (масалан 3), `max_reopen` (масалан 2).
- **A-HND-6** — reconcile job акт↔Contract↔Unit (мисли reconcile-и Booking).

**Open questions:**
- **O-HND-1** — талаботи қонунии TJ оид ба муддати ҳадди ақали кафолати сохтмон (warranty_months).
- **O-HND-2** — ҳолати Unit «фурӯхта вале нопардохт/нопурра» (installment handover) — оё status-и нав `handed_over` лозим (→ [../03-domains/properties.md](../03-domains/properties.md))?
- **O-HND-3** — WarrantyRequest = entity-и мустақил ё навъи тикет дар [Support](../03-domains/support.md)? (SLA/assignment reuse).
- **O-HND-4** — QR verify барои акти handover (мисли Contract) — лозим аст ё танҳо hash?
- **O-HND-5** — оё бозрасии дубораи Customer (independent re-inspection) пеш аз имзо кафолат дода шавад?
- **Open (workflow)** — файлҳои `./diagrams/handover-state.mmd` ва `./diagrams/warranty-state.mmd` ҳамчун артефактҳои алоҳида нигоҳ дошта шаванд ва бо §5.1/§5.2 синхрон бошанд (single source: transition tables).
