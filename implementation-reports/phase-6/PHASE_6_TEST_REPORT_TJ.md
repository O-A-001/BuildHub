# Phase 6 — Ҳисоботи тестҳо

**Шоха:** `feat/phase-6-procurement-warehouse`
Ҳар рақам бо фармони воқеан иҷрошуда гирифта шудааст.

---

## 1. Backend — 398 тест / 18 файл

```bash
cd backend
pytest --collect-only -q tests/test_procurement_*.py tests/test_warehouse_*.py \
  tests/test_equipment*.py tests/test_phase6_*.py
pytest tests/test_procurement_*.py tests/test_warehouse_*.py \
  tests/test_equipment*.py tests/test_phase6_*.py -q
```

| Файл | `def test_` | Домен |
|---|---|---|
| `test_procurement_foundation.py` | 31 | NumberSequence, ApprovalPolicy, settings, resolve() |
| `test_procurement_suppliers.py` | 33 | Гардиши таъминкунанда, PII, код |
| `test_procurement_requests.py` | 29 | PR, RFQ, нархнома, award |
| `test_procurement_orders.py` | 25 | PO, amendment, delivery |
| `test_procurement_analytics.py` | 9 | Aggregates + кэш |
| `test_procurement_approvals_audit.py` | 10 | **Назорати мусбати аудит (кластери тасдиқ)** |
| `test_warehouse_catalog.py` | 26 | Воҳид, табдил, мавод, штрих-код |
| `test_warehouse_stock.py` | 43 | Ledger, movement, reservation, count |
| `test_warehouse_stock_integrity.py` | 17 | **Назорати мусбати аудит (ledger)** |
| `test_warehouse_stock_concurrency.py` | 5 | Пости параллел (PostgreSQL, select_for_update) |
| `test_warehouse_receiving.py` | 25 | GRN, inspection, supplier return |
| `test_warehouse_issues.py` | 25 | Issue, consumption, return, waste (FEFO) |
| `test_warehouse_analytics.py` | 8 | Aggregates + кэш |
| `test_equipment.py` | 38 | Registry, assign, usage, maintenance, downtime |
| `test_equipment_analytics.py` | 3 | Overview |
| `test_phase6_realtime.py` | 19 | 30 рӯйдоди `procurement./warehouse./equipment.*` + изолятсия |
| `test_phase6_celery.py` | 15 | Мантиқи 7 task + registry |
| `test_phase6_tenant_security_runtime.py` | 12 | **Назорати мусбати аудит (tenant/auth)** |

Ҷамъи функсияҳо (grep `def test_`) — 373; бо параметризатсия коллексия **398** тест
мешавад. Гейти CI ҳадди поёнро дар 350/18 нигоҳ медорад (ниг. CI §2).

## 2. Гейтҳои сохторӣ

* **Versioning/lock:** `tests/test_versioning_lock_sql.py` ҲАМАИ моделҳои дорои
  `row_version`-ро худкор ҷамъ мекунад — 65 модели Phase 6 бе тағйири тест зери
  гейти «query-и қулф бе OUTER JOIN» даромаданд.
* **Routing:** гейти ҷудогонаи услуби `test_construction_routing.py` барои се app-и
  нав НАВИШТА НАШУД (limitation). Ҷуброни қисман: тестҳо бидуни `pytest.mark.urls`
  ба ROOT_URLCONF-и воқеӣ мезананд; `test_procurement_foundation.py` ва
  `test_equipment.py` `resolve()`-и воқеӣ доранд;
  `test_phase6_tenant_security_runtime.py:105–111` мавҷудияти route-и
  `supplier-returns/{id}/dispatch/`-ро бо auth месанҷад.
* **Celery registry:** 7 task-и нав дар `tasks.py`-barrel-ҳои се app re-export
  шудаанд (доми Phase 3/5); санҷиш дар `test_phase6_celery.py`.

## 3. Frontend

```bash
cd frontend
npx vitest run --root packages/api-client      # 622 (285 contract-и Phase 6)
npx vitest run --root packages/i18n            # аз ҷумла 57 parity-и Phase 6 (19×3)
npm run --workspace=@buildhub/dashboard test:components -- \
  app/features/procurement app/features/warehouse app/features/equipment \
  "app/(protected)/procurement" "app/(protected)/warehouse" "app/(protected)/equipment"
```

| Маҷмӯа | Тест |
|---|---|
| api-client (ҳамагӣ) | 622, аз он 285 contract-и procurement/warehouse/equipment (ҷадвалҳои `.each` аз `backendSource.ts`) |
| i18n parity (3 домен) | 57 (19×3); калидҳо: 426/453/225 (tg) |
| component (се workspace, 21 файл) | 119+ |

## 4. E2E (Playwright) — 47 тест / 24 spec, ду давр сабз

| Феҳрист | Spec | Тест |
|---|---|---|
| `e2e/procurement/` | 8 | 17 |
| `e2e/warehouse/` | 13 | 23 |
| `e2e/equipment/` | 3 | 7 |

Суite-и пурраи Playwright: гейти CI `--min-total 291` (ҳамаи доменҳо).
Сенарияҳо §27.1–§27.22-и супоришро мепӯшонанд: lifecycle-и supplier, PR, RFQ+award,
PO, GRN+over-receipt, stock/reservation, issue/consumption/return, transfer,
stock-count, equipment, dashboards, tenant-isolation, restricted-user,
websocket (ws-ticket), stale-version (409), mobile receiving (390px).

**Limitation (аз аудит):** 18 аз 24 spec бе браузер — танҳо APIRequestContext;
6 spec саҳифаи воқеӣ мекушоянд (dashboards, restricted-user, mobile-receiving,
websocket). Пӯшиши UI-и рӯйхат/визардҳо бар дӯши component-тестҳост.

## 5. Тестҳои concurrency (PostgreSQL)

`test_warehouse_stock_concurrency.py` — пости параллел, double-post,
reservation race; иловатан `test_locking_and_reversal.py` (23) дар suite-и умумӣ.

## 6. Хулоса

| Гейт | Натиҷа |
|---|---|
| Backend Phase 6 pytest | 398 PASS (18 файл) |
| api-client / i18n parity / component | 622 / 57 / 119+ PASS |
| E2E Phase 6 | 47/24 PASS ×2, flaky 0 |
| Playwright full | ≥291 |
| Versioning-lock gate | PASS (худкор барои моделҳои нав) |
| Routing gate-и ҷудогона | LIMITATION → HANDOFF |
