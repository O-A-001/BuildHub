# Domain: Approvals (Engine-и тасдиқ — generic approval workflow)

> Домени cross-cutting-и BuildHub Core. Як **engine-и тасдиқи ягона (generic approval
> engine)**, ки барои ҳама намуди дархости тасдиқталаб истифода мешавад: discount, price
> override, booking extension, expense, purchase order (PO), refund, contract cancel.
> Мақсад — **як** механизми конфигуратсияшаванда, на барои ҳар модул код-и алоҳида.
>
> Матни асосӣ — тоҷикӣ. Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.
> **Принсипи асосӣ:** содда ва конфигуратсияшаванда — **НЕ over-engineered** (ниг. §18, D-APR-1).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md)
- Домени фурӯш (discount / booking-extension / contract-cancel) → [./sales.md](./crm.md) · Молия (expense / PO / refund) → [./finance.md](./finance.md) · Нарх (price override) → [./properties.md](./properties.md) · Ширкат/branch scope → [./companies.md](./companies.md) · Client (контекст) → [./clients.md](./clients.md)
- Workflow-ҳо: Discount approval → [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md) · Booking → [../07-workflows/booking-workflow.md](../07-workflows/unit-booking.md) · Payment → [../07-workflows/payment-workflow.md](../07-workflows/payment-processing.md)
- Роллҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Async/Beat → [../04-architecture/async-and-realtime.md](../04-architecture/realtime-architecture.md) · Concurrency/lock → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Ҳадаф)

Домени **Approvals** як механизми умумиест, ки ҳар амали пул/ваколат-ҳассосро пеш аз иҷро
ба занҷири тасдиқ (approval chain) мебарорад ва натиҷаро (approved / rejected) ба домени
пайдоиш бармегардонад. Ба ҷои он ки discount дар `sales`, refund дар `finance` ва price
override дар `properties` ҳар кадом занҷири тасдиқи худро аз нав нависанд, ҳама аз **як**
engine истифода мебаранд.

Домен ҷавобгар аст барои:

1. **ApprovalRequest** — сабти як дархости тасдиқ бо `request_type`, subject (полиморфӣ),
   `amount` (барои threshold) ва snapshot-и policy.
2. **ApprovalPolicy** — конфигуратсияи per-company, per-`request_type`: step-ҳо, threshold
   (ҳадди маблағ), approver-ҳо, timeout, escalation, delegation.
3. **ApprovalStep** — марҳилаи занҷир; кӣ бояд тасдиқ кунад (role + scope), сиккенси/квота.
4. **ApprovalDecision** — қарори як approver дар як step (approve / reject / request changes).
5. **Delegation** — вогузории муваққатии ваколати тасдиқ (масалан рухсатӣ/vacation).
6. **Timeout & escalation** — SLA-и step, escalation ба сатҳи болотар, auto-expire.
7. Интишори **event** (`approval.decided` ва ғ.), то домени пайдоиш эффекти воқеиро иҷро кунад.

Домен **ҷавобгар нест** барои: иҷрои эффекти воқеӣ (discount-ро татбиқ кардан, refund-ро
пардохтан, unit-ро озод кардан) — ин корро домени пайдоиш тавассути service layer-и худ
мекунад (§7.5, §10). Engine **фақат** ба «ҳа/не»-и тасдиқ ҷавобгар аст.

---

## 2. Scope (Доира)

**In scope (MVP):**
- Generic `ApprovalRequest` бо 7 `request_type` (§4).
- Конфигуратсияи policy per-company: threshold-based step-ҳо, approver = role + scope.
- Занҷири **сиккенсиалӣ (sequential)** аз чанд step; auto-approve дар зери threshold-и поёнӣ.
- Decision: approve / reject / request_changes; single-approver-per-step (ANY-of eligible).
- Timeout per step + escalation + auto-expire (Celery Beat).
- Delegation (vacation) — вогузории ваколат байни корбарон.
- SoD: манъи self-approval; ҷудосозии «who requests» аз «who approves».
- Idempotency (submit/decide), optimistic lock, audit-и пурра, event + WS + notification.

**Out of scope (ҷудо нигоҳ дор):**
- Иҷрои эффекти воқеии домен (→ `sales`/`finance`/`properties`).
- **Parallel/quorum voting** (ҳама N нафар бояд овоз диҳанд) — MVP танҳо ANY-of + sequential
  (ниг. Open Q O-APR-2). No-code «visual workflow builder» — future ([../13-future/future-features.md](../00-vision/scope.md)).
- Conditional branching-и мураккаб (agar X → step Y) — MVP threshold-и хаттӣ (linear).
- FX conversion-и байни currency барои threshold — ниг. A-APR-3 / O-APR-3.
- Тасдиқи худкор бо AI/скоринг — Intelligence phase.

---

## 3. Actors (Акторҳо)

| Actor | Тавсиф | Муносибат бо engine |
|---|---|---|
| Requester (дархосткунанда) | корманде, ки амали тасдиқталабро оғоз мекунад (масалан менеҷери фурӯш discount мехоҳад) | `submit`, `cancel` (то тасдиқ), `resubmit` баъди request_changes |
| Approver (тасдиқкунанда) | корманд бо ваколат дар step-и мушаххас (Sales head, Branch/Company admin, Finance) | `approve` / `reject` / `request_changes` дар step-и фаъол |
| Delegate (ваколатгиранда) | корбаре, ки ваколати approver-ро муваққатан гирифт | ҳамчун approver амал мекунад (§7.6) |
| Policy admin | Company admin, ки policy-ро танзим мекунад | `configure` policy (step/threshold/timeout) |
| System (Celery Beat) | scanner-и timeout/escalation | escalate / expire ба таври худкор |
| Super-admin (platform) | **фақат** template-и default policy, бе дидани контенти tenant | ниг. [../08-security/threat-model.md](../08-security/threat-model.md) |

Роллҳои дақиқ → [../02-product/user-roles.md](../02-product/user-roles.md). Матритса → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

---

## 4. Definitions (Таърифҳо)

Истилоҳи каноникӣ → [../GLOSSARY.md](../GLOSSARY.md); ин ҷо контексти домен.

- **ApprovalRequest** — воҳиди дархост; чизе ки тасдиқ мешавад. Полиморфӣ ба subject.
- **subject** — entity-и домени пайдоиш, ки дархост ба он тааллуқ дорад (Booking, Contract,
  Payment, PurchaseOrder ва ғ.), тавассути `subject_type` (string) + `subject_id` (UUID).
- **ApprovalPolicy** — қоидаи конфигуратсияшаванда: барои `(company, request_type)` кадом
  step-ҳо, дар кадом threshold, кӣ тасдиқ мекунад, timeout чанд.
- **ApprovalStep** — марҳилаи занҷир (level 1, 2, …). Ҳар step approver-и худро дорад.
- **threshold (ҳадди маблағ)** — арзише, ки муайян мекунад дархост чанд сатҳи тасдиқ талаб
  дорад (масалан discount ≤ 5% → auto; ≤ 15% → 1 сатҳ; > 15% → 2 сатҳ).
- **ApprovalDecision** — қарори як approver дар як step.
- **escalation** — вақте step дар мӯҳлат (SLA) қарор нагирад, ба сатҳи болотар/шахси дигар
  гузаронда ё огоҳинома фиристода мешавад.
- **delegation (вогузорӣ)** — approver A ваколати худро муваққатан ба B медиҳад.
- **auto-approve** — агар `amount` аз threshold-и поёнӣ камтар бошад, дархост бе step тасдиқ
  мешавад (сабт мешавад, вале даст лозим нест).
- **SoD (Separation of Duties)** — requester наметавонад дархости худро тасдиқ кунад.

### 4.1 `request_type` enum (7 намуд — MVP)

```
DISCOUNT             # тахфиф ба нархи Unit/Contract        subject: Booking/Contract  → sales
PRICE_OVERRIDE       # тағйири approved_price аз base       subject: Unit              → properties
BOOKING_EXTENSION    # тамдиди мӯҳлати Booking (продление)  subject: Booking           → sales
EXPENSE              # хароҷоти ширкат (расход)             subject: Expense           → finance
PURCHASE_ORDER       # фармоиши харид (PO/закупка)          subject: PurchaseOrder     → finance
REFUND               # баргардонидани пул (возврат)         subject: Payment/Contract  → finance
CONTRACT_CANCEL      # бекоркунии Contract (расторжение)    subject: Contract          → sales
```

> Иловаи `request_type`-и нав = сатри нав дар policy config + консумер дар домени пайдоиш;
> **бе тағйири схема** engine (§18, D-APR-1). Ин 7-то доираи MVP-анд; дигарҳо бо ҳамин
> механизм илова мешаванд.

---

## 5. Business rules (Қоидаҳои бизнес)

BR-ҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд.

- **BR-APR-01** — Ҳар `ApprovalRequest` ба **як** Company тааллуқ дорад; `company_id`
  immutable. Cross-tenant approval манъи қатъӣ (CRITICAL, §14).
- **BR-APR-02** — Занҷири step-ҳо ҳангоми `submit` аз policy **snapshot** гирифта мешавад
  (`policy_snapshot`); тағйири баъдии policy ба дархостҳои дар ҷараёнбуда таъсир намекунад.
- **BR-APR-03** — **SoD:** requester (`requested_by`) наметавонад approver-и ягон step-и
  ҳамон дархост бошад. Барои `PRICE_OVERRIDE` инчунин касе, ки base price гузошт
  (`pricing.set_base`), наметавонад approve кунад (ниг. [./properties.md](./properties.md) §8 SoD).
- **BR-APR-04** — Agar `amount < threshold_floor` (ҳадди поёнии policy) → `AUTO_APPROVED`
  бе step; вале сабт ва audit ҳатмист (traceability).
- **BR-APR-05** — Step-ҳо **сиккенсиалӣ** иҷро мешаванд: step N+1 танҳо баъди `APPROVED`
  шудани step N фаъол мешавад. **Як** `REJECT` дар ягон step → тамоми request `REJECTED`
  (fail-fast).
- **BR-APR-06** — Дар як step **як** approve аз approver-ҳои eligible кофист (ANY-of); MVP
  quorum/ALL надорад (O-APR-2).
- **BR-APR-07** — Approver фақат дар step-и **фаъол (active)**-и худ қарор дода метавонад;
  қарор дар step-и оянда/гузашта манъ (`422`).
- **BR-APR-08** — Ҳар decision `reason`-ро талаб мекунад ҳангоми `REJECT` ва
  `REQUEST_CHANGES` (audit + шаффофият); барои `APPROVE` `reason` ихтиёрӣ.
- **BR-APR-09** — Engine эффекти домениро **иҷро намекунад**; танҳо event мебарорад. Домени
  пайдоиш эффектро тавассути service layer + idempotent handler татбиқ мекунад (§7.5).
- **BR-APR-10** — `amount` = **Decimal**, currency-aware (TJS default, USD), **НЕ float**
  (ниг. [../DECISIONS.md](../DECISIONS.md)). Threshold дар policy бо ҳамон currency муқоиса
  мешавад; currency-и номувофиқ → `422` (A-APR-3, §19).
- **BR-APR-11** — `ApprovalRequest` immutable баъди ба ҳолати ниҳоӣ расидан (APPROVED /
  REJECTED / CANCELLED / EXPIRED) — на re-open; такрор = дархости нав (ledger-like).
- **BR-APR-12** — Subject фақат **як** `ApprovalRequest`-и фаъол (`PENDING`) барои ҳамон
  `request_type` дошта метавонад (INV-APR-1) — дубликати паралелл манъ.

---

## 6. Data model (Модели маълумот)

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` (tenant scope).
> ID = UUID. Money/amount = **Decimal**, currency-aware. Optimistic lock = `row_version`.
> Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md). Танҳо
> майдонҳои калидӣ ин ҷо (не DDL-и пурраи production).

### 6.1 `ApprovalRequest` (jadval: `approval_request`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; ҳамеша дар filter (§14) |
| `branch_id` | FK→Branch | ҳа | branch-и пайдоиш (барои scope-и approver) |
| `request_type` | enum `ApprovalType` | не | §4.1 |
| `subject_type` | varchar(64) | не | масалан `sales.Booking`, `finance.PurchaseOrder` (полиморфӣ) |
| `subject_id` | UUID | не | id-и subject дар домени пайдоиш |
| `status` | enum `ApprovalStatus` | не | §7.1; default `PENDING` (ё `AUTO_APPROVED`) |
| `amount` | Decimal(16,2) | ҳа | арзиши threshold (масалан маблағи refund/expense); null агар non-monetary |
| `currency` | char(3) | ҳа | `TJS`\|`USD`; ҳамроҳи `amount` |
| `payload` | jsonb | не | контексти дархост (масалан `{discount_pct: 12, base_price: …}`) — snapshot |
| `policy_id` | FK→ApprovalPolicy | ҳа | policy-и истифодашуда (nullable агар policy ҳазф шуд) |
| `policy_snapshot` | jsonb | не | step/threshold-ҳои freeze-шуда ҳангоми submit (BR-APR-02) |
| `current_step_no` | int | ҳа | рақами step-и фаъол; null агар ниҳоӣ/auto |
| `requested_by` | FK→User | не | requester (SoD, BR-APR-03) |
| `reason` | text | ҳа | сабаби дархост (аз requester) |
| `decided_at` | timestamptz | ҳа | вақти қарори ниҳоӣ |
| `expires_at` | timestamptz | ҳа | deadline-и умумии дархост (агар policy TTL дошта бошад) |
| `row_version` | int | не | optimistic lock |
| `created_at` / `updated_at` | timestamptz | не | |

> **Полиморфизм тавассути `subject_type`+`subject_id` (string, не Django GenericForeignKey ба
> ORM).** Rationale: engine набояд ба модели `sales`/`finance` FK-и сахт дошта бошад — ин
> dependency rule-ро мешиканад (approvals = домени поёнӣ, набояд ба домени болоӣ reach кунад).
> Trade-off: FK-и DB-level нест → yaxлигии referential бо app + event тасдиқ мешавад. Risk:
> subject-и orphan (subject ҳазф шуд, request монд) → mitigations: домени пайдоиш ҳангоми ҳазфи
> subject request-и фаъолро cancel мекунад (§13). Alternative (рад): GenericForeignKey — ба
> `django.contenttypes` вобастагӣ ва reach-и cross-domain меорад.

### 6.2 `ApprovalStep` (jadval: `approval_step`)

Як `ApprovalRequest` → 1..N step (аз `policy_snapshot` тавлид мешавад ҳангоми submit).

| Field | Type | Тавсиф / қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `request_id` | FK→ApprovalRequest | index |
| `step_no` | int | тартиб (1,2,…); unique per `(request_id)` |
| `status` | enum `StepStatus` | §7.2; default `PENDING` |
| `approver_role` | varchar | role-и талабшуда (масалан `sales_head`, `company_admin`, `finance`) |
| `approver_scope` | enum `Scope` | `company`\|`branch`\|`project` — доираи ҷустуҷӯи approver |
| `min_amount` / `max_amount` | Decimal(16,2) | банди threshold-и ин step (агар applicable) |
| `assigned_to` | FK→User | ҳа — approver-и мушаххас (агар policy шахс таъин кунад, вагарна role-based pool) |
| `timeout_hours` | int | SLA; баъд escalation/expire (§7.4) |
| `activated_at` | timestamptz | вақти фаъол шудани step (шурӯи SLA) |
| `escalation_role` | varchar | ҳа — role барои escalation (агар timeout) |
| `escalated` | bool | оё escalate шуд |
| `decided_at` | timestamptz | |
| `created_at` | timestamptz | |

> Approver-ҳо ба таври **role-based pool** ҳал мешаванд (ҳама корбари дорои `approver_role`
> дар `approver_scope`), на як шахси сахт — то departure/рухсатии як нафар занҷирро блок
> накунад. Delegation (§6.4) ба ин pool илова мекунад.

### 6.3 `ApprovalDecision` (jadval: `approval_decision`)

Append-only. Як step → 0..N decision (одатан 1; > 1 танҳо агар escalation/reassign).

| Field | Type | Тавсиф / қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `request_id` | FK→ApprovalRequest | |
| `step_id` | FK→ApprovalStep | |
| `decision` | enum `DecisionType` | `APPROVE`\|`REJECT`\|`REQUEST_CHANGES`\|`ABSTAIN` |
| `decided_by` | FK→User | approver воқеӣ (ё delegate) |
| `on_behalf_of` | FK→User | ҳа — агар тавассути delegation (approver-и аслӣ) |
| `reason` | text | ҳатмӣ барои REJECT/REQUEST_CHANGES (BR-APR-08) |
| `created_at` | timestamptz | **immutable** — UPDATE/DELETE манъ (ledger-like) |

### 6.4 `ApprovalDelegation` (jadval: `approval_delegation`)

Вогузории муваққатии ваколат (vacation/рухсатӣ). Ҳал ҳангоми фаъол шудани step.

| Field | Type | Тавсиф / қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `from_user_id` | FK→User | approver-и аслӣ |
| `to_user_id` | FK→User | ваколатгиранда |
| `request_type` | enum `ApprovalType` | ҳа — null = ҳама намуд |
| `scope` | enum `Scope` | ҳа — маҳдудсозии доира |
| `valid_from` / `valid_to` | timestamptz | давраи фаъолият |
| `is_active` | bool | derived: `valid_from ≤ now ≤ valid_to` |
| `created_by` | FK→User | (одатан худи `from_user` ё admin) |

> **Delegation ба ваколат таъсир мерасонад, на ба масъулият:** decision `decided_by=to_user`,
> `on_behalf_of=from_user`; ҳарду дар audit сабт (§15). Delegate наметавонад дархости худро
> тасдиқ кунад (SoD боқӣ, BR-APR-03).

### 6.5 `ApprovalPolicy` (jadval: `approval_policy`) — конфигуратсия

Per-company, per-`request_type`. Соддагӣ = **декларативӣ**: рӯйхати rule (band), ҳар як бо
threshold ва approver-spec. Engine ин rule-ро дар submit ба step-ҳо табдил медиҳад.

| Field | Type | Тавсиф / қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `request_type` | enum `ApprovalType` | unique per `(company_id, request_type)` — як policy-и фаъол |
| `is_active` | bool | |
| `threshold_field` | varchar | кадом майдони `payload`/`amount` арзиши threshold аст (масалан `discount_pct`, `amount`) |
| `currency` | char(3) | ҳа — агар threshold monetary |
| `rules` | jsonb | рӯйхати band (ниг. поён) |
| `default_timeout_hours` | int | SLA-и пешфарзи step |
| `escalation_enabled` | bool | |
| `row_version` | int | optimistic lock |
| `created_at` / `updated_at` | timestamptz | |

**Namunaи `rules` (декларативӣ, discount):**
```json
{
  "threshold_field": "discount_pct",
  "bands": [
    { "up_to": 5,   "steps": [] },
    { "up_to": 15,  "steps": [
        { "role": "sales_head",    "scope": "branch",  "timeout_hours": 24, "escalation_role": "company_admin" }
    ]},
    { "up_to": 100, "steps": [
        { "role": "sales_head",    "scope": "branch",  "timeout_hours": 24, "escalation_role": "company_admin" },
        { "role": "company_admin", "scope": "company", "timeout_hours": 48, "escalation_role": null }
    ]}
  ]
}
```
- `up_to: 5, steps: []` → auto-approve (BR-APR-04).
- band интихоб мешавад аз рӯи аввалин `up_to ≥ value`; step-ҳои он band = занҷир.

> **Decision D-APR-2 — policy = декларативӣ (JSON band), на код-и per-type.** Rationale:
> Company admin threshold-ро бе deploy тағйир медиҳад; як engine ҳама типро мехонад.
> Trade-off: JSON validation дар app лозим (schema). Risk: policy-и нодуруст (band-и холӣ,
> role-и ноаён) → mitigations: policy validator + preview (§9) + default template. Alternative
> (рад): DSL/rules-engine пурра (drools-монанд) — over-engineered барои MVP (D-APR-1).

### 6.6 Enums (ҷамъбаст)

```
ApprovalType   = DISCOUNT | PRICE_OVERRIDE | BOOKING_EXTENSION | EXPENSE
                 | PURCHASE_ORDER | REFUND | CONTRACT_CANCEL
ApprovalStatus = PENDING | AUTO_APPROVED | APPROVED | REJECTED
                 | RETURNED | CANCELLED | EXPIRED
StepStatus     = PENDING | ACTIVE | APPROVED | REJECTED | SKIPPED | ESCALATED | EXPIRED
DecisionType   = APPROVE | REJECT | REQUEST_CHANGES | ABSTAIN
Scope          = company | branch | project
```

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 6.7 Муносибатҳо (relations)

```
ApprovalPolicy (1) ──< ApprovalRequest        # snapshot ҳангоми submit
ApprovalRequest (1) ──< ApprovalStep          # 1..N, сиккенсиалӣ
ApprovalStep    (1) ──< ApprovalDecision       # append-only
ApprovalRequest ──(polymorphic)── subject      # subject_type + subject_id → sales/finance/properties
ApprovalDelegation (from_user → to_user)       # ҳал дар step activation
```

### 6.8 Invariants (муҳим)

| ID | Invariant | Enforcement |
|---|---|---|
| **INV-APR-1** | Subject ↔ ҳадди аксар **як** request-и `PENDING` барои ҳамон `request_type` | partial unique `(subject_type, subject_id, request_type) WHERE status='PENDING'` (BR-APR-12) |
| **INV-APR-2** | Update-и request/step танҳо бо `row_version`-и мувофиқ | optimistic lock; номувофиқ → `409` |
| **INV-APR-3** | `company_id` дар request/step/decision/subject якхела | tenant-scoped base manager + validation ҳангоми submit |
| **INV-APR-4** | Танҳо **як** step дар ҳолати `ACTIVE` дар як вақт (sequential) | service guard (activate step N+1 фақат баъди decide-и N) |
| **INV-APR-5** | `requested_by` ∉ approver-ҳои ягон step (SoD) | validation дар submit + дар decide (BR-APR-03) |
| **INV-APR-6** | Decision immutable (append-only) | UPDATE/DELETE манъ дар DB/app |
| **INV-APR-7** | Status-и ниҳоӣ terminal — re-open манъ | service guard (BR-APR-11) |

Пурра → [../05-data/invariants.md](../05-data/invariants.md).

---

## 7. Workflow & state (Ҷараён ва ҳолат)

### 7.1 `ApprovalRequest.status` — state machine

| Аз \ Ба | AUTO_APPROVED | APPROVED | REJECTED | RETURNED | CANCELLED | EXPIRED |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| **PENDING** | ✅ (submit, зери floor) | ✅ (ҳама step approve) | ✅ (як step reject) | ✅ (request_changes) | ✅ (requester cancel) | ✅ (timeout, escalate тамом) |
| **RETURNED** | ⛔ | ⛔ | ⛔ | ⛔ | ✅ (cancel) | ✅ |
| **AUTO_APPROVED / APPROVED / REJECTED / CANCELLED / EXPIRED** | ⛔ terminal | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |

- `PENDING → AUTO_APPROVED`: `amount < threshold_floor`, step лозим не (BR-APR-04).
- `PENDING → RETURNED`: approver `REQUEST_CHANGES` дод; requester метавонад `resubmit` (→
  дархости нав, request-и кӯҳна `RETURNED` мемонад — BR-APR-11).
- `PENDING → EXPIRED`: SLA/escalation тамом шуд ва қарор нашуд (§7.4).
- Terminal: AUTO_APPROVED, APPROVED, REJECTED, CANCELLED, EXPIRED, (RETURNED пас аз resubmit ниҳоӣ).

### 7.2 `ApprovalStep.status` — state machine

```
PENDING ──(step-и қаблӣ approve шуд / ин step-и аввал)──> ACTIVE
ACTIVE  ──(approver APPROVE)──────────────────────────> APPROVED  ──> step-и оянда ACTIVE ё request APPROVED
ACTIVE  ──(approver REJECT)───────────────────────────> REJECTED  ──> request REJECTED (fail-fast)
ACTIVE  ──(timeout, escalation мавҷуд)────────────────> ESCALATED ──> approver-и нав (escalation_role), ACTIVE монад
ACTIVE  ──(timeout, escalation тамом/нест)────────────> EXPIRED   ──> request EXPIRED
PENDING ──(band тағйир/skip — auto)──────────────────> SKIPPED
```

### 7.3 Ҷараёни асосӣ (submit → decide)

1. **Submit** (домени пайдоиш): менеҷер амали тасдиқталабро оғоз мекунад (масалан discount
   12%). Домени пайдоиш `POST /approvals` бо `request_type`, `subject`, `amount`/`payload`
   мефиристад (тавассути service, на ORM reach-in).
2. **Policy resolve + snapshot:** engine policy-и фаъоли `(company, request_type)`-ро меёбад,
   band-ро аз рӯи threshold интихоб мекунад, step-ҳоро месозад ва дар `policy_snapshot`
   freeze мекунад (BR-APR-02).
3. **Auto-approve check (BR-APR-04):** агар band step надорад → `AUTO_APPROVED`, event фавран.
4. **Activate step 1:** `status=PENDING`, step 1 → `ACTIVE`, `activated_at=now`, `expires_at`
   аз `timeout_hours`. Notification ба approver-pool (§7.7).
5. **Decide:** approver-и eligible `approve`/`reject`/`request_changes` медиҳад (§7.4).
6. **Sequential advance:** `APPROVE` → агар step-и оянда ҳаст → онро `ACTIVE` кун; вагарна
   request → `APPROVED`. `REJECT` → request `REJECTED` (fail-fast). `REQUEST_CHANGES` →
   request `RETURNED`.
7. **Effect:** дар ҳолати ниҳоӣ event (`approval.decided`) → домени пайдоиш эффектро иҷро
   мекунад (§7.5).

### 7.4 Timeout, escalation, expire (Celery Beat)

- Ҳар step `timeout_hours` дорад; `deadline = activated_at + timeout_hours`.
- Job-и давравӣ (`approval.scan_overdue`, Celery Beat — [../04-architecture/async-and-realtime.md](../04-architecture/realtime-architecture.md))
  step-ҳои `ACTIVE`-и гузашта аз deadline-ро меёбад:
  - Агар `escalation_role` мавҷуд ва `escalated=false` → step `ESCALATED`, approver-pool ба
    `escalation_role` иваз, `activated_at` reset, notification-и escalation.
  - Агар escalation тамом/нест → step `EXPIRED` → request `EXPIRED` (fail-safe: **на**
    auto-approve; набудани қарор ≠ ризоият).
- Reminder (пеш аз deadline, масалан 50%/80%) → notification ([../02-product/notification-matrix.md](../02-product/notification-matrix.md)); давра O-APR-4.

> **Decision D-APR-3 — timeout → EXPIRED (fail-closed), НЕ auto-approve.** Rationale: амали
> пул/ваколат-ҳассос; хомӯшӣ набояд тасдиқ бошад. Trade-off: дархост метавонад «гум» шавад →
> escalation + reminder онро сабук мекунад. Risk: escalation-и беохир → сатҳи ниҳоӣ escalation
> надорад ва EXPIRED мешавад. Alternative (рад): auto-approve дар timeout — хатари сӯистифода.

### 7.5 Эффекти домен (decision → action) — event-based

Engine эффектро **татбиқ намекунад**. Дар ҳолати ниҳоӣ event мебарорад; домени пайдоиш
консумери **idempotent** дорад:

| request_type | Approved → эффект (домен) | Rejected → эффект |
|---|---|---|
| `DISCOUNT` | `sales`: `approved_price` бо discount танзим, snapshot дар price history | discount рад, нархи base мемонад |
| `PRICE_OVERRIDE` | `properties`: `UnitStatusService`/pricing `approved_price` set + history (BR-10) | нарх бетағйир |
| `BOOKING_EXTENSION` | `sales`: `Booking.expires_at` тамдид | booking бо мӯҳлати аслӣ мемонад/expire |
| `EXPENSE` | `finance`: expense `APPROVED`, ба ledger | expense рад |
| `PURCHASE_ORDER` | `finance`: PO `APPROVED`, омодаи иҷро | PO рад |
| `REFUND` | `finance`: refund (reversal/сторно) сабт — **immutable ledger** ([./finance.md](./finance.md)) | refund иҷро намешавад |
| `CONTRACT_CANCEL` | `sales`: `contract.terminated` → Unit `available` (сторно) | contract фаъол мемонад |

- Домени пайдоиш пеш аз татбиқ **re-validate** мекунад (масалан booking то ҳол фаъол?
  unit то ҳол ҳамон?) — агар шароит тағйир ёфта бошад, эффект рад ва alert (§13).
- `request_id` ҳамчун idempotency key барои эффект — такрори event ду бор эффект намедиҳад.

### 7.6 Delegation resolution

Ҳангоми фаъол шудани step, approver-pool = (корбари дорои `approver_role` дар `approver_scope`)
∪ (корбарони `to_user` дар `ApprovalDelegation`-и фаъол, ки `from_user` ба ин pool дохил аст ва
`request_type`/`scope` мувофиқ). Delegate `on_behalf_of`-ро сабт мекунад. SoD (BR-APR-03) боқӣ:
на requester, на касе ки худаш дархост дод.

### 7.7 Realtime & notification

- Тағйири status → event → WS channel `approvals:{user_id}` (approver) ва `approvals:req:{request_id}`
  (requester) → [../06-api/websocket-events.md](../06-api/websocket-events.md).
- «Дархости нав барои тасдиқ», «тасдиқ шуд», «рад шуд», «escalation», «reminder» →
  [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

---

## 8. Permissions (Иҷозатҳо)

Permission = string `"domain.action"`. RBAC + scope. Матритса → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `approvals.request` | сабти ApprovalRequest (submit) | own / branch |
| `approvals.view` | дидани дархост/занҷир/қарорҳо | own / branch / company |
| `approvals.decide` | approve/reject/request_changes дар step-и худ | вобаста ба `approver_role`/scope |
| `approvals.cancel` | бекоркунии дархости худ (то тасдиқ) | own (requester) |
| `approvals.delegate` | сохтани delegation | own / company (admin) |
| `approvals.configure` | танзими ApprovalPolicy (step/threshold/timeout) | company |
| `approvals.view_all` | дидани ҳамаи дархостҳои ширкат (аудит/dashboard) | company |

**Муҳим:** `approvals.decide` ба худ **ваколати step**-ро намедиҳад — approver бояд ба
`approver_role`/`scope`-и он step мувофиқ бошад (double check: permission + role match). SoD
(BR-APR-03) ҳатто барои дорандаи `approvals.decide` риоя мешавад. `approvals.configure` ҷудо
аз `approvals.decide` — то касе ки policy-ро месозад, худаш threshold-ро паст накунад ва
тасдиқ накунад (mitigates policy-manipulation, §14).

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, `Idempotency-Key`
барои unsafe repeatable, optimistic lock (`If-Match: row_version`). Каталог →
[../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `POST /api/v1/approvals` | submit-и дархост | `Idempotency-Key`; body §9.1; аз домени пайдоиш |
| `GET /api/v1/approvals` | рӯйхат | filter: `type`, `status`, `subject_type`, `requested_by`, `assignee=me`, `q` |
| `GET /api/v1/approvals/{id}` | детал | includes steps + decisions + policy_snapshot |
| `POST /api/v1/approvals/{id}/decisions` | decide | body `{decision, reason}`; `If-Match`; §9.2 |
| `POST /api/v1/approvals/{id}/cancel` | бекор (requester) | то тасдиқ; `reason` |
| `GET /api/v1/approvals/inbox` | «ба ман барои тасдиқ» | step-и `ACTIVE`-и ки корбар eligible аст |
| `GET /api/v1/approval-policies` \| `POST` \| `PATCH /{id}` | конфигуратсия | `approvals.configure` |
| `POST /api/v1/approval-policies/preview` | preview | «бо ин amount кадом занҷир?» — бе сабт (§6.5) |
| `GET /api/v1/approval-delegations` \| `POST` \| `DELETE /{id}` | delegation | `approvals.delegate` |

**9.1 Namunaи submit (short):**
```json
{
  "request_type": "DISCOUNT",
  "subject_type": "sales.Booking",
  "subject_id": "…uuid…",
  "amount": null,
  "currency": "TJS",
  "payload": { "discount_pct": 12, "base_price": "450000.00", "unit_code": "A-14-03" },
  "reason": "Муштарии такрорӣ, пардохти яакҷоя"
}
```
Response: `201` бо `{id, status: "PENDING", current_step_no: 1, steps: [...]}` (ё
`status: "AUTO_APPROVED"` агар зери floor).

**9.2 Namunaи decision (short):**
```json
{ "decision": "APPROVE", "reason": "Дар доираи ваколат" }
```
- `REJECT`/`REQUEST_CHANGES` → `reason` **required** (BR-APR-08) вагарна `422`.
- Race-и ду approver дар як step → optimistic lock, дуюм `409 version_conflict`.

**9.3 Namunaи error envelope (short):**
```json
{
  "error": {
    "code": "self_approval_forbidden",
    "message": "Дархосткунанда наметавонад дархости худро тасдиқ кунад.",
    "details": [{ "field": "decision", "code": "sod_violation" }],
    "request_id": "req_01H…"
  }
}
```

> Код-ҳои асосии хато: `approval_not_active_step` (422), `self_approval_forbidden` (403),
> `reason_required` (422), `duplicate_pending_request` (409, INV-APR-1), `policy_not_found`
> (422), `currency_mismatch` (422), `version_conflict` (409). Пурра → [../06-api/errors.md](../06-api/errors.md).

---

## 10. Events (Domain events)

Publish тавассути event bus (cross-domain фақат бо service + events; dependency rule) →
[../04-architecture/event-architecture.md](../04-architecture/event-architecture.md). WS →
[../06-api/websocket-events.md](../06-api/websocket-events.md).

**Produced (engine мебарорад):**

| Event | Вақти тавлид | Consumer-и намуна |
|---|---|---|
| `approval.submitted` | дархости нав (PENDING) | Notifications (approver), Audit |
| `approval.step_activated` | step фаъол шуд | Notifications (approver-pool), WS inbox |
| `approval.decided` | approve/reject дар step | Audit; агар ниҳоӣ → домени пайдоиш (эффект §7.5) |
| `approval.approved` | ҳама step approve (ё AUTO_APPROVED) | **домени пайдоиш** (эффект), Notifications, Analytics |
| `approval.rejected` | як step reject | домени пайдоиш (rollback/idle), Notifications |
| `approval.returned` | request_changes | requester (Notifications, WS) |
| `approval.escalated` | timeout → escalation | Notifications (escalation_role) |
| `approval.expired` | SLA тамом, қарор нашуд | домени пайдоиш (idle), Notifications |
| `approval.cancelled` | requester бекор кард | Notifications |

**Consumed (аз домени пайдоиш):**
`*.approval_requested` (ихтиёрӣ — ба ҷои submit-и мустақим) ва `subject.deleted`/`subject.status_changed`
(барои cancel-и request-и orphan, §13).

Event payload (минималӣ, бе PII/маблағи ҳассоси барзиёд):
```json
{ "event": "approval.approved", "company_id": "…", "request_id": "…",
  "request_type": "REFUND", "subject_type": "finance.Payment", "subject_id": "…",
  "actor_id": "…", "request_id_trace": "req_…", "occurred_at": "…", "data": { "amount": "…", "currency": "TJS" } }
```

---

## 11. Validation

- `request_type` ∈ enum; `subject_type`/`subject_id` ҳатмӣ; subject бояд дар ҳамон
  `company_id` вуҷуд дошта бошад (санҷиши сабук тавассути домени пайдоиш ё registry).
- Policy-и фаъоли `(company, request_type)` бояд мавҷуд бошад; вагарна `policy_not_found`
  (422) — амали тасдиқталаб бе policy submit намешавад (fail-closed).
- Threshold: `payload[threshold_field]` (ё `amount`) бояд мавҷуд ва Decimal бошад; band ёфт
  нашавад → `422`. Currency-и `amount` === policy currency (BR-APR-10).
- INV-APR-1: subject аллакай request-и `PENDING`-и ҳамон type дорад → `409 duplicate_pending_request`.
- SoD (BR-APR-03/INV-APR-5): `requested_by` дар approver-pool-и ягон step набошад → вагарна
  submit блок (ё step skip бо огоҳӣ — O-APR-1).
- Decision: танҳо дар step-и `ACTIVE`, аз approver-и eligible; `reason` барои REJECT/CHANGES.
- `row_version` mismatch дар decision/policy PATCH → `409`.
- Delegation: `from_user ≠ to_user`, `valid_to > valid_from`, ҳарду ҳамон `company_id`.
- Policy `rules`: band-ҳо аз рӯи `up_to` афзоянда, охирин band ҷаҳонро пӯшонад; role-и ҳар
  step дар system role-ҳо мавҷуд (validator §6.5).

---

## 12. Edge cases

- **Policy тағйир ҳангоми дархости фаъол** — `policy_snapshot` freeze; тағйир танҳо ба
  дархостҳои нав таъсир (BR-APR-02).
- **Policy нест барои request_type** — submit блок (`policy_not_found`); домени пайдоиш бояд
  policy-и default дошта бошад (seed template ҳангоми сохтани Company).
- **Approver-pool холӣ** (ягон корбари дорои role/scope нест) — step фавран `ESCALATED` ё
  request ба Company admin escalate; agar admin ҳам нест → `EXPIRED` + alert (O-APR-5).
- **Requester = ягона approver-и eligible** (ширкати хурд) — SoD боиси deadlock; ҳалли MVP:
  band барои чунин маблағ `steps: []` (auto) ё escalation ба Company admin/owner (O-APR-1).
- **Subject ҳазф/бекор ҳангоми дархости фаъол** — домени пайдоиш event мефиристад → request
  `CANCELLED` (system) бо `reason=subject_gone` (§13).
- **Ду approver ҳамзамон decide** — optimistic lock; аввалин ғолиб, дуюм `409` + refetch.
- **Escalation ба худи requester** — манъ; escalation-и SoD-violating skip ва ба сатҳи болотар.
- **Amount тағйир ёфт баъди submit** (масалан discount аз 12→20%) — дархости мавҷуд бетағйир;
  требуется дархости нав (band-и дигар). Домени пайдоиш дархости кӯҳнаро cancel мекунад.
- **Currency-и amount ба policy мувофиқ нест** — `422 currency_mismatch` (MVP conversion нест, A-APR-3).
- **Delegation-и занҷирӣ (A→B, B→C)** — MVP танҳо як сатҳ; занҷир hal намешавад (O-APR-6).
- **REQUEST_CHANGES → resubmit** — дархости **нав** (кӯҳна `RETURNED`); занҷир аз аввал
  (na re-open) — соддагӣ ва audit-и тоза (BR-APR-11).

---

## 13. Failure scenarios

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| Event `approval.approved` нафиристод (broker down) | request `APPROVED`, вале эффект иҷро нашуд | outbox pattern + retry; reconciliation job эффекти татбиқнашударо меёбад |
| Домени пайдоиш эффектро иҷро карда натавонист (subject тағйир ёфт) | эффект рад, alert ба requester/admin | re-validate пеш аз татбиқ; request `APPROVED` мемонад, вале «effect_failed» flag/notification |
| Celery Beat кор накард (timeout scan) | step-ҳо дар `ACTIVE` мемонанд, expire нашуд | monitoring/alert-и Beat; scan idempotent — баъди барқарорӣ ислоҳ |
| Дукарата коркарди event (at-least-once) | эҳтимоли эффекти такрорӣ | consumer idempotent бо `request_id` (event dedup) |
| Race: submit-и дубликат (INV-APR-1) | ду request-и PENDING | partial unique index → дуюм `409` |
| Subject orphan (subject ҳазф, request монд) | request ба subject-и нести ишора | `subject.deleted` event → request auto-`CANCELLED` |
| Cross-tenant approval reach | **CRITICAL** — блок дар manager/middleware | tenant-scoped base manager + тест-и §17 |

---

## 14. Security

Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` filter; request/step/decision/policy
  ва subject ҳама ҳамон company. Approver-и Company B ҳеҷ гоҳ request-и Company A-ро надида ва
  decide карда наметавонад. Тест-и махсус (§17).
- **SoD (Separation of Duties)** — requester ≠ approver (BR-APR-03); policy-configurer ≠
  approver (`configure` ҷудо аз `decide`, §8); барои `PRICE_OVERRIDE` base-price-setter ≠
  approver. Ин mitigates **fraud/self-dealing** (масалан менеҷер ба худ discount тасдиқ кунад).
- **Authorization дар decide** — permission `approvals.decide` **ва** role/scope-match-и step,
  **ва** SoD; ҳар се санҷида мешавад пеш аз қабули decision.
- **Policy manipulation** — тағйири threshold (масалан floor-и auto-approve-ро баланд кардан
  барои гурез аз тасдиқ) = хатари асосӣ; `approvals.configure` маҳдуд ба Company admin, ҳар
  тағйири policy дар `audit_log` бо old/new (§15), тавсия: тағйири policy худ approval талаб
  кунад (O-APR-7).
- **IDOR** — дастрасӣ ба `/approvals/{id}`-и tenant/scope-и бегона → `404` (на `403`, то
  мавҷудият ошкор нашавад).
- **PII/маблағ дар event/log** — payload-и event минималӣ; маблағи ҳассос ва reason-и пурра
  дар log/WS-и умумӣ не (фақат ID + request_id).
- **Immutability** — decision append-only (INV-APR-6); тағйири баъдӣ манъ → шаффофият ва
  антифрод.

---

## 15. Audit

Append-only `audit_log` (ниг. context/business rules) → [../08-security/threat-model.md](../08-security/threat-model.md).
Ҳар амали engine сабт мешавад:

- **Амалҳо:** submit, step_activated, decision (approve/reject/request_changes/abstain),
  escalation, expire, cancel, policy create/update, delegation create/revoke.
- **Fields:** `actor`, `company`, `branch`, `role`, `action`, `entity_type` (`ApprovalRequest`/
  `ApprovalStep`/`ApprovalPolicy`), `entity_id`, `old`, `new`, `reason`, `request_id`, `ip`,
  `user_agent`, `ts`, `source` (`user`/`system`/`escalation`/`reconciliation`).
- **Decision** ҳатман `reason`-ро барои REJECT/REQUEST_CHANGES; `on_behalf_of` агар delegation.
- **Policy change** ҳатман old/new-и `rules` (threshold-и тағйирёфта = хатари fraud, §14).
- Audit **immutable**; таҳрир/ҳазф намешавад (ledger-like), мувофиқи decision-и append-only.

---

## 16. Performance

- Index-ҳо: `(company_id, status)`, `(company_id, request_type, status)`,
  `(company_id, requested_by)`, партиал unique `(subject_type, subject_id, request_type)
  WHERE status='PENDING'` (INV-APR-1), `(company_id, step.status='ACTIVE')` барои inbox/scan.
- **Inbox** (`assignee=me`) — query аз step-и `ACTIVE` бо role/scope-match; prefetch аз ҷои
  N+1; кэши сабуки role→user pool (invalidate дар тағйири membership).
- **Timeout scan** (Beat) — фақат step-ҳои `ACTIVE` бо `deadline < now` (partial index), на
  full-scan; batch.
- Engine сабук аст (кам сатр нисбат ба Unit/Payment); диққати асосӣ ба isolation ва
  idempotency, на throughput. Assumption A-APR-4: ҳаҷм ~даҳҳо-садҳо request/рӯз ба ширкат.
- `policy_snapshot` дар худи request → resolve-и policy ҳангоми decide лозим нест (кам query).

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** approver-и Company B request-и Company A-ро аз API/inbox/
  decide **дастрас нест** (`404`); base manager ҳамеша `company_id` мебандад.
- **SoD:** requester decide карда наметавонад (`403 self_approval_forbidden`); base-price-setter
  дар `PRICE_OVERRIDE` decide карда наметавонад.
- **Threshold/band:** auto-approve зери floor; band-и дуруст интихоб (boundary: `up_to`
  инклюзивӣ/эксклюзивӣ тест шавад — O-APR-8); занҷири 1 ва 2 сатҳ.
- **Sequential:** step 2 то approve-и step 1 фаъол намешавад (INV-APR-4); reject дар ҳар step
  → request REJECTED (fail-fast).
- **Timeout/escalation:** deadline гузашт → ESCALATED; escalation тамом → EXPIRED (**на**
  auto-approve, D-APR-3); Beat scan idempotent.
- **Delegation:** delegate decide мекунад (`on_behalf_of` сабт); SoD боқӣ; delegation-и
  ғайрифаъол (берун аз давра) кор намекунад.
- **Idempotency:** submit-и такрорӣ (INV-APR-1 + Idempotency-Key) → як request; event dedup.
- **Optimistic lock:** ду decision параллел → дуюм `409`.
- **Effect (integration):** `approval.approved` → домени пайдоиш эффектро як бор татбиқ; subject
  тағйирёфта → эффект рад + alert.
- **Immutability:** decision UPDATE/DELETE рад; request-и terminal re-open рад.

Ниг. [../11-quality/testing-strategy.md](../11-quality/testing-strategy.md).

---

## 18. Risks & Decisions summary

| ID | Қарор / Хатар | Rationale | Trade-off | Risk | Alternative (рад) |
|---|---|---|---|---|---|
| **D-APR-1** | Engine **содда** (linear, ANY-of, sequential) | 7 use-case-ро як механизм пӯшонад; кам код | conditional/parallel-и мураккаб нест | талаботи ояндаи мураккаб | rules/workflow engine пурра — over-engineered |
| **D-APR-2** | Policy = декларативӣ (JSON band) | тағйир бе deploy; як engine | JSON validation лозим | policy-и нодуруст | код-и per-type (такрор), DSL (гарон) |
| **D-APR-3** | Timeout → EXPIRED (fail-closed) | хомӯшӣ ≠ ризоият | дархост «гум» шуда метавонад | escalation-и беохир | auto-approve дар timeout (хатари fraud) |
| **D-APR-4** | Subject полиморфӣ (string, на FK/GFK) | dependency rule (approvals = поёнӣ) | referential integrity app-level | orphan subject | GenericForeignKey (reach cross-domain) |
| **D-APR-5** | Эффект тавассути event, engine татбиқ намекунад | loose coupling, dependency rule | eventual (на фаврӣ) | эффект гум/такрор | engine мустақим mutate (reach-in манъ) |
| **R-APR-1** | Cross-tenant approval | — | — | **CRITICAL** → isolation tests | — |
| **R-APR-2** | Self-approval / policy manipulation (fraud) | — | — | High → SoD + audit + configure≠decide | — |

Қарорҳои сатҳи платформа → [../DECISIONS.md](../DECISIONS.md) ва [../14-decisions/](../14-decisions/).

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-APR-1** — MVP занҷир **сиккенсиалӣ** ва **ANY-of-one** аст (як approve per step кофист);
  parallel/quorum future.
- **A-APR-2** — Домени пайдоиш submit-ро тавассути service мекунад ва эффектро идемпотентӣ
  татбиқ мекунад; engine эффектро намедонад.
- **A-APR-3** — Threshold ва `amount` дар **як** currency; conversion нест — currency-и
  номувофиқ рад мешавад.
- **A-APR-4** — Ҳаҷми дархост ба ширкат хурд (даҳҳо-садҳо/рӯз); performance-и махсус лозим не.
- **A-APR-5** — Ҳангоми сохтани Company policy-и default (template) барои ҳар 7 `request_type`
  seed мешавад, то submit блок нашавад.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-APR-1** — Ширкати хурд, ки requester ягона approver аст: auto-approve ё escalation ба
  owner? (deadlock-и SoD).
- **O-APR-2** — Оё MVP quorum/ALL (масалан 2 нафар аз 3) ё parallel step лозим аст? Ҳоло не.
- **O-APR-3** — Multi-currency threshold: FX conversion ё policy-и алоҳида per currency?
- **O-APR-4** — Reminder-и SLA кай (50%/80%/deadline)? → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).
- **O-APR-5** — Approver-pool холӣ → escalate ба кӣ (owner? platform?) ва fallback.
- **O-APR-6** — Delegation-и занҷирӣ (A→B→C) — дастгирӣ ё танҳо як сатҳ?
- **O-APR-7** — Оё тағйири policy худ approval талаб кунад (meta-approval)?
- **O-APR-8** — Band boundary: `up_to` инклюзивӣ ё эксклюзивӣ; муомила бо арзиши баробари ҳад.

---

## 20. Acceptance criteria

- [ ] Як `ApprovalRequest`-ро барои ҳар 7 `request_type` (§4.1) тавассути `POST /approvals`
      submit кардан мумкин; subject полиморфӣ (`subject_type`+`subject_id`).
- [ ] Policy декларативӣ (JSON band) per-`(company, request_type)`; band аз рӯи threshold
      интихоб ва дар `policy_snapshot` freeze мешавад (BR-APR-02).
- [ ] Auto-approve зери floor (band-и холӣ) → `AUTO_APPROVED` бо audit, бе step.
- [ ] Занҷири сиккенсиалӣ: step N+1 танҳо баъди approve-и N; як reject → request REJECTED.
- [ ] SoD: requester (ва base-price-setter барои PRICE_OVERRIDE) decide карда наметавонад.
- [ ] Timeout → escalation (agar `escalation_role`) → EXPIRED (fail-closed, D-APR-3); Beat scan.
- [ ] Delegation фаъол approver-ро иваз мекунад; `on_behalf_of` сабт; SoD боқӣ.
- [ ] Engine эффектро татбиқ **намекунад**; `approval.approved/rejected` event → домени пайдоиш
      идемпотентӣ эффектро иҷро мекунад (§7.5).
- [ ] Tenant isolation: approver-и cross-tenant → `404`; тест сабз.
- [ ] INV-APR-1 (як PENDING per subject/type), optimistic lock (409), decision immutable.
- [ ] Ҳар амал дар `audit_log` бо actor/old/new/reason/request_id; policy change old/new-и rules.
- [ ] Permission-ҳои `approvals.*` (аз ҷумла `configure` ҷудо аз `decide`) татбиқ ва тестшуда.

---

### Ҳуҷҷатҳои алоқаманд

- Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md)
- Домени фурӯш → [./sales.md](./crm.md) · Молия → [./finance.md](./finance.md) · Нарх/property → [./properties.md](./properties.md) · Ширкат → [./companies.md](./companies.md) · Client → [./clients.md](./clients.md)
- Workflow → [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md) · [../07-workflows/booking-workflow.md](../07-workflows/unit-booking.md) · [../07-workflows/payment-workflow.md](../07-workflows/payment-processing.md)
- Entity catalog → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Async/Beat → [../04-architecture/async-and-realtime.md](../04-architecture/realtime-architecture.md) · Concurrency → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Security → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
</content>
</invoke>
