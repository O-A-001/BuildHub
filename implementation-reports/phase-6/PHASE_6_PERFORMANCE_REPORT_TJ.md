# Phase 6 — Ҳисоботи performance

**Шоха:** `feat/phase-6-procurement-warehouse`
Ин ҳисобот бар КОД асос ёфтааст (индексҳо, aggregate-ҳо, кэш, қулфҳо); ниг.
маҳдудияти §6 — dataset-и синтетикии §25 дар ин фаза пурра сохта нашуд.

---

## 1. Индексҳо — 93 `models.Index`, ҳама tenant-first

| App | Index | UniqueConstraint | Қисман (`condition=`) |
|---|---|---|---|
| procurement | 30 | 14 | 39 |
| warehouse | 48 | 17 | 42 |
| equipment | 15 | 3 | 8 |

`db_index=True` ҳеҷ ҷо нест — танҳо `Meta.indexes`-и таркибӣ, ки ҳама бо `company`
сар мешаванд. Намунаҳои калидӣ (`models_stock.py`):

* `StockItem` — `["company","warehouse","material"]`, `["company","material"]`
* `StockMovement` — `["company","warehouse","status"]`, `["company","movement_type"]`,
  `["company","reference_type","reference_id"]` (истиноди полиморфӣ)
* `StockReservation` — `["company","status","expires_at"]` (барои expire)
* `StockBatch` — `["company","expiry_date"]` (FEFO ва notify_expiring_batches)

## 2. Aggregate-ҳо дар SQL, на дар Python

`services_analytics.py`-и се app функсияҳои тозаанд: `Sum`/`Count`/`Avg` бо
`values(...)` дар як query; Decimal ҳамчун сатр бармегардад. Ҷамъҳои ҳуҷҷат
(`recalc_order_totals` ва м.и.) танҳо дар сервер ҳисоб мешаванд.

## 3. Кэши analytics

Ҳар се app як қарордод (эталон — procurement `services_analytics.py:196–228`):

| App | Endpoint-и кэшшаванда | Калид |
|---|---|---|
| procurement | `analytics/summary/` | `sha256(name·VERSION·company·date_from·date_to·project·supplier)` |
| warehouse | `analytics/stock/` | + warehouse/material/project/санаҳо (ислоҳи аудит — echo-и филтр нест) |
| equipment | `analytics/` overview | ҳамон услуб |

TTL — реюзи `CONSTRUCTION_ANALYTICS_CACHE_TTL` (пешфарз 60s); инвалидатсияи ошкоро
нест — стратегия TTL + bump-и `CACHE_VERSION`; ҷавоб майдони `cached` дорад.
Дигар endpoint-ҳои analytics ҳамеша тоза ҳисоб мешаванд.

## 4. Қулфҳо ва concurrency

21 нуқтаи `select_for_update` (warehouse 10, equipment 5, procurement 6).
Тартиби детерминистӣ: `_locked_slot_items` — `order_by("pk").select_for_update()`
(`services_stock.py:930–936`); дар receiving аввал сатри PO, баъд stock
(docstring `services_receiving.py:22`). Санҷиш: `test_warehouse_stock_concurrency.py`
(PostgreSQL) ва гейти `test_versioning_lock_sql.py` (query-и қулф бе OUTER JOIN —
дарси Phase 5).

## 5. Throttling

Scope-и нав ворид нашуд — навиштан зери `default_write` (120/min). Analytics-и
Phase 6 кэш дорад, вале scope-и ҷудогона не; агар боркунӣ нишон диҳад, дар фазаи
оянда илова мешавад.

## 6. Маҳдудиятҳо (ошкоро)

* **Dataset-и синтетикии §25 пурра сохта нашуд** — тести буҷети query-и услуби
  `test_construction_performance.py` (EXPLAIN ANALYZE, query-count-vs-size) барои се
  app-и нав ҲОЛО НЕСТ. Кафолати N+1 дар Phase 6 аз `select_related`/`prefetch_related`
  дар viewset-ҳо ва code-review меояд, на аз гейти худкор. Ин кори кушоди HANDOFF аст.
* **N+1-и маълум (бозёфти аудит, қабулшуда):** `get_depth` дар рӯйхати
  `WarehouseLocation`/`MaterialCategory` занҷири parent-ро сатр ба сатр мехонад
  (`serializers_stock.py:121–122`); таъсир бо ҳадди умқ (≤5/≤4) ва page_size≤200
  маҳдуд аст. Ислоҳ (annotate/CTE) — HANDOFF.
* Кэш танҳо барои се endpoint-и вазнинтарин; боқӣ бе кэш (қарори бошуурона).
