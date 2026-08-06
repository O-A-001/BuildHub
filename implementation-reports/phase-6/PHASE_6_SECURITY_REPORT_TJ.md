# Phase 6 — Ҳисоботи амният ва аудити мухолифатӣ

**Шоха:** `feat/phase-6-procurement-warehouse`

Phase 6 қарордодҳои амниятии Phase 1–5-ро такрор мекунад (tenant-isolation 404,
`HasPermission`, optimistic locking 409, audit append-only, ws-ticket) ва бар
болои он **аудити мухолифатӣ** гузаронида шуд: **46 агенти мустақил**, ки
вазифаашон ШИКАСТАНИ система буд, на тасдиқи он.

---

## 1. Натиҷаи аудит — 38 бозёфт

| Сатҳ | Шумора | Ҳолат |
|---|---|---|
| CRITICAL | 4 | **ҳама ислоҳ + назорати мусбат (тест)** |
| HIGH | 9 | **ҳама ислоҳ + назорати мусбат (тест)** |
| MEDIUM/LOW | 25 | қисман ислоҳ; боқимонда ҳамчун кори кушод дар HANDOFF §5 |

Кластерҳо: муҳаррики тасдиқ · яклухтии ledger-и захира · tenant/амният ·
пайвасти иҷозат дар frontend · дақиқии пул/миқдор · false-PASS-и гейтҳои CI ·
runtime/production. Файли пурраи бозёфтҳо дар бойгонии аудит нигоҳ дошта мешавад.

## 2. Чор бозёфти CRITICAL ва ислоҳашон

| # | Бозёфт | Ислоҳ (файл:сатр) |
|---|---|---|
| C1 | `SupplierReturnViewSet` action-и `dispatch` методи `APIView.dispatch`-ро мепӯшонд — ТАМОМИ `/warehouse/supplier-returns/` БЕ аутентификатсия ба коди action меафтод | Метод ба `dispatch_return` иваз шуд, URL-и берунӣ нигоҳ дошта шуд (`views_receiving.py:292–294`, `url_path="dispatch"`); харитаи иҷозат навсозӣ (`:234`) |
| C2 | Занҷири тасдиқ ҳеҷ гоҳ иҷро намешуд — як имзо тамоми занҷирро мебаст, тасдиқкунандаи таъиншуда санҷида намешуд | `advance_chain` (`services_approvals.py:185–297`): тартиби қадамҳо, гурӯҳҳои параллелӣ, мувофиқати approver (`_membership_matches_step`:332), хатои `approval_step_mismatch`; `reset_chain`:300 дар resubmit |
| C3 | Reversal-и нисфи ҷуфти transfer захираи фантомӣ месохт | `transfer_pair_id` дар post (`services_stock.py:696–699`); `_reverse_transfer_pair`:515–554 ҳарду тарафро зери қулф дар ЯК transaction бармегардонад; ҷуфти беистинод рад мешавад |
| C4 | Amendment-и PO бе validation, бе тасдиқи такрорӣ, бо KeyError→500 | Serializer-и қатъӣ бо `UUIDField`+`DecimalField` (`serializers_orders.py:233–257`); болоравии маблағ зери сиёсат → `procurement.approve` ҳатмист (`services_orders.py:552–579`); `id`-и набуда → 400 (`:488–495`) |

## 3. Нӯҳ бозёфти HIGH (мухтасар)

| # | Бозёфт | Ислоҳ |
|---|---|---|
| H1 | Idempotency сатри REJECTED-ро ҳамчун «тасдиқ» реюз мекард | `_require_same_decision` (`services_approvals.py:318–329`) → 409 Conflict |
| H2 | Худ-тасдиқ зери ҳадди сиёсат мегузашт | `ensure_decision_guards`:72–102 БЕШАРТ иҷро мешавад, ҳатто бе policy (`services_requests.py:295`, `services_orders.py:303`) |
| H3 | `StockCountLine` майдони serial надошт — variance ба slot-и нодуруст | Майдони `serial` (`models_stock.py:576`, мигратсияи `0006_stock_integrity`), snapshot ва post бо serial |
| H4 | Reversal бо default-location-ҳо slot-и дигарро мезад | `resolved_to/from_location` дар post сабт ва дар reversal истифода мешавад (`services_stock.py:290–299`, `:600–601`) |
| H5 | Reversal-и мустақими ҳаракати ҳуҷҷатдор (GRN/Issue) ҳуҷҷат ва ledger-ро абадан ҷудо мекард | Гарди `reference_type` → `stock_movement_reversal_invalid` бо `use_instead` (`services_stock.py:496–507`) |
| H6 | `create_consumption`/`create_material_return` бе қулф — race ба воридоти фантомӣ | `_locked_issue_lines` (`services_issues.py:409–424`, order_by pk + select_for_update); `receive_material_return` зери қулф аз нав месанҷад (`:656–673`) |
| H7 | Таъини таҷҳизот корбари ширкати ДИГАРро қабул мекард | `guard_active_member(company, user, field="responsible")` дар қабати service (`services_equipment.py:151–153`) |
| H8 | Тугмаи Award-и RFQ иҷозати нодуруст месанҷид (frontend approve vs backend manage) | Ҳарду тараф `procurement.manage` (`constants.ts:300–306` ↔ `views_requests.py:359`) |
| H9 | Award аз миқдори воқеан пешниҳодшудаи нархнома зиёд шуда метавонист | Ҷамъи award ба ҳар сатри нархнома ≤ `quantity` (`services_requests.py:686–697`) + `ck_rfq_line_awarded_within_qty` |

## 4. Назорати мусбат (positive control)

Ислоҳҳо на «бо чашм», балки бо тестҳое, ки ПЕШ аз ислоҳ сурх буданд:

* `tests/test_procurement_approvals_audit.py` — 10 тест (занҷири қадам-ба-қадам,
  reject-резюм, худ-тасдиқ зери ҳад, amendment-и болоравӣ, award-и барзиёд).
* `tests/test_warehouse_stock_integrity.py` — 17 тест (ҷуфти transfer дуҷониба,
  reversal-и ҳарду тараф, serial-и count, default-location, factor-и табдил,
  reversal-и ҳуҷҷатдор, re-check-и return зери қулф).
* `tests/test_phase6_tenant_security_runtime.py` — 12 тест (auth-и supplier-returns
  бо санҷиши мавҷудияти route, responsible-и бегона, калиди кэши analytics).
* Frontend: `app/features/procurement/__tests__/constants.test.ts` — award танҳо бо
  `manage` намоён, гузаришҳои rejected/approved/partially_delivered бо backend баробар.

## 5. Бозёфтҳои MEDIUM-и ислоҳшуда (интихоб)

* Ҳамаи 8 номувофиқии иҷозат/гузариш дар frontend (waste, issues/consumption/returns
  approve, supplier-returns, receipts reverse, MovementDetailView, RFQ/PR/supplier/PO
  transition matrices) — акнун бо backend АЙНАН баробаранд (ҷадвали муқоиса дар
  тестҳои constants ва permission-wiring).
* Калиди кэши `/warehouse/analytics/stock/` акнун date_from/date_to/project-ро дар
  бар мегирад (`services_analytics.py:144–161`) — echo-и филтри дархости дигар нест.
* Reversal ба таҳрири factor-и `UnitConversion` имун аст — `posted_base_quantity`
  дар лаҳзаи post сабт мешавад (`services_stock.py:586–587`).
* `reverse_receipt` ҳангоми мавҷудияти SupplierReturn-и фаъол баста мешавад
  (тест `test_reverse_receipt_blocked_by_active_supplier_return`).

## 6. Боқимондаҳои бошуурона (medium/low, кушода)

Дар HANDOFF §5 номбар шудаанд; муҳимтаринҳо: N+1-и `get_depth` дар рӯйхати
locations/categories (ҳад: умқи ≤5/≤4), гуруснагии batch дар `notify_low_stock`,
`covered`-и берун аз tenant_limit дар notify-таскҳо, оракули мавҷудияти FK-филтрҳо
(200 холӣ vs 400), ратчети coverage дар 89 монд, 18/24 spec-и E2E бе браузер.

## 7. Қабати пойгоҳӣ (ҳамон қарордодҳои Phase 1–5)

* **Tenant:** ҳамаи 65 модел аз `InventoryModel`; cross-tenant → 404; FK-ҳои
  байниҳуҷҷатӣ бо `_check_tenant`/`guard_active_member`; кодҳои
  `procurement_wrong_tenant`/`warehouse_wrong_tenant`.
* **Иҷозат:** 12 коди нав, `_PROCUREMENT_MANAGE` БЕ `approve` (ҷудоии вазифаҳо —
  SoD); action-и бехарита deny (`_PERMISSION_DENY_ALL`).
* **Қулф ва версия:** `expected_version` дар ҳар mutation; гейти
  `test_versioning_lock_sql.py` моделҳои нави Phase 6-ро ХУДКОР фаро мегирад
  (ҷорӯб аз рӯи `row_version`).
* **Audit:** ҳар амал `audit.record(...)`; `ApprovalDecision` ва
  `EquipmentMeterReading` append-only; бекоршавии тасдиқ ошкоро сабт мешавад
  (`<PR>.approval_invalidated`, `services_requests.py:401–412`).
* **Realtime:** ҳама рӯйдодҳо дар канали `company.<id>`; auth танҳо ws-ticket.
* **PII:** `SupplierBankDetail` танҳо тавассути action-и `bank-details` бо иҷозати
  ҷудогона дастрас аст.
