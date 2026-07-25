# Workflow — Contract signing (имзои шартнома / подписание договора)

> **Workflow-и амалиётӣ** барои гузаронидани як `Contract` аз **draft → review → approve →
> sign → active**. Ин ҳуҷҷат раванди **қадам-ба-қадам, event-ҳо, permission-ҳо, validation,
> edge case ва rollback**-ро тавсиф мекунад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ); истилоҳи техникӣ — English; русӣ дар қавс ҷое ки фоиданок.
>
> **Ин ҳуҷҷат матни сарчашмаҳоро такрор намекунад** — сарчашмаҳои ягона:
> - Домени пурра ва state machine → [`../03-domains/contracts.md`](../03-domains/contracts.md)
> - Терминология (Booking ≠ Contract ≠ Sale) → [`../GLOSSARY.md`](../GLOSSARY.md)
> - Қоидаҳои бизнес → [`../02-product/business-rules.md`](../02-product/business-rules.md) (BR-050…BR-053, BR-081, BR-090)
> - Гузаришҳои ҳолат → [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariant-ҳо → [`../05-data/invariants.md`](../05-data/invariants.md)
> - Endpoint-ҳо → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors → [`../06-api/errors.md`](../06-api/errors.md)
> - Event-ҳо → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · WS → [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
> - Permission-ҳо → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) · Рол-ҳо → [`../02-product/user-roles.md`](../02-product/user-roles.md)
> - Notifications → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) · Audit → [`../03-domains/audit.md`](../03-domains/audit.md)
> - Threat model → [`../08-security/threat-model.md`](../08-security/threat-model.md) · Decisions → [`../DECISIONS.md`](../DECISIONS.md) · Open Q → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)

---

## 1. Purpose (мақсад)

Тавсифи **иҷрошавандаи** раванди имзои шартнома, то:
- developer донад дар ҳар гузариш **кадом service метод**, кадом **lock**, кадом **event** ва кадом **snapshot/hash** истифода мешавад;
- QA барои ҳар гузариш ва ҳар edge case тест нависад;
- Security бидонад **авторизатсия куҷо** (пеш аз signing URL, BR-081) ва **immutability** чӣ гуна кафолат мешавад.

Ин workflow як **амалиёти молиявӣ-ҳуқуқии CRITICAL** аст: натиҷаи он `Unit.status → contracted`, тавлиди зинаҳои пардохт ва (баъдтар) `Sale` мебошад.

## 2. Scope (доира)

**In scope:** гузаришҳои `draft → pending_signature → signed → active` (ва шохаҳои `cancelled`).
Дар ин workflow **review** ва **approve** зина-фазаҳои дохили `draft`/finalize мебошанд (discount-approval-и берунӣ + review-и дохилӣ), на status-и алоҳида — ниг. §5.

**Out of scope (link, такрор не):**
- Тавлиди template/placeholders/versioning → [`../03-domains/contracts.md`](../03-domains/contracts.md) §7–9.
- Discount approval-и худи он (BR-040/041/042) → [`../03-domains/bookings.md`](../03-domains/bookings.md).
- Ledger-и пул, receipt, reversal → [`../03-domains/payments.md`](../03-domains/payments.md).
- `active → completed → Sale`, handover → [`../03-domains/contracts.md`](../03-domains/contracts.md) §11.
- **E-signature ҳуқуқӣ-эътибор (ЭЦП/qualified)** — **Open Question**, ниг. §17 ва O-CTR-1.

## 3. Actors (иштироккунандагон)

| Actor | Нақш дар workflow | Permission (ниг. matrix) |
|---|---|---|
| **Sales agent** (менеҷери фурӯш) | draft эҷод, placeholder пур мекунад, review мефиристад | `contract.create`, `contract.edit`, `contract.submit_review` |
| **Sales head / Legal reviewer** | review мекунад: тарафҳо, нарх, PaymentPlan, KYC; approve/reject | `contract.review`, `contract.approve` |
| **Company admin** | override, terminate, танзими template/number-format | `contract.approve`, `contract.terminate` |
| **Client (buyer party)** | имзо мегузорад (wet-ink scan upload ё future e-sign); тасдиқ | portal: `contract.sign_own` (Assumption **A-1**) |
| **System / Celery worker** | render PDF, sha256, QR token, expiry job, event dispatch | service-context (bypass RBAC, tenant-scoped) |
| **Public verifier** | QR-ро скан мекунад → `valid:true/false` (бе PII) | ягон authn нест (танҳо тасдиқ) |

> Ҳама actor-ҳо ба **як Company (tenant)** маҳдуданд; cross-tenant дастрасӣ = CRITICAL манъ (BR-001), tenant middleware + `TenantScopedManager`.

## 4. Trigger (оғозгар)

- **Асосӣ:** Sales agent аз рӯи як **Booking-и active** (BR-050) амри «Contract эҷод кун»-ро медиҳад (`POST /api/v1/contracts`). Нарх/тахфиф аз **Booking snapshot** гирифта мешавад (BR-051 pricing snapshot).
- **Дуюмдараҷа:** гузариши дастӣ дар ҳар зина (submit review, approve, finalize, sign, activate) тавассути endpoint-и transition (§9).
- **Автоматӣ:** Celery Beat job барои **timeout**-и `pending_signature` (signing expiry, Assumption **A-2**) ва барои render-и async-и PDF.

## 5. Preconditions (шартҳои пешакӣ)

Пеш аз оғоз ва пеш аз ҳар гузариш бояд иҷро шаванд:

1. **Booking-и эътибордор** мавҷуд аст ва ба ҳамон `client_id`/`unit_id` тааллуқ дорад (BR-050). `unit.status ∈ {reserved, booked}`.
2. **Як active contract барои як unit** (BR-053): партиал-unique index (`unit_id WHERE status IN (draft,pending_signature,signed,active)`) вайрон намешавад.
3. **KYC = VERIFIED** барои Client пеш аз finalize (Assumption **A-3**; ниг. [`../03-domains/clients.md`](../03-domains/clients.md)).
4. **Discount** (агар аз threshold боло) аллакай тавассути `DiscountApproval` тасдиқ шудааст (BR-040) — вагарна finalize манъ.
5. **PaymentPlan** замима ва Σ installments = contract total (BR-063).
6. **Actor** permission-и мувофиқи зина + scope (company/branch/project) дорад.
7. Company-и tenant subscription-и фаъол дорад (ниг. [`../03-domains/subscriptions.md`](../03-domains/subscriptions.md)); вагарна write манъ (read-only degrade).

## 6. States (ҳолатҳо — map ба `ContractStatus`)

Source-of-truth-и state machine: [`../03-domains/contracts.md`](../03-domains/contracts.md) §11 ва [`../05-data/status-transitions.md`](../05-data/status-transitions.md). Ин ҷо танҳо map ба фазаҳои workflow:

| Workflow-фаза | `ContractStatus` | Маъно | Snapshot/Number/PDF | Unit.status |
|---|---|---|---|---|
| **Draft** | `draft` | таҳриршаванда, placeholder пур мешавад | не / не / preview (watermark) | `reserved` |
| **Review** | `draft` (+ `review_state=in_review`) | review-и дохилӣ (тарафҳо, нарх, KYC) | не | `reserved` |
| **Approve** | `draft` (+ `review_state=approved`) | тасдиқ шуд, омодаи finalize | не | `reserved` |
| **(finalize)** | `pending_signature` | number + snapshot(seq=1) + PDF-и final; интизори имзо | ✅ / ✅ / ✅ final | `reserved`→`contracted` (Assumption **A-4**) |
| **Sign** | `signed` | тарафҳо имзо; `signed_at` set; snapshot lock | immutable | `contracted` |
| **Active** | `active` | эътибор дорад; пардохт/сохтмон идома | immutable | `contracted` |
| _(шоха)_ | `cancelled` | пеш аз имзо бекор | number боқӣ, PDF draft | `reserved`→`available` |

> **Эзоҳ (дизайн):** «review» ва «approve» **status-и алоҳидаи `ContractStatus` нестанд**, балки `review_state` (enum: `none / in_review / approved / changes_requested`) дар дохили `draft`. Ин `ContractStatus`-ро сода нигоҳ медорад ва бо state machine-и домен мувофиқ аст.
> **Rationale:** камтар status = камтар combination дар state-table, review як gate-и дохилист. **Trade-off:** ду майдони ҳолат (status + review_state) — андаке мураккабии query. **Risk:** нофаҳмӣ байни ду майдон → ҳал: finalize танҳо агар `review_state=approved`. **Alternative:** status-и алоҳидаи `in_review`/`approved` — рад шуд (state-explosion, ниг. O-CTR-2).

## 7. Steps (қадамҳои рақамдор)

> Ҳама write-ҳо: `@transaction.atomic` + tenant-scope. Cross-domain (Booking/Unit/Payment) **танҳо** тавассути service layer + domain event (direct ORM reach-in манъ, [`../DECISIONS.md`](../DECISIONS.md)).

1. **Create draft** — `POST /api/v1/contracts` бо `booking_id`, `template_version_id`.
   Service: preconditions §5.1–5.3 месанҷад → `Contract(status=draft, review_state=none)` месозад → нарх/тахфиф/тарафҳо/Unit-ро аз Booking snapshot **пур** мекунад (ҳанӯз final нест). Event → `contract.drafted`.
2. **Fill placeholders** — `PATCH /api/v1/contracts/{id}` — майдонҳои template (сана, реквизитҳо, шартҳои махсус). Ҳар PATCH → optimistic locking (`If-Match: row_version`, BR-optimistic). PDF-и **preview бо watermark "DRAFT"** (Celery, on-demand).
3. **Submit for review** — `POST /contracts/{id}:submit-review`. `review_state: none → in_review`. Валидатсияи пуррагӣ (§10). Event → `contract.review_requested` → notification ба reviewer.
4. **Review** — reviewer PDF-и preview + snapshot-and-be terms-ро мебинад:
   - **Approve:** `POST /contracts/{id}:approve` → `review_state → approved`. Event → `contract.review_approved`.
   - **Request changes:** `POST /contracts/{id}:request-changes` бо `reason` → `review_state → changes_requested` → бармегардад ба agent (loop ба қадами 2).
5. **Finalize** — `POST /contracts/{id}:finalize` (gate: `review_state=approved` + KYC=VERIFIED + discount approved). Service (дар як транзаксия, `SELECT … FOR UPDATE` рӯи `ContractNumberSequence` ва `Unit`):
   1. **allocate contract number** (пайдарпай, ба company хос, `FOR UPDATE`);
   2. **ContractSnapshot(seq=1)** — тарафҳо, нарх, тахфиф, PaymentPlan, template text — **immutable**;
   3. enqueue Celery task → **render PDF-и final** (бе watermark) → `ContractDocument(final)`;
   4. **sha256 hash** аз bytes-и PDF → `document_hash`;
   5. **QR verify token** (opaque, random, ниг. §14) → `ContractVerifyToken`;
   6. `status: draft → pending_signature`; `Unit.status → contracted` (event ба Properties).
   Event → `contract.finalized`, `contract.pdf_ready`. Notification ба Client (signing invite).
6. **Deliver for signature** — Client (portal) ё offline. **Авторизатсия ПЕШ аз signing URL** (BR-081): signed URL/document-и final танҳо баъди санҷиши permission + tenant + ownership тавлид мешавад ([`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)).
7. **Sign** — `POST /contracts/{id}:sign`:
   - **MVP (wet-ink):** Client/agent скани ҳуҷҷати имзошударо upload мекунад (`signed_document_file_id`) + `signed_at`, `signed_by`, метод=`wet_ink`.
   - **Future (e-sign):** integration бо провайдер (Open Question §17).
   Service месанҷад: `document_hash`-и upload бо snapshot мувофиқ (ё re-hash), гузариш `pending_signature → signed`, snapshot **lock** (BR-051), `signed_at` set. Cross-domain events → Booking `converted`, Unit боқӣ `contracted`. Event → `contract.signed`. Notification ба ҳар ду тараф.
8. **Activate** — `POST /contracts/{id}:activate` (метавонад автоматӣ баъди sign, Assumption **A-5**). `signed → active`. PaymentPlan-и installments **фаъол** мешавад ([`../03-domains/payments.md`](../03-domains/payments.md)). Event → `contract.activated`. Аз ин ҷо workflow-и пардохт оғоз мешавад (ниг. [`payment-collection.md`](./payment-processing.md) агар мавҷуд).

> Гузаришҳои баъдӣ (`active → completed → Sale`, `terminated`) дар домен, на ин workflow: [`../03-domains/contracts.md`](../03-domains/contracts.md) §11.

## 8. Events (event-ҳои домен)

Схема ва delivery → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md); WS payload → [`../06-api/websocket-events.md`](../06-api/websocket-events.md). Ном = `contract.<verb>`, ҳама бо `company_id`, `actor_id`, `request_id`, `ts`.

| Event | Оғозгар | Consumer-и намунавӣ |
|---|---|---|
| `contract.drafted` | create | Audit, dashboard |
| `contract.review_requested` | submit-review | Notification → reviewer |
| `contract.review_approved` / `contract.changes_requested` | approve / request-changes | Notification → agent |
| `contract.finalized` | finalize | Properties (Unit→contracted), Audit |
| `contract.pdf_ready` | Celery render | Notification → Client (signing invite), WS push |
| `contract.signed` | sign | Bookings (→converted), Payments (arm plan), Audit, Notification |
| `contract.activated` | activate | Payments (installments active), Dashboard, Analytics |
| `contract.cancelled` | cancel | Properties (Unit→available), Bookings, Audit |

> Delivery: outbox pattern (at-least-once) → consumer-ҳо **idempotent** бо `event_id`.

## 9. Permissions (иҷозатҳо)

Source: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md). Формат `domain.action` + scope.

| Transition / endpoint | Permission | Scope |
|---|---|---|
| `POST /contracts` | `contract.create` | project/branch |
| `PATCH /contracts/{id}` | `contract.edit` (танҳо `draft`) | own/branch |
| `:submit-review` | `contract.submit_review` | own/branch |
| `:approve` / `:request-changes` | `contract.review` (болотар аз agent) | branch/company |
| `:finalize` | `contract.finalize` | branch/company |
| `:sign` | `contract.sign` (staff) ё `contract.sign_own` (Client portal, A-1) | company / own |
| `:activate` | `contract.activate` | branch/company |
| `:cancel` | `contract.cancel` | branch/company |
| `GET /verify/{token}` | — (public, бе PII) | — |

> **Separation of duties (Assumption A-6):** касе ки draft-ро сохт **набояд** худаш approve кунад (agent ≠ reviewer). Enforce: service месанҷад `actor_id ≠ created_by` дар `:approve`. **Rationale:** four-eyes, пешгирии fraud. **Trade-off:** дар ширкати хурд (1 нафар) блок → config `require_second_approver` (default true). **Risk:** deadlock дар team-и хурд → override аз `company_admin`. **Alternative:** бе SoD — рад (fraud risk баланд).

## 10. Validation (валидатсия)

Қабатҳо: Serializer (UX) → Service (кафолат) → DB (constraint). Ниг. [`../05-data/invariants.md`](../05-data/invariants.md).

**Пеш аз finalize (gate):**
- ✅ `review_state = approved` (вагарна `409 invalid_state`).
- ✅ ҳама placeholder-и **required** пур (вагарна `422 validation_error`, рӯйхати майдонҳо).
- ✅ Client KYC = VERIFIED (A-3).
- ✅ discount ≤ approved threshold (BR-040/042).
- ✅ Σ(installments) = contract.total_amount, currency ягона (BR-063, BR-022 — Decimal, НЕ float).
- ✅ як active contract барои unit (BR-053, partial unique index).
- ✅ Unit ба ҳамон Booking/Client тааллуқ дорад.

**Пеш аз sign:**
- ✅ `status = pending_signature`.
- ✅ `document_hash` мавҷуд ва PDF render шуда (`pdf_ready`).
- ✅ (wet-ink) `signed_document_file_id` upload шуда, MIME=pdf/image, size ≤ limit.
- ✅ signing token/URL эътибор дорад ва expired нашуда (A-2).

**Пеш аз activate:** `status = signed`, `signed_at` set.

## 11. Edge cases (ҳолатҳои канорӣ)

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Ду agent ҳамзамон рӯи як Unit contract эҷод мекунанд | Дуюм → `409 conflict` (partial unique index BR-053) |
| E2 | Booking пеш аз finalize expire шуд | finalize манъ → `409 booking_expired`; agent бояд Booking-ро тамдид кунад |
| E3 | Нарх дар Pricing баъд аз draft тағйир ёфт | contract нархи **snapshot**-ро нигоҳ медорад (BR-051), тағйир таъсир намекунад |
| E4 | Reviewer `changes_requested` дод, agent finalize кӯшид | манъ (`review_state ≠ approved`) → `409 invalid_state` |
| E5 | PDF render (Celery) ноком | `status` дар `pending_signature` мемонад, `pdf_status=failed`; retry (Celery, backoff); Client signing-invite ирсол намешавад то `pdf_ready` |
| E6 | Client hash-и upload бо snapshot мувофиқ нест (доки нодуруст) | sign рад → `422 hash_mismatch`; audit + alert (эҳтимоли fraud) |
| E7 | Discount approval баъд аз finalize бекор шуд | contract аллакай snapshot аст; тағйир танҳо тавассути **amendment** ё cancel, НЕ silent edit (BR-090) |
| E8 | Signing timeout гузашт | Beat job → notification/expire (A-2); контракт `cancelled` ё бозгашт (config) |
| E9 | Same actor draft + approve (SoD вайрон) | `403 self_approval_forbidden` (A-6), ба ҷуз override |
| E10 | Cross-tenant: agent contract-и company-и дигар | `404` (tenant scope, isolation манъ намекунад мавҷудиятро фош) |
| E11 | Client portal signing вале `sign_own` нест | `403 forbidden` (BR-081, авторизатсия пеш аз URL) |

## 12. Failure & rollback (нокомӣ ва бозгашт)

- **Атомарии finalize:** allocate-number + snapshot + Unit→contracted дар **як транзаксия**. Агар ягонтоаш барҳам хӯрад → rollback пурра; **contract number сӯхта намешавад** (sequence дар ҳамон транзаксия), Unit озод мемонад. PDF render **берун аз транзаксия** (Celery) — агар ноком, `status` дар `pending_signature`, `pdf_status=failed`, retry; ин snapshot-ро вайрон намекунад.
- **Back-to-draft:** аз `pending_signature` (танҳо агар **ҳанӯз имзо нашуда**) → snapshot ва number **боқӣ** (number re-use, PDF re-render ҳангоми finalize-и дубора). Permission `contract.edit` + reason + audit ([`../03-domains/contracts.md`](../03-domains/contracts.md) §11.2 ¹).
- **Cancel (пеш аз имзо):** `draft/pending_signature → cancelled`; Unit → `available` (event ба Properties); Booking → бозгашт ба `active`/expire (business rule); пешпардохт → refund/reversal ([`../03-domains/payments.md`](../03-domains/payments.md)). Draft/preview PDF боқӣ (audit).
- **Terminate (баъд аз имзо):** **НЕ** дар ин workflow — расмӣ, бо `termination_reason_id` + reversal-и пурра; ниг. домен §11.4. Ислоҳ ҳамеша = reversal/amendment, НЕ silent edit (BR-090).
- **Rollback-и молиявӣ:** Contract **худаш** Payment-ро тағйир намедиҳад — event/service ба Payments мефиристад; онҷо ledger-like reversal (BR-060/061).

## 13. Idempotency & concurrency (идемпотентӣ ва ҳамзамонӣ)

- **Idempotency-Key:** ҳама транзишни non-safe repeatable (`finalize`, `sign`, `activate`, `cancel`) `Idempotency-Key` header қабул мекунанд ([`../DECISIONS.md`](../DECISIONS.md)). Такрори ҳамон калид → ҳамон натиҷа, бе double-number/double-sign.
- **Optimistic locking:** `PATCH` бо `If-Match: row_version`; агар мувофиқ набошад → `409 stale_write`.
- **Pessimistic lock:** `finalize` `SELECT … FOR UPDATE` рӯи `ContractNumberSequence` (пайдарпайии бе холигӣ) ва рӯи `Unit` (пешгирии E1 race).
- **Idempotent event consumers:** ҳама consumer бо `event_id` dedupe (at-least-once outbox).
- **Sign-и такрорӣ:** агар `status=signed` аллакай → `sign` дубора → `409 already_signed` (ё return-и ҳамон натиҷа бо ҳамон Idempotency-Key).

## 14. Immutability, hash & QR (тағйирнопазирӣ, hash, QR)

- **Immutable snapshot:** ҳангоми finalize `ContractSnapshot(seq=1)` тарафҳо/нарх/тахфиф/PaymentPlan/матни template-ро **қулф** мекунад. Баъди `signed` snapshot **read-only** (BR-051, CRITICAL). Ислоҳ = `ContractAmendment` (seq=2…), НЕ update.
- **Document hash:** `document_hash = SHA-256(bytes-и PDF-и final)`. Ҳангоми sign-и wet-ink, hash-и upload бо snapshot муқоиса/re-store (E6). Hash дар audit ва дар QR-verify.
- **QR verify (public):** QR → `GET /api/v1/contracts/verify/{token}`. `token` = opaque random (НЕ contract_id — пешгирии enumeration/PII leak). Ҷавоб = **танҳо тасдиқи ҳаққоният, бе PII**:
  ```json
  { "valid": true, "status": "active", "contract_number": "TJ-2026-000123",
    "company_name": "…", "signed_at": "2026-07-20", "document_hash_prefix": "a1b2c3…" }
  ```
  Агар `terminated/cancelled` → `{ "valid": false, "status": "terminated" }`.
  **Rate-limit** + бе PII (харидор, нарх, реквизит фош намешавад) — ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md).
- **E-signature (Open Question):** MVP = wet-ink scan upload; **qualified e-sign / ЭЦП** = O-CTR-1, ниг. §17.

## 15. Audit (аудит)

Ҳар гузариш → append-only `audit_log` (ниг. [`../03-domains/audit.md`](../03-domains/audit.md), BR-080): `actor, company, branch, role, action(contract.finalize/sign/…), entity_type=Contract, entity_id, old(status), new(status), reason, request_id, ip, user_agent, ts, source`.

Хусусан аудитшаванда (CRITICAL):
- `finalize` — number allocated, snapshot seq, `document_hash`.
- `sign` — `signed_by`, `signed_at`, метод (wet_ink/e_sign), hash-и upload.
- `approve/request-changes` — reviewer, reason (SoD trail A-6).
- `cancel/terminate` — reason, эффекти молиявӣ.
- ҳар дастрасии signing-URL/verify — barои forensics.

## 16. Performance (иҷроиш)

- **PDF render async** (Celery) — finalize фавран `pending_signature` бармегардонад, PDF дар background; UI бо `contract.pdf_ready` (WS) навсозӣ мешавад. **Rationale:** render метавонад сонияҳо гирад, request-ро блок накунад. **Trade-off:** ҳолати мобайнии `pdf_status=pending`. **Risk:** worker down → retry + alert. **Alternative:** sync render — рад (timeout, UX бад).
- Verify endpoint кэшшаванда (кӯтоҳ TTL) + rate-limit.
- Number-sequence `FOR UPDATE` — hot-row барои company; барои volume-и MVP кофӣ (Assumption **A-7**); агар масъала → per-company sharded sequence (Open Question).

## 17. Open questions & assumptions (саволҳо ва фарзияҳо)

**Open Questions** (ба [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) илова/link):
- **O-CTR-1 — E-signature:** оё дар TJ имзои электронии ҳуқуқӣ-эътибор (ЭЦП/qualified) талаб/дастрас аст? Кадом провайдер? MVP = wet-ink scan. Ин workflow interface-и `:sign`-ро провайдер-агностик нигоҳ медорад.
- **O-CTR-2 — Review як status шавад ё `review_state`?** (ин ҷо интихоб = `review_state`).
- **Signing timeout** — арзиши default-и expiry ва рафтор (cancel ё re-invite)?

**Assumptions** (ба [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md)):
- **A-1** — Client метавонад аз portal имзо гузорад (`contract.sign_own`); вагарна танҳо staff upload мекунад.
- **A-2** — `pending_signature` signing-expiry дорад (масалан 7 рӯз, config).
- **A-3** — KYC=VERIFIED пеш аз finalize ҳатмист.
- **A-4** — Unit `→ contracted` дар finalize (на дар sign) — то Unit дубора фурӯхта нашавад.
- **A-5** — activate метавонад автоматӣ баъди sign бошад (config `auto_activate`).
- **A-6** — Separation of duties: creator ≠ approver (config `require_second_approver`).
- **A-7** — `FOR UPDATE`-и single sequence барои volume-и MVP кофист.

## 18. Acceptance criteria (меъёрҳои қабул)

- [ ] Contract танҳо аз Booking-и active сохта мешавад; бе Booking → рад (BR-050).
- [ ] finalize танҳо агар `review_state=approved` + KYC + discount-approved + Σinstallments=total.
- [ ] finalize атомӣ: number + snapshot + Unit→contracted дар як транзаксия; ноком → rollback пурра, number сӯхта нашавад.
- [ ] PDF-и final бе watermark, `document_hash=SHA-256`, QR token тавлид мешавад; render async, `pdf_ready` event.
- [ ] Signed snapshot immutable — кӯшиши update → рад (BR-051); ислоҳ танҳо amendment/cancel.
- [ ] sign hash-и upload-ро месанҷад; mismatch → `422 hash_mismatch` + audit.
- [ ] Signing URL/document танҳо баъди авторизатсия (permission+tenant+ownership) тавлид (BR-081).
- [ ] Як active contract барои як Unit (BR-053) — E1 → `409`.
- [ ] SoD: creator худаш approve карда наметавонад (A-6) → `403`, ба ҷуз override.
- [ ] Cross-tenant дастрасӣ → `404` (isolation BR-001).
- [ ] Ҳар гузариш дар `audit_log` (append-only) бо reason/hash/actor.
- [ ] `finalize/sign/activate/cancel` idempotent (Idempotency-Key) — такрор double эҷод намекунад.
- [ ] QR verify оммавӣ бе PII, rate-limited, `valid:true/false` дуруст барои active/terminated.
- [ ] cancel (пеш аз имзо) → Unit `available`, Booking бозгашт, пешпардохт reversal.
