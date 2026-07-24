# Material request — раванди дархости масолеҳ (Site request → Approval → Issue / Procurement trigger)

> **Workflow-ҳуҷҷат** (не domain-spec). Ин ҷо **ҷараёни амалиётии end-to-end** тасвир мешавад:
> прораб/PM аз майдони сохтмон масолеҳ дархост мекунад → тасдиқ (approval) → санҷиши тавозун (stock check)
> → **хориҷкунӣ аз анбор (MaterialIssue)** ё, агар масолеҳ нест, **триггери харид (PurchaseRequest дар procurement)**.
> Модели пурраи маълумот, enum-ҳо, invariant-ҳо ва қоидаҳои домен → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md)
> (такрор намекунем — **link** мекунем).
>
> Матни асосӣ — тоҷикӣ (кириллӣ); истилоҳ — English (ҳамон тавре дар код); русӣ дар қавс ҷои фоиданок:
> (заявка на материалы), (отпуск/списание), (остаток), (резерв), (заявка на закупку).

> ⚠️ **PHASE — Operations (Phase 2), НЕ MVP (Phase 1 Core).**
> Тамоми занҷири `inventory`/`procurement` дар [../02-product/product-map.md](../02-product/product-map.md) ҳамчун **Operations** нишонагузорӣ шудааст.
> Ин ҳуҷҷат **forward-design** аст — интерфейсҳо ба доменҳои MVP (`Project`, `Branch`, `Company`, `File`, `audit_log`)
> ҳозир муайян мешаванд, вале татбиқ баъд аз Phase 1. Ихтилофи scope → Open Question **O-PROC-1**.

**Domains:** `inventory` (соҳиби ҳуҷҷат ва движение) + `procurement` (триггери харид) · **Layer:** operations · **Store:** PostgreSQL (shared DB + shared schema, ҳар сатр `company_id`).

Ҳуҷҷатҳои алоқаманд:
- Domain spec (соҳиб) → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) (§7.6 MaterialRequest, BR-13 reservation, INV-W1) · Procurement → [../03-domains/procurement.md](../03-domains/procurement.md) (PurchaseRequest, D-10)
- Construction (эҳтиёҷ аз ProjectStage/WorkPackage — future) → [../03-domains/construction.md](../03-domains/construction.md) · Properties (Project cost-center) → [../03-domains/properties.md](../03-domains/properties.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Approvals (умумӣ) → [../03-domains/approvals.md](../03-domains/approvals.md) · Discount-approval workflow (намунаи approval) → [./discount-approval.md](./discount-approval.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) (INV-W1/W3/W11)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events/outbox → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Background jobs → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md)
- Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Audit → [../03-domains/audit.md](../03-domains/audit.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсади workflow)

Тавсифи **як гардиши пурраи дархости масолеҳ** дар доираи як ширкат (Company/Tenant): аз пайдо шудани
эҳтиёҷ дар майдони сохтмон, тавассути тасдиқ (approval) ва санҷиши тавозун (stock check), то яке аз ду натиҷа:

1. **Issue-track (роҳи анбор):** масолеҳ дар анбор ҳаст → **MaterialIssue** сохта ва posted мешавад, тавозун кам мешавад, хароҷот ба `project_id` баста мешавад.
2. **Procurement-track (роҳи харид):** масолеҳ **нест** ё нокифоя → event `inventory.request.approved` домени `procurement`-ро триггер мекунад, ки **PurchaseRequest** созад (D-10). Харид дар ин workflow **сохта намешавад** — фақат триггер.

Ин workflow ҷавоб медиҳад:
- **Кӣ** дархост мекунад, **кӣ** тасдиқ мекунад, **кӣ** хориҷ мекунад — separation-of-duties (SoD, БР-8).
- Чӣ мешавад ҳангоми **partial fulfilment** (қисман хориҷ), **shortage** (норасоӣ) ва **substitution** (иваз бо масолеҳи дигар).
- Чӣ тавр **reservation** (резерв) тавозунро то issue нигоҳ медорад ва кай озод мешавад.
- Чӣ тавр **idempotency + pessimistic lock** дубора-списание ва manfӣ-шудани тавозунро пешгирӣ мекунанд.

**Хориҷ аз workflow:** сохтори анбор/номенклатура, WAC valuation, худи занҷири procure-to-pay (PR→PO→GRN→Invoice→Payment),
смета/budget-и лоиҳа → доменҳои мувофиқ ([../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md), [../03-domains/procurement.md](../03-domains/procurement.md), [../03-domains/construction.md](../03-domains/construction.md)).

---

## 2. Actors (Иштирокчиён)

Роллҳои дақиқ → [../02-product/user-roles.md](../02-product/user-roles.md); permission mapping → §8.

| Actor | Нақш дар workflow | Scope |
|---|---|---|
| **Foreman / Site engineer** (прораб) | месозад ва submit мекунад MaterialRequest; масолеҳро дар майдон қабул мекунад (`issued_to=project`) | project |
| **Project Manager (PM)** | approve/reject дархост; SoD ≠ созанда; ихтиёрӣ reserve stock | project |
| **Warehouse Manager** (мудири анбор) | approve (агар policy бор кунад), reserve, интихоби анбор-манбаъ | branch / warehouse |
| **Storekeeper** (кладовщик) | MaterialIssue месозад ва **post** мекунад; substitution-ро иҷро мекунад | warehouse |
| **Procurement Officer** | агар shortage → аз event PurchaseRequest мегирад (домени procurement) | company / branch |
| **Company Admin / Owner** | танзими approval threshold, min-stock policy, авто-reserve on/off | company |
| **System / Celery Beat** | stale-request cleanup, reservation-timeout release, low-stock re-check | — |
| **Outbox dispatcher** | фиристодани domain event баъди COMMIT (§7, §11) | — |

> **SoD (ҷудосозии ваколат):** `inventory.request.create` (Foreman) ≠ `inventory.request.approve` (PM/Wh Manager)
> ≠ `inventory.issue.post` (Storekeeper). Як нафар наметавонад ҳамаро иҷро кунад — зидди фирори мол (§14, [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 3. Trigger (Оғозгар)

| # | Trigger | Оғози ҷараён |
|---|---|---|
| T1 | Прораб дар майдон масолеҳ лозим дорад | `POST /api/v1/material-requests` → `draft` (§5, happy path) |
| T2 | Аз ProjectStage/WorkPackage (construction) эҳтиёҷ ба масолеҳ ҳисоб шуд | pre-filled MaterialRequest (Assumption A-MR-1, future) |
| T3 | Дархости фаврӣ (urgent) дар вақти корӣ | ҳамон `create` бо `priority=urgent` → notification-и зудтар (§7) |
| T4 | Reorder/low-stock сигнал (`inventory.stock.low`) | **procurement**-track, на ин workflow (маълумот, §9 EC-6) |

**Пешзамина:** Warehouse, Material (номенклатура) ва StockBalance аллакай вуҷуд доранд ([../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §6).

---

## 4. Preconditions (Пешзаминаҳо)

1. Актор дорои **Membership**-и фаъол дар Company ва scope-и мувофиқ аст (§8).
2. **`project_id`** муайян ва дар ҳамон `company_id` аст (INV-W5 tenant guard) — дархост бе Project қабул намешавад (§6 V1).
3. Ҳар сатр ба **Material**-и мавҷуд (ё free-text бо `material_id=null` — Open Question O-MR-2) ва **UoM**-и дуруст ишора мекунад.
4. Барои роҳи issue — камаш як **Warehouse**-и дастрас дар branch/project вуҷуд дорад.
5. Barои роҳи procurement — домени `procurement` фаъол (Phase 2) ё event дар outbox мемонад то consumer тайёр шавад.

---

## 5. Steps (Қадамҳо — happy path + procurement branch)

> Роҳи асосӣ: **Site request → approval → stock check → issue**. Агар stock check норасоӣ нишон диҳад → **procurement trigger**.

1. **Create (Foreman).** `POST /api/v1/material-requests` бо `project_id`, `needed_date`, `priority`, `lines[]` (`material_id`, `qty_requested`, `uom_id`, `note?`).
   → ҳолат **`draft`**. Ҳанӯз ба тавозун таъсир надорад.
2. **Submit (Foreman).** `POST /material-requests/{id}/submit`. Guard: ≥1 сатр, ҳар line `qty_requested > 0`.
   → **`submitted`**. Event `inventory.request.submitted`; notification ба PM (§7).
3. **Approval (PM / Wh Manager).** Тафтиши эҳтиёҷ ва (ихтиёрӣ) budget hint. Ду роҳ:
   - `POST /material-requests/{id}/approve` → **`approved`**. Агар `auto_reserve=true` (policy) → **reservation** (§10, BR-13): `qty_reserved += min(qty_requested, qty_available)` тавассути `SELECT FOR UPDATE` рӯи StockBalance.
   - `POST /material-requests/{id}/reject` бо `reason` → **`rejected`** (терминал).
4. **Stock check (System, ҳангоми approve ва боз ҳангоми issue).** Барои ҳар line ҳисоб мешавад:
   `shortage = max(0, qty_requested − qty_available_at_preferred_wh)`.
   - Агар `Σ shortage == 0` → тамоми дархост қобили issue аст → қадами 5.
   - Агар `shortage > 0` → қадами 6 (procurement branch) барои қисми норасо; қисми дастрас ба issue меравад (partial).
5. **Issue (Storekeeper).** `POST /material-issues` (body: `warehouse`, `request_id`, `project_id`, `lines[]`) → `draft`; сипас
   `POST /material-issues/{id}/post` бо **`Idempotency-Key`**. Дар транзаксия:
   - `SELECT FOR UPDATE` рӯи StockBalance-и ҳар line → санҷиши **no-negative** (INV-W1, BR-4).
   - Сохтани `StockMovement(type=issue, qty_base<0)`, навсозии `qty_on_hand`, озод кардани `qty_reserved` барои миқдори issue-шуда.
   - Навсозии `qty_fulfilled` дар MaterialRequest.
   → MaterialRequest ба **`partially_fulfilled`** (агар боз мондааст) ё **`fulfilled`** (агар `qty_fulfilled == qty_requested` барои ҳама line).
   Events: `inventory.issue.posted`, `inventory.stock.balance_changed`, `inventory.request.fulfilled`.
6. **Procurement trigger (norasoӣ).** Ҳангоми `approve` (ё баъди partial issue) агар `shortage > 0`:
   → event **`inventory.request.approved`** бо payload `{request_id, project_id, shortage_lines[]}`.
   Домени `procurement` онро consume мекунад ва (D-10) **PurchaseRequest** месозад. Ин workflow **PO/харид намесозад** — фақат триггер.
   MaterialRequest дар **`approved`** / **`partially_fulfilled`** мемонад то мол омада, issue шавад.
7. **Close.** Вақте ки ҳама line пурра fulfilled шуд → **`fulfilled`** (терминал). Агар дигар лозим нест → `cancel` (§6 EC).

```text
                 create        submit         approve            issue(full)
  [—] ─────────► draft ──────► submitted ───► approved ─────────► fulfilled
                                  │              │  │
                             reject│        partial│  │shortage>0
                                  ▼         issue  ▼  ▼
                              rejected   partially_   inventory.request.approved
                                        fulfilled ──────► procurement.PurchaseRequest (D-10)
       cancel (submitted|approved|partially_fulfilled) ─► cancelled  (резерв озод)
```

---

## 6. States (Ҳолатҳо — state table)

Манбаи қатъӣ → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §7.6 ва [../05-data/status-transitions.md](../05-data/status-transitions.md). Ин ҷо workflow-view.

| # | From | To | Trigger | Guard | Actor | Side-effect |
|---|---|---|---|---|---|---|
| MR1 | — | `draft` | `create_request` | `project_id` муайян + tenant | Foreman | — |
| MR2 | `draft` | `submitted` | `submit` | ≥1 line, `qty>0` | Foreman | event `.submitted`, notify PM |
| MR3 | `submitted` | `approved` | `approve` | SoD ≠ созанда | PM / Wh Manager | ихтиёрӣ reserve (BR-13); stock check |
| MR4 | `submitted` | `rejected` | `reject` | `reason` пур | PM | терминал |
| MR5 | `approved` / `partially_fulfilled` | `partially_fulfilled` | `issue` (қисман) | no-negative per line | Storekeeper | MaterialIssue posted |
| MR6 | `approved` / `partially_fulfilled` | `fulfilled` | `issue` (пурра) | `qty_fulfilled == qty_requested` (ҳама line) | Storekeeper | резерв озод; терминал |
| MR7 | `submitted` / `approved` / `partially_fulfilled` | `cancelled` | `cancel` | reason; на пас аз пурра-issue | Foreman / PM | резерв озод; терминал |

**Терминалҳо:** `rejected`, `fulfilled`, `cancelled`. Аз онҳо гузариш нест (BR-immutable).
`fulfilled`/`cancelled` танҳо тавассути **reversal**-и MaterialIssue (Return/Adjustment) дар домени inventory ислоҳ мешаванд, на таҳрири MaterialRequest.

---

## 7. Events (Domain events)

Шина/қарордод → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); WS-нома → [../06-api/websocket-events.md](../06-api/websocket-events.md). Ҳама event **баъди COMMIT** тавассути outbox (transactional outbox) фиристода мешаванд.

| Event | Кай | Payload (қисқа) | Истеъмолкунандагон |
|---|---|---|---|
| `inventory.request.submitted` | MR2 | `{request_id, project_id, priority, line_count}` | notification (PM), dashboard |
| `inventory.request.approved` | MR3 | `{request_id, project_id, shortage_lines[]}` | **procurement (D-10)**, notification (Storekeeper), WS `project:{id}` |
| `inventory.request.rejected` | MR4 | `{request_id, reason}` | notification (Foreman) |
| `inventory.request.fulfilled` | MR6 | `{request_id, project_id}` | dashboard, cost-reporting |
| `inventory.request.cancelled` | MR7 | `{request_id, reason}` | notification |
| `inventory.issue.posted` | MR5/6 | `{issue_id, request_id, project_id, total_cost}` | project cost-reporting, audit |
| `inventory.stock.balance_changed` | пас аз post | `{warehouse_id, material_id, qty_available}` | WS `stock:{warehouse_id}`, dashboard |

**Consumed:**
- `procurement.purchase_request.created` (аз шохаи харид) → дар MaterialRequest линки `linked_pr_id` навишта мешавад (traceability).
- `inventory.receipt.posted` (мол омад) → notification ба Storekeeper/Foreman: "акнун issue кардан мумкин".

Огоҳиномаҳо (submit, approve, reject, мол омад) → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

---

## 8. Permissions (Иҷозатҳо)

Формат: `domain.action` (RBAC + scope). Пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission | Амал дар workflow | Роли асосӣ |
|---|---|---|
| `inventory.request.create` | create + submit MaterialRequest | Foreman |
| `inventory.request.approve` | approve / reject (SoD ≠ create) | PM / Warehouse Manager |
| `inventory.request.fulfill` | issue кардани дархост | Storekeeper |
| `inventory.issue.create` / `.post` | сохтан ва post-и MaterialIssue | Storekeeper |
| `inventory.stock.view` | дидани тавозун ҳангоми stock check | Foreman, PM, Storekeeper |
| `procurement.request.create` | (домени дигар) сохтани PurchaseRequest аз event | Procurement Officer / system |

**Scope guard:** Foreman танҳо дар `project`-и худ дархост месозад; Storekeeper танҳо аз `warehouse`-и худ issue мекунад; ҳама амал зери `tenant(company_id)` (cross-tenant = CRITICAL, [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 9. Validation (Санҷишҳо)

Формати ягонаи хато → [../06-api/errors.md](../06-api/errors.md).

| # | Майдон / қоида | Санҷиш | Хато (envelope code) |
|---|---|---|---|
| V1 | `project_id` | муайян + ҳамон company | `project_required` / `tenant_mismatch` (422/403) |
| V2 | `lines` | ≥1 сатр ҳангоми submit | `empty_request` (422) |
| V3 | `qty_requested` | `> 0` per line | `invalid_quantity` (422) |
| V4 | `uom_id` | ҳамон dimension бо Material (BR-6) | `uom_conversion_error` (422) |
| V5 | `material_id` | мавҷуд ё free-text иҷозат (O-MR-2) | `material_not_found` (422) |
| V6 | approve SoD | approver ≠ creator | `sod_violation` (403) |
| V7 | issue no-negative | `qty_issue ≤ qty_available` (INV-W1, BR-4) | `insufficient_stock` (409) |
| V8 | state guard | амал мувофиқи ҳолати ҷорӣ (§6) | `invalid_state_transition` (409) |
| V9 | reject/cancel | `reason` пур | `reason_required` (422) |
| V10 | post такрор | `Idempotency-Key` такрор → натиҷаи аввал | (аз idempotency store) |
| V11 | edit баъди submit | header фақат дар `draft` таҳрир | `document_immutable` (409) |

---

## 10. Idempotency & Concurrency (Идемпотентӣ ва ҳамзамонӣ)

Қарордод → [../06-api/idempotency.md](../06-api/idempotency.md); concurrency-и inventory → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §9.

- **Idempotency-Key ҳатмӣ** барои `POST /material-issues/{id}/post` ва `/approve` (агар reserve мекунад) — retry-и шабака ду списание/ду резерв насозад. Такрор → ҳамон response-и аввал.
- **Reservation (BR-13):** ҳангоми `approve` бо `auto_reserve`, `qty_reserved` дар StockBalance зиёд мешавад дар транзаксия бо **`SELECT FOR UPDATE`**; `qty_available = qty_on_hand − qty_reserved`, ҳамеша `qty_reserved ≤ qty_on_hand` (INV-W11).
- **Pessimistic lock ҳангоми post:** posting-и MaterialIssue StockBalance-и ҳар line-ро `SELECT FOR UPDATE` мекунад — no-negative бехато зидди race (ду issue ҳамзамон аз як тавозун).
- **Optimistic locking header:** таҳрири `draft` бо `If-Match: <row_version>` → `409 version_conflict` агар ду actor ҳамзамон таҳрир кунанд.
- **Reservation timeout (Celery Beat):** резерви `approved`-и кӯҳна (масалан > `reservation_ttl`, Assumption A-MR-3) авто озод мешавад то тавозун банд намонад; event `inventory.stock.balance_changed`.
- **Double-approve:** гузариш аз `submitted` танҳо як бор; такрор → `409 invalid_state_transition` (idempotent аз рӯи ҳолат).

---

## 11. Audit (Аудит)

Append-only `audit_log` → [../03-domains/audit.md](../03-domains/audit.md). Ҳар гузариш як сатр:
`actor, company, branch, role, action, entity_type=material_request|material_issue, entity_id, old(state), new(state), reason, request_id, ip, user_agent, ts, source`.

Амалҳои **ҳатман** аудитшаванда: `create`, `submit`, `approve` (бо `reserved_qty`), `reject` (бо `reason`), `issue.post` (бо `qty`, `movement_id`), `cancel`, ва **auto-release**-и reservation (source=`system`).
StockMovement худаш immutable ledger аст (BR-2) — тавозун ҳамеша ба движение reconcilable (INV-W3, reconciliation job).

---

## 12. Edge cases (Ҳолатҳои канорӣ)

| # | Ҳолат | Рафтор |
|---|---|---|
| EC-1 | **Partial fulfilment** | қисми дастрас issue мешавад → `partially_fulfilled`; норасоӣ → procurement (§5.6) |
| EC-2 | **Substitution** (иваз бо масолеҳи дигар) | Storekeeper дар MaterialIssue `substitute_material_id` месабтад; MaterialRequest line `note`-и substitution мегирад; approval-и иловагӣ агар policy бор кунад (Assumption A-MR-4) |
| EC-3 | **Multi-warehouse** (масолеҳ дар якчанд анбор) | stock check аввал `preferred_warehouse`, сипас дигар анборҳои branch; issue метавонад аз якчанд анбор бошад (split) |
| EC-4 | **Urgent** | `priority=urgent` → SLA-и кӯтоҳтари approval, notification-и push фаврӣ ([../02-product/notification-matrix.md](../02-product/notification-matrix.md)) |
| EC-5 | **Duplicate request** (ду прораб як масолеҳ) | ҳушдори "мушобеҳ мавҷуд" дар UI (soft), вале блок нест; dedup дастӣ |
| EC-6 | **Low-stock ҳангоми request** | `inventory.stock.low` алоҳида procurement-ро триггер мекунад; ин workflow фақат request-и худро идора мекунад |
| EC-7 | **Проект баста/архив** | request дар архиви Project → `422 project_closed` ҳангоми create |
| EC-8 | **Free-text material** (номенклатура нест) | O-MR-2: ё блок, ё `material_id=null` бо `free_text_name` то каталог сохта шавад |

---

## 13. Failure scenarios & rollback (Хатогиҳо ва бозгашт)

| # | Нокомӣ | Рафтор / rollback |
|---|---|---|
| F1 | **Post-и MaterialIssue дар нимаи транзаксия афтид** | тамоми транзаксия ROLLBACK — StockMovement насохта, `qty_on_hand`/`qty_fulfilled` тағйир намеёбад; retry бо ҳамон `Idempotency-Key` бехатар |
| F2 | **No-negative вайрон** (тавозун нокифоя ҳангоми post) | `409 insufficient_stock`; ҳеҷ движение не; Storekeeper миқдорро кам мекунад ё procurement интизор |
| F3 | **Event `inventory.request.approved` дар outbox мондааст** (procurement офлайн) | at-least-once dispatch; PurchaseRequest баъдтар сохта мешавад; idempotency дар consumer (dedup аз рӯи `request_id`) |
| F4 | **Ду post-и ҳамзамон аз як тавозун** | `SELECT FOR UPDATE` дуюмро сериал мекунад; агар available тамом шуд → `409` барои дуюм |
| F5 | **Approve вале мол баъд гум/испорчен шуд** | issue наметавонад post шавад → request дар `approved`; Adjustment(out) дар inventory тавозунро ислоҳ мекунад, request `cancel` ё дубора-source |
| F6 | **Reversal-и issue** (масолеҳ баргашт) | тавассути **Return/Adjustment** дар домени inventory (движени муқобил), на таҳрири MaterialRequest — ledger immutable (BR-2) |
| F7 | **Compensating action барои сохта-PR** | агар request баъди триггер `cancel` шуд → event `inventory.request.cancelled`; procurement PurchaseRequest-ро `cancel`/link мекунад (saga jic, [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)) |

---

## 14. Security (Амният)

- **SoD ҳатмӣ:** create ≠ approve ≠ post (§2, §8) — зидди фирори мол/сохтакории тавозун ([../08-security/threat-model.md](../08-security/threat-model.md), inventory §14).
- **Tenant isolation:** ҳар query бо `company_id` (TenantScopedManager); cross-tenant material/warehouse reach = CRITICAL, блоки қатъӣ.
- **Scope enforcement:** Foreman берун аз `project`-и худ request сохта наметавонад; Storekeeper берун аз `warehouse`-и худ post карда наметавонад.
- **Cost-data:** `avg_cost`/valuation дар issue танҳо бо `inventory.cost.view` намоиш дода мешавад (маълумоти ҳассос).
- **Audit-и ҳатмӣ:** approve/reject/issue/cancel бо `reason`, `request_id`, `ip` — traceability-и пурра.

---

## 15. Performance (Иҷроиш)

- **Stock check** аз StockBalance projection (index рӯи `company_id, warehouse_id, material_id`) — на ҷамъи движение дар вақти воқеӣ.
- **Post** дар як транзаксияи кӯтоҳ (lock-и StockBalance) — lock-ро зуд озод кунед; batch line-ҳо дар як транзаксия.
- **List/history** cursor-based pagination (миллионҳо StockMovement) → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §9.
- **Notification/event** async тавассути outbox + Celery — post-и корбарро блок намекунад.

---

## 16. Testing (Санҷиш — acceptance-ро дастгирӣ мекунад)

- **State-machine:** ҳар гузариши §6 (иҷозатдодашуда ва манъшуда → `409`).
- **SoD:** approve аз ҷониби созанда → `403 sod_violation`.
- **No-negative:** post-и зиёда аз available → `409 insufficient_stock`, ҳеҷ движение.
- **Idempotency:** ду `post` бо як key → як StockMovement, ҳамон response.
- **Concurrency:** ду post-и ҳамзамон аз як тавозун → яке муваффақ, дигаре `409`.
- **Procurement trigger:** shortage → маҳз як `inventory.request.approved` event, консюмер PurchaseRequest месозад (dedup).
- **Reservation:** approve резерв мекунад; cancel/timeout озод мекунад; `qty_reserved ≤ qty_on_hand` ҳамеша.
- **Tenant:** request/issue байни ду company → блок.

---

## 17. Risks (Хатарҳо)

| Хатар | Таъсир | Mitigation |
|---|---|---|
| Тавозуни нодуруст (движение аз берун) | issue блок ё manfӣ | reconciliation job (INV-W3) + Adjustment/Count |
| Резерв гумшуда (request фаромӯш шуд) | тавозун банд мемонад | reservation timeout auto-release (§10) |
| SoD дар ширкати хурд (як нафар ду рол) | суистеъмол | policy: ҳадди аққал 2-eyes, ё approval аз болотар; ҳушдор дар audit |
| Procurement офлайн (Phase 2 ноомода) | shortage бе харид | event дар outbox мемонад; MVP-lite: PO дастӣ (O-PROC-1) |
| Free-text material каталогро ифлос мекунад | номенклатураи бетартиб | O-MR-2: normalization/merge-и баъдӣ |

---

## 18. Open questions & Assumptions

**Open questions** ([../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-PROC-1** — Оё занҷири минималии `PurchaseRequest→PO→GoodsReceipt` дар MVP-lite меояд ё пурра Phase 2?
- **O-MR-1** — Approval threshold барои MaterialRequest аз рӯи чӣ (amount / qty / material category)?
- **O-MR-2** — Free-text material (номенклатура нест) иҷозат аст ё блоки қатъӣ?
- **O-MR-3** — Reservation-и авто ҳангоми approve пешфарз on ё off?

**Assumptions** ([../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-MR-1** — Construction (ProjectStage/WorkPackage) метавонад MaterialRequest-и pre-filled созад (future).
- **A-MR-2** — Як MaterialRequest = як Project; multi-project request нест (соддагӣ).
- **A-MR-3** — `reservation_ttl` пешфарз (масалан 72 соат) то авто-release; танзими company-level.
- **A-MR-4** — Substitution метавонад approval-и иловагӣ талаб кунад агар нарх/навъ фарқи ҷиддӣ дорад.

---

## 19. Decisions (қарорҳои workflow — rationale / trade-off / risk / alternative)

**D-MR-A. MaterialRequest ≠ PurchaseRequest (два разных объекта, D-10).**
- **Rationale:** дархости дохилӣ (заявка) аз майдон ба анбор ≠ дархости харид ба таъминкунанда; scope, approver ва ledger фарқ мекунанд.
- **Trade-off:** ду объект + маппинг (event) ба ҷои як — мураккабии бештар.
- **Risk:** траса гум шавад (кадом PR аз кадом MR). → Mitigation: `linked_pr_id` дар MaterialRequest (§7 consumed).
- **Alternative:** як объекти ягона бо `type` — рад шуд: SoD ва домен-жудоӣ вайрон мешавад.

**D-MR-B. Триггер тавассути domain event, на direct call ба procurement.**
- **Rationale:** dependency rule (modular monolith) — inventory ба procurement direct reach намекунад; фақат event.
- **Trade-off:** eventual consistency (PR дарҳол сохта намешавад).
- **Risk:** event гум/такрор. → Mitigation: transactional outbox at-least-once + dedup дар consumer (F3).
- **Alternative:** synchronous service call — рад шуд: coupling ва future service-extraction-ро мушкил мекунад.

**D-MR-C. Issue = ledger immutable; ислоҳ = reversal, на edit.**
- **Rationale:** мувофиқ бо принсипи умумии BuildHub (Payment/Stock immutable ledger) — reconcilable, аудитшаванда.
- **Trade-off:** ислоҳ ду сатр (движени муқобил) мегирад, на update.
- **Risk:** корбар edit интизор аст. → Mitigation: UI-и Return/Adjustment равшан.
- **Alternative:** mutable movement — рад шуд: тавозун ба ledger reconcilable намемонад (INV-W3).

---

## 20. Acceptance criteria (Меъёрҳои қабул)

1. Foreman метавонад MaterialRequest бо `project_id` ва ≥1 line созад ва submit кунад; бе project → рад (V1).
2. PM/Wh Manager approve/reject мекунад; **созанда наметавонад худаш approve кунад** (SoD, `403`).
3. Ҳангоми approve stock check иҷро мешавад; агар масолеҳ ҳаст → issue мумкин; агар нест → маҳз як `inventory.request.approved` event procurement-ро триггер мекунад (PurchaseRequest сохта мешавад).
4. Storekeeper MaterialIssue-ро **post** мекунад: тавозун кам, `StockMovement(issue)` сохта, `qty_fulfilled` навсозӣ, MaterialRequest → `partially_fulfilled`/`fulfilled`.
5. Post-и зиёда аз available → `409 insufficient_stock`, **ҳеҷ движение** сохта намешавад (no-negative, INV-W1).
6. Ду post бо як `Idempotency-Key` → **як** StockMovement; ду post-и ҳамзамон → яке `409` (pessimistic lock).
7. `cancel` дар `submitted`/`approved`/`partially_fulfilled` резервро озод мекунад; `fulfilled`/`rejected`/`cancelled` терминал — гузариш нест.
8. Ҳар гузариш дар `audit_log` (append-only) бо `actor, reason, request_id` сабт мешавад.
9. Ҳама амал зери tenant guard — MaterialRequest/Issue-и байни ду company имконнопазир.
10. Reversal-и issue танҳо тавассути Return/Adjustment (домени inventory), на таҳрири MaterialRequest.
