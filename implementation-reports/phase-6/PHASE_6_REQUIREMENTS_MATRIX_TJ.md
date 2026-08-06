# Phase 6 — Матритсаи талабот (§10–§18)

**Шоха:** `feat/phase-6-procurement-warehouse`
Ҳолат: `PASS` (бо далели `файл:сатр`/тест) · `PARTIAL` · `MISSING`.
Роҳҳо нисбат ба `backend/apps/` ва `backend/tests/`; сарлавҳаҳои бандҳо мухтасар
карда шудаанд, рақамгузорӣ мутобиқи супориши Phase 6.

---

## §10 Пойдевор: рақамгузарӣ ва муҳаррики тасдиқ

| Талабот | Ҳолат | Далел |
|---|---|---|
| NumberSequence tenant-scoped, concurrency-safe, prefix конфигуратсияшаванда | PASS | `procurement/models_foundation.py:112`; `services_sequences.py:57–67` (`select_for_update`); `test_procurement_foundation.py` |
| Рақам пас аз issue immutable | PASS | `uq_number_sequence_company_doc_year`:136; тестҳои foundation |
| ApprovalPolicy/Step/Decision (қадамдор, параллел, диапазони маблағ) | PASS | `models_foundation.py:153–282`; `services_approvals.py:185–297` (`advance_chain`) |
| Манъи худ-тасдиқ (SoD), ҳатто бе мувофиқати сиёсат | PASS | `services_approvals.py:72–102`; `test_procurement_approvals_audit.py:278,299` |
| Қарори идемпотентӣ (такрор бе дубликат, тағйири қарор → 409) | PASS | `_require_same_decision`:318–329; тести `:235` |
| ProcurementSettings (валюта, tolerances) | PASS | `models_foundation.py:67` |

## §11 Таъминкунандагон ва қарордодҳо

| Талабот | Ҳолат | Далел |
|---|---|---|
| Агрегати Supplier (8 модел: contact, address, bank, document, evaluation, contract) | PASS | `models_suppliers.py`; `test_procurement_suppliers.py` (33) |
| Гардиши 6-ҳолата бо матритсаи гузариш | PASS | `services_suppliers.py:47–62`; frontend `SUPPLIER_TRANSITIONS` баробар |
| PII (реквизити бонк) танҳо бо action-и ҷудогона | PASS | `views_suppliers.py` `bank-details` |
| Арзёбӣ бо 5 меъёри 0..10 | PASS | `ck_supplier_eval_*_0_10` (`models_suppliers.py:291–307`) |

## §12 Феҳрист: мавод, воҳидҳо, анборҳо

| Талабот | Ҳолат | Далел |
|---|---|---|
| UnitOfMeasure + UnitConversion (яксатҳа, детерминистӣ) | PASS | `warehouse/models_catalog.py:34–120`; `services_units.py` |
| MaterialCategory (дарахт ≤4), Material, Barcode, MaterialSupplier | PASS | `models_catalog.py`, `models_catalog_links.py`; `test_warehouse_catalog.py` (26) |
| Warehouse (6 навъ) + WarehouseLocation (дарахт ≤5, zone→bin) | PASS | `models_stock.py:55–189`; e2e §27.3 |

## §13 Ledger-и захира

| Талабот | Ҳолат | Далел |
|---|---|---|
| Append-only StockMovement; таҳрири мустақими баланс манъ | PASS | `models_stock.py:326`; `services_stock.py` (ҳама mutation дар `transaction.atomic` + қулф аз рӯи pk) |
| Invariant `available = on_hand − reserved` дар DB | PASS | `ck_stock_item_*` (`models_stock.py:300–309`) |
| Negative stock рад (`stock_insufficient`) | PASS | `services_stock.py`; `test_warehouse_stock.py` |
| Double-post пешгирӣ (posted + idempotency + қулф) | PASS | `test_warehouse_stock_concurrency.py` (PostgreSQL) |
| Transfer — ҷуфт дар ЯК transaction, reversal ҳарду тараф | PASS | `transfer_pair_id` (`services_stock.py:696–699`); `_reverse_transfer_pair`:515–554; `test_warehouse_stock_integrity.py:124–209` |
| Ислоҳ танҳо reversal; reversal-и такрорӣ рад | PASS | `uq_stock_movement_single_posted_reversal`; гарди ҳуҷҷатдор `:496–507` |
| Reservation (reserve/release/consume/expire) | PASS | `models_stock.py:469`; `expire_due_reservations` (`services_stock.py:737–770`) |
| Барӯйхатгирӣ: freeze → count → variance → post (бо serial) | PASS | `services_stock.py:986–1120`; e2e §27.14 |

## §14 Ҷараёни харид: PR → RFQ → нархнома → PO

| Талабот | Ҳолат | Далел |
|---|---|---|
| PR бо сатрҳо, ҷамъ ТАНҲО дар сервер, гардиши 9-ҳолата | PASS | `models_requests.py:127`; `test_procurement_requests.py` (29) |
| RFQ → даъвати таъминкунандагон → нархномаҳо → муқоисаи шаффоф | PASS | `RFQViewSet` `comparison`; e2e §27.5 |
| Award ≤ миқдори нархнома ва ≤ сатри RFQ | PASS | `services_requests.py:686–711`; `ck_rfq_line_awarded_within_qty` |
| PO бо amendment-и валидатсияшуда ва тасдиқи такрорӣ | PASS | `serializers_orders.py:233–257`; `services_orders.py:552–579` |
| Тасдиқ тавассути муҳаррики §10 (PR ва PO) | PASS | `services_requests.py:280–295`; `services_orders.py:285–303` |

## §15 Қабули мол

| Талабот | Ҳолат | Далел |
|---|---|---|
| GRN аз PO, қулфи сатри PO, ҷамъи ҳамаи GRN-ҳо | PASS | `services_receiving.py:22,570–586`; `test_warehouse_receiving.py` (25) |
| Over-receipt берун аз tolerance → 422 | PASS | `_check_over_receipt`:109; e2e §27.8 |
| Inspection (қабул/рад/қисман) пеш аз post | PASS | `ReceivingInspection`; `ck_grn_line_split_lte_received` |
| Reversal-и GRN танҳо тавассути ҳуҷҷат; бо SupplierReturn-и фаъол баста | PASS | `test_warehouse_stock_integrity.py:335–370` |
| Баргардонӣ ба таъминкунанда (approve → dispatch) | PASS | `SupplierReturnViewSet` (`views_receiving.py:215`) |

## §16 Додан, истеъмол, баргардонӣ, партов, интиқол

| Талабот | Ҳолат | Далел |
|---|---|---|
| MaterialIssue бо тасдиқ (approve = `warehouse.manage`, на худи прораб) | PASS | `views_issues.py:90–93`; frontend баробар |
| FEFO (партияи наздиктарин, танҳо `ok`) | PASS | `services_issues.py`; `test_warehouse_issues.py` (25) |
| Consumption/Return ≤ issued (зери қулф, ҳатто дар race) | PASS | `_locked_issue_lines`:409–424; `test_warehouse_stock_integrity.py:420–460` |
| Waste бо `warehouse.adjust` | PASS | `views_issues.py:294–296` |
| Transfer-и байнианборӣ (§13-ро мебинад) | PASS | `TransferViewSet`; e2e §27.13 |

## §17 Таҷҳизот

| Талабот | Ҳолат | Далел |
|---|---|---|
| Registry (9 модел; owned/rented/leased; meter hours/km) | PASS | `equipment/models_equipment.py`; `test_equipment.py` (38) |
| Як таъиноти фаъол ба ҳар воҳид; responsible танҳо аъзои фаъоли ширкат | PASS | `uq_equipment_assignment_single_active`; `services_equipment.py:151–153` |
| Usage log + MeterReading (append-only) | PASS | `log_usage` (`services_equipment.py:594–612`) |
| Maintenance (plan/record: schedule→start→complete), downtime | PASS | `views.py:332–440`; e2e §27.15–16 |
| Пайванд бо Phase 5 (DailyReportEquipmentEntry) бе duplicate | PASS | FK-и nullable — DISCOVERY §2 |

## §18 Кӯндаланг

| Талабот | Ҳолат | Далел |
|---|---|---|
| Analytics (7 endpoint, se app) + кэш | PASS | `services_analytics.py`×3; `test_*_analytics.py` (9+8+3) |
| §18.7 Рӯйдодҳои realtime — 30 рӯйдод дар `company.<id>` | PASS | `events.py`×3 (13/12/5); `test_phase6_realtime.py` (19) |
| Огоҳиномаҳо (dedupe, бе актор, permission-holders) | PASS | `notifications.py`×3 |
| 7 Celery task + beat + barrel | PASS | `base.py:317–351`; `test_phase6_celery.py` (15) |
| 12 иҷозати нав + ROLE_TEMPLATES | PASS | `permissions/constants.py:512–592,1002–1015` |
| Кодҳои хатои §20 (32 код) | PASS | `common/api/errors.py:219–283` |
| Idempotency дар create/post/approve | PASS | `@idempotent` (`common/idempotency.py`) |

## Frontend (хулосаи банди дахлдор)

| Талабот | Ҳолат | Далел |
|---|---|---|
| api-client се модул (622/285), types, i18n tg/ru/en | PASS | FRONTEND report §3–5 |
| 52 саҳифа бо guard + гейти амал | PASS | FRONTEND §1, §6 |
| 409-обработка (stale + already_posted ҷудо) | PASS | FRONTEND §7 |
| E2E §27.1–27.22 | PASS | 47 тест / 24 spec |

## Маҳдудиятҳои ошкоро

| Банд | Ҳолат | Тафсил |
|---|---|---|
| Dataset-и синтетикии §25 / гейти query-budget | MISSING | ниг. PERFORMANCE §6 → HANDOFF |
| Гейти routing-и ҷудогона барои се app | PARTIAL | resolve()-тестҳо + runtime-тестҳои auth; файли гейти махсус нест → HANDOFF |
| Қадами count-guard дар `ci.yml:166` | PARTIAL | `\n`-и литералӣ — пеш аз merge ислоҳ шавад (CI report §3) |
| Realtime дар UI-и dashboard | PARTIAL | рӯйдодҳо пахш ва тест мешаванд; obунаи UI нест (FRONTEND §9) |

**Хулоса:** ҳамаи бандҳои функсионалии §10–§18 PASS; чор маҳдудият ошкоро сабт шуд.
