# Workflow: Discount Approval (Тасдиқи тахфиф — discount request → approve/reject)

> Workflow-и амалии BuildHub Core: чӣ тавр як дархости **тахфиф (discount / скидка)** ба нархи
> Unit аз ҷониби менеҷери фурӯш оғоз, аз рӯи **threshold** ба занҷири тасдиқ бурда, тасдиқ/рад
> шуда ва натиҷа ба нархи contract/booking татбиқ мешавад.
>
> Ин ҳуҷҷат **workflow**-и мушаххаси `DISCOUNT` аст. Механизми умумӣ (engine, policy, step,
> delegation, escalation) дар домени Approvals шарҳ дода шудааст — ин ҷо **такрор намешавад**,
> балки ба он истинод карда, ҷузъиёти хоси discount илова мешавад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

Ҳуҷҷатҳои алоқаманд:
- **Engine (source of truth)** → [../03-domains/approvals.md](../03-domains/approvals.md)
- Домени фурӯш: Booking → [../03-domains/bookings.md](../03-domains/bookings.md) · Contract → [../03-domains/contracts.md](../03-domains/contracts.md) · CRM → [../03-domains/crm.md](../03-domains/crm.md) · Client → [../03-domains/clients.md](../03-domains/clients.md)
- Нарх/Unit → [../03-domains/properties.md](../03-domains/properties.md) · Молия → [../03-domains/finance.md](../03-domains/finance.md)
- Business rules (BR-040/041/042) → [../02-product/business-rules.md](../02-product/business-rules.md) · Роллҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Async/Beat → [../04-architecture/async-and-realtime.md](../04-architecture/realtime-architecture.md) · Concurrency/lock → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Related workflows → [./booking-workflow.md](./unit-booking.md) · [./payment-workflow.md](./payment-processing.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Ҳадаф)

Танзими нарх дар фурӯши Unit кори ҳассоси пул аст: тахфифи калон = зарари даромад ва хатари
**self-dealing** (менеҷер ба хеш/шарик тахфифи ғайриваколатӣ диҳад). Ин workflow таъмин мекунад,
ки:

1. Тахфиф аз ҳадди муайян (`discount_threshold`) боло **ҳатман** пеш аз татбиқ ба нарх тасдиқ шавад
   (BR-040) — тавассути **engine-и умумии Approvals** бо `request_type = DISCOUNT`.
2. Тахфиф аз ҳадди мутлақ (`max_discount`) ҳаргиз болотар нашавад ва нархи ниҳоӣ манфӣ нашавад
   (BR-042).
3. Ҳар тасдиқ/рад **audit-шаванда** бошад: actor, decision, reason, discount_value (BR-041).
4. То тасдиқ, contract бо нархи тахфифёфта **сохта нашавад** (нарх дар вазъи `PENDING` қулф).

Ин ҳуҷҷат ҷараёни end-to-end, ҳолатҳо, event-ҳо ва edge case-ҳои **хоси discount**-ро месозад.
Механизми занҷир/policy/timeout умумист (§ engine).

---

## 2. Scope (Доира)

**In scope (MVP):**
- Дархости тахфиф ба **як** Unit дар доираи як Booking (пеш аз Contract) ё Contract-и draft.
- Threshold бо фоиз (`discount_pct`) ё маблағ (`discount_amount`, Decimal, TJS/USD).
- Auto-approve зери floor; 1–2 сатҳи тасдиқ (`sales_head` → `company_admin`) аз рӯи band.
- Татбиқи натиҷа ба `approved_price`-и Booking/Contract (snapshot дар price history).
- Escalation/timeout/delegation — тавассути engine.

**Out of scope (ин ҷо):**
- Механизми умумии approval (policy schema, step state machine, delegation resolution) →
  [../03-domains/approvals.md](../03-domains/approvals.md).
- Тахфифи **кампания/promo** (тахфифи худкори маркетингӣ ба гурӯҳи Unit) — Phase 2, ниг. O-DA-4.
- Тахфиф баъди имзои Contract (`SIGNED`) — манъ; тағйири нарх = сторно + contract-и нав
  ([../03-domains/contracts.md](../03-domains/contracts.md), BR-051).
- Price override-и base price (`PRICE_OVERRIDE` — request_type-и ҷудо) →
  [../03-domains/properties.md](../03-domains/properties.md).

---

## 3. Actors (Акторҳо)

| Actor | Нақш дар workflow | Permission (§10) |
|---|---|---|
| **Sales manager** (менеҷери фурӯш / requester) | тахфифро дар доираи муомила бо Client дархост мекунад | `sales.discount.request` |
| **Sales head** (сардори фурӯш — approver сатҳи 1) | тахфифи band-и миёнаро тасдиқ/рад мекунад (scope: branch) | `sales.discount.approve` |
| **Company admin** (approver сатҳи 2) | тахфифи band-и баланд ё escalation-ро тасдиқ мекунад (scope: company) | `sales.discount.approve` |
| **Policy admin** (Company admin) | `discount_threshold`, band-ҳо, `max_discount`-ро танзим мекунад | `approvals.configure` |
| **Delegate** (ваколатгиранда) | approver-и рухсатидоштаро муваққатан иваз мекунад | (аз engine, `on_behalf_of`) |
| **System** (Celery Beat) | timeout scan, escalation, auto-expire | `source=system` |

Роллҳои дақиқ → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Trigger (Оғозгар)

Workflow бо **яке** аз ин ҳолатҳо оғоз мешавад:

- **T1 (асосӣ):** Sales manager ҳангоми тайёр кардани Booking/Contract-и draft тахфифе ворид
  мекунад, ки `discount_pct > discount_threshold`-и рол/ширкати ӯст. Домени `bookings`/`contracts`
  ба ҷои эҷоди фаврии нарх, `POST /api/v1/approvals` (`request_type=DISCOUNT`) submit мекунад.
- **T2:** Client тахфифи мушаххасро музокира мекунад ва manager дархости пешакии тахфифро (пеш аз
  Booking) месозад — subject = Booking-и `HELD`.
- **T3 (auto):** тахфиф `≤ floor` (band-и `steps: []`) — workflow фавран ба `AUTO_APPROVED` мегузарад
  (сабт мешавад, даст лозим не — BR-APR-04).

Тахфифи `≤ discount_threshold` ба engine **submit намешавад** — manager онро мустақим татбиқ
мекунад (thin-path); вале агар policy floor > 0 бошад, ҳатто тахфифи хурд AUTO_APPROVED сабт
мешавад (traceability, Assumption A-DA-1).

---

## 5. Preconditions (Пешшартҳо)

Пеш аз submit, домени пайдоиш (`bookings`/`contracts`) инҳоро тасдиқ мекунад:

1. **Tenant/scope:** Unit, Booking/Contract ва requester ҳама дар **як** `company_id`; manager ба
   branch/project-и Unit дастрасӣ дорад (scope). Cross-tenant = CRITICAL блок (§ security).
2. **Subject-и дуруст:** subject = Booking-и фаъол (`HELD`/`ACTIVE`) ё Contract-и `DRAFT`. Тахфиф
   ба Contract-и `SIGNED`/`CANCELLED` **манъ** (BR-051).
3. **Unit-и фурӯшшаванда:** Unit `available`/`booked` (на `sold`/`blocked`) —
   [../03-domains/properties.md](../03-domains/properties.md).
4. **Базанарх мавҷуд:** Unit `approved_price` (base) дорад, то фоиз ба маблағ ҳисоб шавад.
5. **Ягона дархости фаъол:** ҳамон subject аллакай `DISCOUNT`-и `PENDING` надорад (INV-APR-1) →
   вагарна `409 duplicate_pending_request`.
6. **Policy-и фаъол:** `(company, DISCOUNT)` policy-и фаъол дорад (seed template ҳангоми сохтани
   Company, A-APR-5) — вагарна `422 policy_not_found`.
7. **Ҳадди мутлақ:** `discount_pct ≤ max_discount` ва нархи ниҳоӣ `≥ 0` (BR-042) — вагарна submit
   рад (`422 invalid_discount`) **пеш аз** сохтани request.

---

## 6. Steps (Ҷараён — numbered)

Ҳолати «happy path» бо тахфифи 12% (band-и 1-сатҳа) ва «high» бо 20% (band-и 2-сатҳа):

1. **Ворид (input):** Sales manager дар UI-и Booking/Contract майдони тахфифро пур мекунад
   (`discount_pct = 12`, ё `discount_amount`). UI base_price, discount, `final_price = base − discount`
   ва «требуется approval»-ро нишон медиҳад (аз preview, §9 engine).
2. **Санҷиши local:** домени пайдоиш `max_discount`/manfӣ-набудани нарх (BR-042, precondition 7)-ро
   санҷида, `discount_pct` vs `discount_threshold`-ро месанҷад.
3. **Submit:** агар `> threshold` → `POST /api/v1/approvals` бо `Idempotency-Key`, body:
   ```json
   {
     "request_type": "DISCOUNT",
     "subject_type": "sales.Booking",
     "subject_id": "…uuid…",
     "amount": null,
     "currency": "TJS",
     "payload": {
       "discount_pct": 12,
       "discount_amount": "54000.00",
       "base_price": "450000.00",
       "final_price": "396000.00",
       "unit_code": "A-14-03",
       "client_id": "…uuid…"
     },
     "reason": "Муштарии такрорӣ, пардохти яакҷоя"
   }
   ```
4. **Policy resolve + snapshot:** engine band-ро аз рӯи `discount_pct` интихоб, step-ҳоро месозад ва
   `policy_snapshot` freeze мекунад (BR-APR-02). Booking/Contract → нарх дар вазъи **`PENDING`**
   (нархи тахфифёфта то тасдиқ фаъол нест).
5. **Auto-approve check:** агар band `steps: []` → `AUTO_APPROVED`, ба §8 (эффект) гузар.
6. **Activate step 1:** step 1 (`sales_head`, scope=branch, timeout 24h) → `ACTIVE`. Notification +
   WS ба approver-pool («дархости тахфифи нав: Unit A-14-03, 12%») → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).
7. **Decision сатҳи 1:** Sales head дар inbox (`GET /api/v1/approvals/inbox`) дархостро мебинад:
   base_price, discount, final_price, Client, reason. Ӯ `POST /api/v1/approvals/{id}/decisions` бо
   `If-Match: row_version`:
   - **APPROVE** → step 1 `APPROVED`. Агар band 1-сатҳа → request `APPROVED` (§8). Агар 2-сатҳа →
     step 2 (`company_admin`) `ACTIVE`, notification (қадами 6 такрор).
   - **REJECT** (`reason` ҳатмӣ) → request `REJECTED` (fail-fast), нарх аз `PENDING` бармегардад
     (§8, §11).
   - **REQUEST_CHANGES** (`reason` ҳатмӣ) → request `RETURNED`; manager метавонад бо тахфифи дигар
     **дархости нав** созад (kӯҳна `RETURNED` мемонад — BR-APR-11).
8. **Decision сатҳи 2** (танҳо band-и high): Company admin ҳамин тавр approve/reject мекунад.
   `APPROVE` дар охирин step → request `APPROVED`.
9. **Эффект (§8):** дар `APPROVED`/`AUTO_APPROVED` → event `approval.approved` → домени пайдоиш
   `approved_price`-ро бо тахфиф set мекунад ва snapshot дар price history месозад. Нарх аз `PENDING`
   ба фаъол мегузарад. Manager акнун метавонад Contract-ро идома диҳад.
10. **Иттилоъ:** requester notification мегирад («тахфиф тасдиқ/рад шуд») + WS `approvals:req:{id}`.

---

## 7. States (Ҳолатҳо)

### 7.1 `ApprovalRequest.status` (хоси discount)

Ҳолатҳо ва гузаришҳо аз engine → [../03-domains/approvals.md](../03-domains/approvals.md) §7.1;
ин ҷо маънии хоси discount:

| Status | Маънӣ дар контексти тахфиф | Таъсир ба нарх |
|---|---|---|
| `PENDING` | тахфиф ба тасдиқ фиристода шуд, дар занҷир | нарх `PENDING` (тахфиф фаъол нест) |
| `AUTO_APPROVED` | тахфиф зери floor, автоматӣ | нарх фавран татбиқ |
| `APPROVED` | ҳама сатҳ тасдиқ | `approved_price` бо тахфиф set + history |
| `REJECTED` | ягон approver рад кард | нарх ба base бармегардад (тахфиф бекор) |
| `RETURNED` | `REQUEST_CHANGES` — тахфифи дигар лозим | нарх `PENDING` бекор; дархости нав лозим |
| `CANCELLED` | manager бекор кард ё subject гум шуд | нарх `PENDING` бекор |
| `EXPIRED` | timeout/escalation тамом, қарор нашуд | нарх ба base бармегардад (fail-closed) |

### 7.2 Нархи subject (нуқтаи назари Booking/Contract)

```
base (approved_price аслӣ)
   │  manager тахфиф ворид, > threshold
   ▼
PENDING_DISCOUNT ──approval APPROVED──> DISCOUNTED (approved_price нав + history snapshot)
   │
   ├─ approval REJECTED / EXPIRED / CANCELLED ──> base (тахфиф бекор, нархи аслӣ)
   └─ approval RETURNED ──> base (manager дархости нав месозад)
```

> Muhим: то `APPROVED`, Contract бо нархи тахфифёфта **сохта намешавад** (BR-040). `PENDING_DISCOUNT`
> вазъи муваққатӣ дар Booking/Contract-и draft аст, на нархи расмӣ.

Каталоги ягонаи гузаришҳо → [../05-data/status-transitions.md](../05-data/status-transitions.md).

---

## 8. Events & effect (Event-ҳо ва эффект)

Engine event мебарорад; домени пайдоиш (`bookings`/`contracts`) консумери **idempotent** дорад
(`request_id` = idempotency key). Cross-domain фақат бо service + events (dependency rule).

| Event | Вақт | Эффект дар домени пайдоиш |
|---|---|---|
| `approval.submitted` | request PENDING | нарх `PENDING_DISCOUNT`; notification requester + Audit |
| `approval.step_activated` | step фаъол | notification/WS ба approver-pool |
| `approval.decided` | ҳар decision | Audit (actor/decision/reason/discount_value — BR-041) |
| `approval.approved` | ниҳоӣ approve/auto | `approved_price = base − discount`; snapshot дар price history; нарх фаъол |
| `approval.rejected` | reject | нарх → base; тахфиф бекор; notification requester |
| `approval.returned` | request_changes | нарх → base; requester бо reason огоҳ (дархости нав) |
| `approval.escalated` | timeout → escalation | notification ба `escalation_role` (company_admin) |
| `approval.expired` | SLA тамом | нарх → base (fail-closed); notification requester + admin |
| `approval.cancelled` | manager cancel / subject gone | нарх → base |

**Re-validation пеш аз эффект:** ҳангоми `approval.approved`, домени пайдоиш **дубора** месанҷад:
Unit то ҳол ҳамон Client-ро booked дорад? Base price тағйир наёфт? Contract ҳанӯз `SIGNED` нашуд?
Агар шароит тағйир ёфта бошад — эффект рад, `effect_failed` flag + alert ба requester/admin (§12).

WS канал: `approvals:req:{request_id}` (requester), `approvals:{user_id}` (approver) →
[../06-api/websocket-events.md](../06-api/websocket-events.md). Event schema → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).

---

## 9. Permissions (Иҷозатҳо)

Permission = `"domain.action"`, RBAC + scope. Матритса → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission | Амал | Scope |
|---|---|---|
| `sales.discount.request` | submit-и дархости тахфиф (аз Booking/Contract) | own / branch |
| `sales.discount.approve` | approve/reject/request_changes дар step-и тахфиф | branch (sales_head) / company (admin) |
| `sales.discount.cancel` | бекоркунии дархости худ (то тасдиқ) | own (requester) |
| `sales.discount.view` | дидани дархост/қарорҳо/history | own / branch / company |
| `approvals.configure` | танзими `discount_threshold`/band/`max_discount` | company |

**Санҷиши сегона дар decide** (аз engine): (1) permission `sales.discount.approve` + (2)
role/scope-и step-ро мувофиқ (sales_head дар ҳамон branch) + (3) **SoD** — requester наметавонад
approver бошад (BR-APR-03). `approvals.configure` **ҷудо** аз `approve` — то касе ки threshold-ро
паст мекунад, худаш тасдиқ накунад (анти-fraud, §12).

---

## 10. Validation (Санҷишҳо)

Пеш аз submit (домени пайдоиш) ва дар engine:

- `discount_pct ∈ [0, max_discount]`; `final_price = base − discount ≥ 0` (BR-042) → вагарна
  `422 invalid_discount`.
- Танҳо яке аз `discount_pct` **ё** `discount_amount`; агар ҳарду — санҷиши мувофиқат (
  `discount_amount == round(base × pct)`), номувофиқ → `422`.
- `discount_amount` = **Decimal**, currency-aware (TJS/USD), **НЕ float**; currency === нархи Unit
  (BR-APR-10) — вагарна `422 currency_mismatch` (MVP conversion нест, A-APR-3).
- Subject `Booking`/`Contract`-и draft дар ҳамон `company_id` вуҷуд дорад ва фурӯшшаванда
  (precondition 2–3).
- INV-APR-1: subject `DISCOUNT`-и `PENDING` надорад → `409 duplicate_pending_request`.
- Policy-и фаъол `(company, DISCOUNT)` мавҷуд; band барои `discount_pct` ёфт мешавад → вагарна
  `422 policy_not_found` / band-и норасо.
- SoD (INV-APR-5): `requested_by` дар approver-pool-и ягон step набошад (ширкати хурд → O-DA-1).
- Decision: танҳо дар step-и `ACTIVE`, аз approver-и eligible; `reason` **ҳатмӣ** барои
  `REJECT`/`REQUEST_CHANGES` (BR-APR-08/BR-041) → вагарна `422 reason_required`.
- `If-Match: row_version` дар decide/cancel; номувофиқ → `409 version_conflict`.

Хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

---

## 11. Edge cases (Ҳолатҳои канорӣ)

- **Тахфиф дар марзи threshold** (`discount_pct == discount_threshold`): инклюзивӣ/эксклюзивӣ буданро
  policy муайян мекунад — тест-и boundary (O-APR-8/O-DA-2). Пешфарз: `> threshold` → approval.
- **Manager тахфифро баъди submit тағйир медиҳад** (12% → 20%): дархости мавҷуд ба band-и дигар
  мувофиқ нест; домени пайдоиш дархости кӯҳнаро `CANCELLED` (`reason=amount_changed`) ва **нав**
  submit мекунад. Re-open нест (BR-APR-11).
- **Base price тағйир ёфт ҳангоми PENDING** (`PRICE_OVERRIDE`-и мувозӣ): `payload.base_price` дар
  request snapshot аст; ҳангоми эффект re-validate — агар base фарқ кунад, эффект рад + alert
  (§12), manager бо base-и нав дархости нав созад.
- **Тахфиф ба Unit-и sold шуда** (байни submit ва approve касе харид): re-validation эффектро рад,
  request `APPROVED` мемонад вале `effect_failed`; alert ба requester.
- **Contract пеш аз approve `SIGNED` шуд** (роҳи ғайримуқаррарӣ): эффект рад — тахфиф ба Contract-и
  имзошуда манъ (BR-051); тағйир = сторно + contract-и нав.
- **`discount_amount` бо ноаниқии round** (пул): ҳамеша Decimal, round-и муайян (HALF_UP, 2 рақам)
  ва снапшоти `final_price` — то UI ва backend як рақам диҳанд.
- **Ду approver ҳамзамон decide**: optimistic lock — аввалин ғолиб, дуюм `409` + refetch (§12).
- **Approver-pool холӣ** (sales_head нест дар branch): step фавран escalate ба company_admin; агар
  ӯ ҳам нест → `EXPIRED` + alert (O-APR-5/O-DA-3).
- **Requester = ягона approver** (ширкати хеле хурд): SoD → deadlock; ҳалли MVP: band барои чунин
  тахфиф `steps: []` (auto) ё escalation ба owner (O-DA-1).
- **Тахфифи манфӣ/наценка** (`discount_pct < 0`, яъне болобарии нарх): MVP берун аз доира — фақат
  тахфиф (`≥ 0`); наценка = `PRICE_OVERRIDE` (O-DA-4).
- **Тахфиф + booking expire**: агар Booking ҳангоми PENDING `EXPIRED` шавад, subject гум мешавад →
  `subject.status_changed` event → request `CANCELLED`.

---

## 12. Failure scenarios & rollback (Ноком ва бозгашт)

| Ҳолат | Рафтор | Коҳиш / rollback |
|---|---|---|
| Event `approval.approved` нафиристод (broker down) | request `APPROVED`, вале нарх татбиқ нашуд | outbox pattern + retry; reconciliation job тахфифи татбиқнашударо меёбад ва set мекунад |
| Эффект ноком (Unit sold / base тағйир / Contract signed) | эффект рад, request `APPROVED` мемонад | `effect_failed` flag + alert; нарх дар base; manager дархости нав месозад |
| Celery Beat кор накард (timeout scan) | step дар `ACTIVE` мемонад | Beat monitoring/alert; scan idempotent — баъди барқарорӣ ислоҳ |
| Дукарата коркарди `approval.approved` (at-least-once) | эҳтимоли татбиқи такрории тахфиф | consumer idempotent бо `request_id`; нарх idempotent set (як snapshot) |
| REJECT/EXPIRE — тахфиф бояд бекор | нарх ба base бармегардад | эффекти rejected/expired нархро аз `PENDING_DISCOUNT` ба base reset (§8) |
| Race: submit-и дубликати ҳамон subject | ду request PENDING | partial unique index (INV-APR-1) → дуюм `409` |
| Cross-tenant reach (approver-и ширкати дигар) | **CRITICAL** | tenant-scoped base manager + middleware; тест §14 → `404` |
| Manager cancel баъди step 1 approve, пеш аз step 2 | request `CANCELLED`; нарх base | cancel то ҳолати ниҳоӣ иҷозат; audit `source=user` |

**Rollback-и асосӣ:** тахфиф то `APPROVED` ҳеҷ гоҳ ба нархи расмӣ табдил намешавад
(`PENDING_DISCOUNT` муваққатӣ). REJECT/EXPIRE/CANCEL → reset ба base — ягон сторнои пулӣ лозим нест,
зеро Contract/Payment ҳанӯз бо ин тахфиф сохта нашуда буд. Агар тахфиф `APPROVED` шуда, Contract сохта
ва баъд бекор шавад — он гоҳ роҳи сторнои Contract амал мекунад ([../03-domains/contracts.md](../03-domains/contracts.md)), на ин workflow.

---

## 13. Idempotency & concurrency (Идемпотентӣ ва ҳамзамонӣ)

- **Submit idempotent:** `Idempotency-Key` дар `POST /approvals` + partial unique
  `(subject_type, subject_id, request_type) WHERE status='PENDING'` (INV-APR-1) → такрори submit
  дархости дубора намесозад, ҳамонро бармегардонад.
- **Decide concurrency:** optimistic lock (`If-Match: row_version`) дар request/step; ду approver
  дар як step → аввалин commit ғолиб, дуюм `409 version_conflict` ва refetch. Барои update-и нархи
  subject ҳангоми эффект → `SELECT FOR UPDATE` рӯи сатри Booking/Contract
  ([../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)).
- **Effect idempotent:** `request_id` = idempotency key; такрори `approval.approved` тахфифро ду бор
  татбиқ намекунад (як snapshot дар price history бо ҳамон `request_id`).
- **Sequential guard:** танҳо як step `ACTIVE` дар як вақт (INV-APR-4); step 2 то approve-и step 1
  фаъол намешавад — race-и байни сатҳҳо нест.
- **Immutable decision:** `ApprovalDecision` append-only (INV-APR-6) — UPDATE/DELETE манъ.

---

## 14. Audit (Аудит)

Append-only `audit_log` (BR-041, § engine §15). Ҳар амали discount сабт мешавад:

- **Амалҳо:** `discount.submit`, `discount.step_activated`, `discount.decision`
  (approve/reject/request_changes), `discount.escalated`, `discount.expired`, `discount.cancelled`,
  `discount.applied` (эффект), `discount.policy_changed`.
- **Fields:** `actor`, `company`, `branch`, `role`, `action`, `entity_type` (`ApprovalRequest`),
  `entity_id`, `old`, `new`, `reason`, `request_id`, `ip`, `user_agent`, `ts`, `source`
  (`user`/`system`/`escalation`/`reconciliation`).
- **Ҳатмӣ барои discount (BR-041):** `decision`, `reason` (барои REJECT/CHANGES), ва
  `discount_value` (`discount_pct`/`discount_amount`, `base_price`, `final_price`) дар `new`.
- **Delegation:** `on_behalf_of` (approver-и аслӣ) сабт мешавад.
- **Policy change (анти-fraud):** тағйири `discount_threshold`/`max_discount`/band → old/new-и `rules`
  ҳатман сабт (§12, threshold-и пасткардашуда = хатари сӯистифода).
- Audit **immutable** — таҳрир/ҳазф намешавад (ledger-like).

Threats → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 15. Security (муҳтасар)

- **Tenant isolation (CRITICAL):** approver-и ширкати дигар дархости тахфифи ин ширкатро надида ва
  decide карда наметавонад → `404` (на `403`, то мавҷудият ошкор нашавад). Тест §16.
- **SoD / анти-fraud:** manager ба тахфифи худ approve намедиҳад; `configure` ҷудо аз `approve`
  (§9); тағйири policy audit-шаванда. Ин пешгирии self-dealing аст (менеҷер ба худ/шарик тахфифи
  калон надиҳад).
- **BR-042 hard cap:** `max_discount` ва нархи ≥ 0 дар validation — ҳатто approver онро вайрон карда
  наметавонад (санҷиш ҳам дар submit, ҳам дар эффект).

---

## 16. Acceptance criteria (Меъёрҳои қабул)

- [ ] Тахфифи `≤ discount_threshold` (ё зери floor) → бе занҷир (auto/thin-path), сабт дар audit.
- [ ] Тахфифи `> discount_threshold` → `POST /approvals` (`DISCOUNT`) submit мешавад ва Contract бо
      нархи тахфифёфта **то `APPROVED` сохта намешавад** (BR-040).
- [ ] Band-и policy аз рӯи `discount_pct` интихоб: 1-сатҳа (`sales_head`) ё 2-сатҳа
      (`sales_head → company_admin`); занҷири сиккенсиалӣ; як `REJECT` → request `REJECTED`.
- [ ] `APPROVED`/`AUTO_APPROVED` → `approved_price = base − discount` set + snapshot дар price history
      (idempotent бо `request_id`); нарх аз `PENDING_DISCOUNT` фаъол мешавад.
- [ ] `REJECTED`/`EXPIRED`/`CANCELLED`/`RETURNED` → нарх ба base reset (тахфиф бекор), notification
      requester.
- [ ] `max_discount` ва нархи `≥ 0` риоя (BR-042) → `422 invalid_discount` дар вайронкунӣ.
- [ ] SoD: requester decide карда наметавонад (`403 self_approval_forbidden`); `configure` ≠ `approve`.
- [ ] Ҳар submit/decision/escalation/policy-change дар `audit_log` бо `actor`, `decision`, `reason`,
      `discount_value`, `old/new`, `request_id` (BR-041).
- [ ] INV-APR-1 (як `DISCOUNT`-и PENDING per subject), optimistic lock (`409`), decision immutable.
- [ ] Timeout → escalation (`company_admin`) → `EXPIRED` (fail-closed, D-APR-3); Beat scan idempotent.
- [ ] Tenant isolation: approver-и cross-tenant → `404`; тест сабз.
- [ ] Re-validation пеш аз эффект: Unit sold / base тағйир / Contract signed → эффект рад +
      `effect_failed` alert.

---

## 17. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-DA-1** — Ҳатто тахфифи зери threshold (агар floor > 0) `AUTO_APPROVED` сабт мешавад
  (traceability); тахфифи `0` бе сабти approval.
- **A-DA-2** — Subject-и тахфиф = Booking (`HELD`/`ACTIVE`) ё Contract-и `DRAFT`; тахфиф ба Contract-и
  `SIGNED` манъ.
- **A-DA-3** — `discount_pct` нисбат ба `approved_price`-и base ҳисоб мешавад (на нархи листӣ ё
  нархи бо andozi гуногун); round HALF_UP, 2 рақам.
- **A-DA-4** — Band-ҳои default: `≤5%` auto, `≤15%` → sales_head, `>15%` → sales_head + company_admin
  (танзимшаванда per company).

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-DA-1** — Ширкати хурд, ки sales manager = ягона нафар: тахфифро кӣ тасдиқ кунад (owner? auto?) —
  deadlock-и SoD.
- **O-DA-2** — Threshold инклюзивӣ ё эксклюзивӣ (муомила бо `discount == threshold`)? → O-APR-8.
- **O-DA-3** — Approver-pool холӣ (sales_head нест) → escalate ба кӣ ва fallback? → O-APR-5.
- **O-DA-4** — Тахфифи promo/кампания (ба гурӯҳи Unit) ва наценка (`< 0`) — Phase 2, механизми ҷудо?
- **O-DA-5** — Оё тахфиф метавонад бо `discount_amount`-и мутлақ (на фоиз) submit шавад ва threshold
  бо кадом воҳид (фоиз ё маблағ) муқоиса шавад дар як policy?

---

### Ҳуҷҷатҳои алоқаманд

- Engine → [../03-domains/approvals.md](../03-domains/approvals.md)
- Booking → [../03-domains/bookings.md](../03-domains/bookings.md) · Contract → [../03-domains/contracts.md](../03-domains/contracts.md) · Property/нарх → [../03-domains/properties.md](../03-domains/properties.md) · Finance → [../03-domains/finance.md](../03-domains/finance.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Concurrency → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Related workflows → [./booking-workflow.md](./unit-booking.md) · [./payment-workflow.md](./payment-processing.md)
