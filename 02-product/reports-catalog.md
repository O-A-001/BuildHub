# Reports & Dashboards Catalog — Феҳристи ҳисоботҳо ва дашбордҳо

> **SOURCE OF TRUTH** барои ҳамаи dashboard, метрика (metric/KPI) ва ҳисоботҳои BuildHub Core (Phase 1 / MVP).
> Ҳар метрика: **таъриф**, **формула**, **манбаъ (source)**, **filter**, **timezone**, **currency**, **refresh** ва **permission** дорад.
> Агар код ва ин ҳуҷҷат мухолиф бошанд — **ин ҳуҷҷат ҳақ аст**.

**Статус:** Draft v1 · **Timezone-и меъёрӣ:** `Asia/Dushanbe` (UTC+5) · **Currency:** TJS default, USD supported (Decimal, currency-aware)
**Марбут:** [entity-catalog](../05-data/entity-catalog.md) · [status-transitions](../05-data/status-transitions.md) · [invariants](../05-data/invariants.md) · [business-rules](./business-rules.md) · [permissions-matrix](./permissions-matrix.md) · [user-roles](./user-roles.md) · [localization](./localization.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат маҷмӯи ягонаи ҳамаи метрикаҳо ва дашбордҳоро муайян мекунад, то:
- Ҳар рақами дар UI нишондодашуда **як таърифи расмӣ** дошта бошад (як "revenue" барои ҳама, НЕ 3 варианти гуногун).
- Developer формула ва manbaъ (query-нависӣ)-ро аниқ донад.
- Currency, timezone ва refresh-и ҳар метрика возеҳ бошад — то рақамҳо байни дашбордҳо мувофиқат кунанд (reconciliation).

---

## 2. Scope (Доира)

**Дар доира (Phase 1):** 4 дашборди нақшӣ — **Owner**, **Sales**, **Construction**, **Finance** — ва "Basic dashboard" (MVP). Метрикаҳои асосии CRM, Inventory/Chessboard, Sales funnel, Bookings, Contracts, Payments/Debt, Construction progress.

**Берун аз доира (out of scope):** AI-forecast, cohort/BI OLAP cube, custom report builder (no-code), export ба BI-и берунӣ, advanced accounting (P&L, balance sheet) — FUTURE ([13-future](../13-future/)).

---

## 3. Core principles (Принсипҳои умумии ҳама метрика)

Ин қоидаҳо барои **ҳамаи** метрикаҳо амал мекунанд (то дар ҳар сатр такрор нашавад):

| Ҷанба | Қоида |
|---|---|
| **Tenant scope** | Ҳар метрика **ҳатман** бо `company_id`-и корбари ҷорӣ filter мешавад. Cross-tenant aggregate = **CRITICAL** манъ ([threat-model](../08-security/threat-model.md)). |
| **Scope-и рол** | Илова бар company: `branch`/`project`/`own-record` вобаста ба scope-и корбар ([permissions-matrix](./permissions-matrix.md)). Мисол: `SALES_AGENT` танҳо deal-ҳои худ. |
| **Currency** | Ҳама пул **Decimal**, currency-aware. Default **TJS**. Aggregate байни валютаҳо танҳо бо нишон додани нарх (rate) ё **ҷудо по currency** — НЕ ҷамъи кӯр. Ниг. §5 Currency policy. |
| **Timezone** | Ҳама bucket-и вақт (рӯз/ҳафта/моҳ) дар `Asia/Dushanbe`, вагарна company timezone. Store = UTC, display/bucket = local. Ниг. §6. |
| **Immutable source** | Payment ва stock ledger-like/immutable — метрика аз ledger, correction = reversal (сторно), НЕ silent edit ([invariants](../05-data/invariants.md)). |
| **Soft-delete** | Записи soft-deleted аз метрика хориҷ (ба ғайри ҳисоботи audit). |
| **Refresh** | Ниг. §7 — realtime (WS/on-read) ё cached (materialized/Celery Beat). |

---

## 4. Metric definition template (Формати ҳар метрика)

Ҳар метрика бо ин майдонҳо тавсиф мешавад:
- **Name** · **Definition (таъриф)** · **Formula** · **Source (entity/field)** · **Filters** · **Bucket (grain)** · **Currency** · **Timezone** · **Refresh** · **Permission**.

---

## 5. Currency policy (Сиёсати валюта)

- Пешфарз намоиш = **TJS**.
- Ҳар маблағ дар манбаъ бо currency-и худ нигоҳ дошта мешавад (`amount` + `currency`).
- **Aggregate:** метрика метавонад ду хел бошад:
  - **(a) Ҷудо по currency** (тавсияшуда): "Даромад: 1 200 000 TJS + 45 000 USD" — reconciliation-safe.
  - **(b) Convert ба TJS** барои як рақами ягона — **танҳо** бо нишондоди нарх (rate) ва санаи rate. Rate source = **Open Question OQ-2** (NBT rate? manual?). То он вақт варианти (a) default.
- **Trade-off:** (a) дақиқ вале UI мураккабтар; (b) осон вале ба rate вобаста ва метавонад гумроҳ кунад.
- **Risk:** rate-и кӯҳна → рақами нодуруст. → rate ва сана ҳамеша нишон дода шавад.

---

## 6. Timezone policy (Сиёсати timezone)

- Store ҳама timestamp дар **UTC** (tz-aware).
- Bucket/grouping ва namoish дар **`Asia/Dushanbe`** (ё company timezone агар гузошта).
- "Имрӯз/ҳафта/моҳ" сарҳадҳо (boundary) дар timezone-и company ҳисоб мешаванд — то "фурӯши имрӯз" ба нисфи шаби Душанбе мувофиқ бошад, НЕ UTC.
- Ниг. [localization.md](./localization.md) §timezone.

---

## 7. Refresh strategy (Стратегияи навшавӣ)

| Навъ | Роҳ | Истифода |
|---|---|---|
| **Realtime** | on-read query ё WS push ([websocket-events](../06-api/websocket-events.md)) | Chessboard, booking count, "leads нав" |
| **Near-real-time (cache)** | Redis cache, TTL 1–5 дақиқа | KPI tile-ҳои дашборд |
| **Scheduled (materialized)** | Celery Beat → materialized/summary table | Оморҳои сангин (funnel, aging, moҳона) |

**Қарор:** KPI-и сабук on-read + кэши кӯтоҳ; агрегатҳои вазнин materialized (шабона/ҳар N дақиқа).
- **Rationale:** тавозуни freshness ва бор ба Postgres.
- **Trade-off:** materialized → рақам метавонад то refresh каме кӯҳна бошад (timestamp-и "навшуда" нишон дода мешавад).
- **Alternative (рад):** ҳама realtime → бори вазнин ба DB ҳангоми чанд tenant.

---

## 8. Owner Dashboard (Дашборди соҳиб)

**Мухотаб:** `OWNER`, `ADMIN` (company scope). Manzara-и умумии тиҷорат.
**Permission:** `dashboard.owner.view` (ниг. [permissions-matrix](./permissions-matrix.md)).

| # | Metric | Definition | Formula | Source | Filter | Currency | Refresh |
|---|---|---|---|---|---|---|---|
| O-1 | **Total sales value (фурӯши умумӣ)** | Арзиши умумии unit-ҳои фурӯхта дар давра | Σ `sale.total_price` where `sale.status=sold` | Sale/Contract | period, project | TJS (по currency) | cache 5m |
| O-2 | **Revenue collected (пули воридшуда)** | Пули воқеан гирифташуда (cash-in) | Σ `payment.amount` (net of reversal) | Payment ledger | period, project | TJS | cache 5m |
| O-3 | **Outstanding / debt (қарзи муштариён)** | Маблағи ба мӯҳлат нарасида/гузашта | Σ(`schedule.amount_due`) − Σ(`payment.amount`) | Payment schedule + Payment | as-of date | TJS | scheduled 1h |
| O-4 | **Units sold / total (фурӯхта аз ҷумла)** | Фоизи фурӯш аз inventory | count(`unit.status=sold`) / count(`unit`) | Unit | project, building | — | realtime |
| O-5 | **Bookings active (бронҳои фаъол)** | Броньҳои ҳозира (нигоҳдорӣ) | count(`booking.status=confirmed & not expired`) | Booking | project | — | realtime |
| O-6 | **Conversion lead→sale** | Фоизи lead-е ки то фурӯш расид | count(sale from lead) / count(lead) × 100 | Lead→Sale funnel | period | — | scheduled 1h |
| O-7 | **Avg discount (тахфифи миёна)** | Тахфифи миёна дар deal-ҳо | avg(`contract.discount_pct`) | Contract | period, project | — | scheduled 1h |
| O-8 | **Revenue trend (равиши даромад)** | Даромад бо моҳ | Σ payment by month bucket | Payment | last 12m | TJS | scheduled 1h |
| O-9 | **Top projects** | Лоиҳаҳо аз рӯи фурӯш | rank by O-1 per project | Sale × Project | period | TJS | cache 5m |

> **Эзоҳ:** O-1 (contract value) ва O-2 (cash collected) **фарқ мекунанд** — якум ӯҳдадорӣ, дувум пули воқеӣ. Ин фарқ дар UI бояд возеҳ бошад (гумроҳ накунад).

---

## 9. Sales Dashboard (Дашборди фурӯш)

**Мухотаб:** `SALES_MANAGER` (company/branch), `SALES_AGENT` (own-record).
**Permission:** `dashboard.sales.view`. `SALES_AGENT` танҳо deal/lead-и **худ** (own scope).

| # | Metric | Definition | Formula | Source | Filter | Refresh |
|---|---|---|---|---|---|---|
| S-1 | **Sales funnel (воронка)** | Шумораи lead дар ҳар stage | count(lead) group by `stage` | Lead | agent, branch, period | realtime |
| S-2 | **New leads (lead-ҳои нав)** | Lead-ҳои нави давра | count(`lead.created_at ∈ period`) | Lead | agent, source, period | realtime |
| S-3 | **Conversion by stage** | Фоизи гузариш байни stage | count(stage n+1)/count(stage n) | Lead transitions | period | scheduled 1h |
| S-4 | **Avg time in stage (SLA)** | Вақти миёна дар ҳар stage | avg(`exited_at − entered_at`) | Lead stage history | period | scheduled 1h |
| S-5 | **Activities done/overdue** | Фаъолиятҳои иҷрошуда ва гузашта | count(activity) by status | Activity | agent, period | realtime |
| S-6 | **Bookings created/converted** | Бронь → contract нисбат | count(booking) / count(converted) | Booking | agent, period | realtime |
| S-7 | **Win rate per agent** | Фоизи deal-и бурднок | count(sold by agent)/count(deals by agent) | Sale × Agent | period, branch | scheduled 1h |
| S-8 | **Discount requests pending** | Дархостҳои тахфифи мунтазир | count(`discount_request.status=pending`) | Discount request | branch | realtime |
| S-9 | **Lead source ROI** | Кадом канал бештар фурӯш дод | conversion group by `lead.source` | Lead | period | scheduled 1h |

> **Own-scope guard:** `SALES_AGENT` метрикаҳо танҳо `WHERE agent_id = current_user` — санҷиши scope дар query layer, НЕ дар UI (амният).

---

## 10. Construction Dashboard (Дашборди сохтмон)

**Мухотаб:** `CONSTRUCTION_MANAGER` (company/project), `OWNER`.
**Permission:** `dashboard.construction.view`.

| # | Metric | Definition | Formula | Source | Filter | Refresh |
|---|---|---|---|---|---|---|
| C-1 | **Project progress % (пешрафт)** | Фоизи умумии иҷрои сохтмон | weighted avg(`stage.progress_pct`) | Project stages | project | scheduled 1h |
| C-2 | **Milestones on-time / delayed** | Вехаҳо дар мӯҳлат ё дер | count by (`actual ≤ planned`) | Milestone | project | scheduled 1h |
| C-3 | **Units by build status** | Unit-ҳо аз рӯи ҳолати сохтмон | count(unit) group by `construction_status` | Unit | project, building | realtime |
| C-4 | **Ready-for-handover (тайёр)** | Unit-ҳои омодаи супоридан | count(`unit.build_status=ready`) | Unit | project | realtime |
| C-5 | **Schedule variance (фарқи ҷадвал)** | Фарқи планӣ ва воқеӣ (рӯз) | avg(`actual_date − planned_date`) | Milestone | project | scheduled 1h |
| C-6 | **Building/Block completion** | Пешрафт по иерархия | rollup progress by Building→Block | Property hierarchy | project | scheduled 1h |

> **Assumption A-1:** Construction domain (stage/milestone/progress) дар MVP **сабуктар** аст — метрикаҳои C-1/C-5 ба мавҷудияти "construction stage tracking" вобастаанд; агар дар MVP набошад → танҳо C-3/C-4 (build_status) фаъол. Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 11. Finance Dashboard (Дашборди молия)

**Мухотаб:** `FINANCE`, `OWNER`, `ADMIN` (company/branch).
**Permission:** `dashboard.finance.view`.

| # | Metric | Definition | Formula | Source | Filter | Currency | Refresh |
|---|---|---|---|---|---|---|---|
| F-1 | **Cash collected (пули воридшуда)** | Ҷамъи пардохтҳо (net reversal) | Σ `payment.amount` − Σ `reversal.amount` | Payment ledger | period, project, method | TJS (по currency) | cache 5m |
| F-2 | **Expected inflow (нақшаи воридот)** | Пули аз рӯи ҷадвал интизор | Σ `schedule.amount_due` where due ∈ period | Payment schedule | period, project | TJS | scheduled 1h |
| F-3 | **Overdue / aging (қарзи гузашта)** | Қарз бо buckets (0-30/31-60/61-90/90+ рӯз) | Σ overdue group by age bucket | Schedule − Payment | as-of date | TJS | scheduled 1h |
| F-4 | **Collection rate (фоизи ситонидан)** | Гирифта / интизор | F-1 / F-2 × 100 | Payment / Schedule | period | — | scheduled 1h |
| F-5 | **Payments by method (усули пардохт)** | Тақсим по cash/bank/card | Σ `payment.amount` group by `method` | Payment | period | TJS | cache 5m |
| F-6 | **Receipts issued (квитансияҳо)** | Шумора ва маблағи квитансия | count/Σ `receipt` | Receipt | period | TJS | cache 5m |
| F-7 | **Reversals (сторно)** | Шумора ва маблағи reversal | count/Σ `payment_reversal` | Payment ledger | period | TJS | scheduled 1h |
| F-8 | **Discount given (тахфифи додашуда)** | Маблағи умумии тахфиф | Σ(`list_price − contract_price`) | Contract | period, project | TJS | scheduled 1h |
| F-9 | **Contract value signed (арзиши шартномаҳо)** | Ӯҳдадории имзошуда | Σ `contract.total` where signed | Contract | period | TJS | cache 5m |

> **Reconciliation invariant:** F-1 (cash) ≤ F-9 (signed) одатан; фарқ = O-3/F-3 (debt). Ин се бояд ба ҳам мувофиқат кунанд (dev тест). Reversal ҳамеша ба ҳисоб гирифта шавад, НЕ silent edit.

---

## 12. Basic dashboard (MVP умумӣ)

Дашборди пешфарзи оддӣ (landing) — вобаста ба рол subset-и болоро нишон медиҳад:
- Owner/Admin → 4-6 tile аз §8.
- Sales → §9 (S-1, S-2, S-5, S-8).
- Finance → §11 (F-1, F-3, F-4).
- Construction → §10 (C-1, C-3, C-4).

---

## 13. Filters (Filter-ҳои умумӣ)

| Filter | Навъ | Ба кадом метрика |
|---|---|---|
| `period` | date range (preset: имрӯз/ҳафта/моҳ/квартал/сол/custom) | аксарият |
| `project` / `building` / `block` | property hierarchy | inventory, sales, construction, finance |
| `branch` | branch scope | sales, finance |
| `agent` | user | sales (manager scope) |
| `lead_source` | enum | sales |
| `payment_method` | enum | finance |
| `currency` | TJS/USD | ҳама пулӣ (по currency ё converted) |
| `as_of_date` | санаи "ба ҳолати" | debt/aging (snapshot) |

- Filter-ҳо **ҳамеша** дар доираи scope-и рол (нативӣ бо `company_id` + role scope).
- `as_of_date` барои debt/aging муҳим — рақам ба сана вобаста (point-in-time), НЕ ҳамеша "ҳозир".

---

## 14. Data sources map (Манбаъ → метрика)

| Manbaъ (entity) | Метрикаҳо | SoT |
|---|---|---|
| `Lead`, stage history | S-1..S-4, S-9, O-6 | [entity-catalog](../05-data/entity-catalog.md) |
| `Activity` | S-5 | " |
| `Unit`, chessboard status | O-4, C-3, C-4 | [status-transitions](../05-data/status-transitions.md) |
| `Booking` | O-5, S-6 | " |
| `Contract` | O-1, O-7, F-8, F-9 | " |
| `Sale` | O-1, O-4, S-7 | " |
| `Payment` (ledger) | O-2, F-1, F-5, F-7 | [invariants](../05-data/invariants.md) |
| `PaymentSchedule` | O-3, F-2, F-3, F-4 | " |
| `Receipt` | F-6 | " |
| `DiscountRequest` | S-8, O-7 | [business-rules](./business-rules.md) |
| `Project`/`Milestone`/stage | C-1, C-2, C-5, C-6 | [entity-catalog](../05-data/entity-catalog.md) |

---

## 15. Permissions (Ҳуқуқҳо)

| Dashboard | Permission code | Роли пешфарз | Scope |
|---|---|---|---|
| Owner | `dashboard.owner.view` | OWNER, ADMIN | company |
| Sales | `dashboard.sales.view` | SALES_MANAGER (branch), SALES_AGENT (own) | branch/own |
| Construction | `dashboard.construction.view` | CONSTRUCTION_MANAGER, OWNER | project/company |
| Finance | `dashboard.finance.view` | FINANCE, OWNER, ADMIN | company/branch |
| Export report | `report.export` | вобаста ба рол | ҳамон scope |

- **Row-level scope** дар query, НЕ танҳо menu-hiding (амният; ниг. [threat-model](../08-security/threat-model.md)).
- Ниг. [permissions-matrix.md](./permissions-matrix.md) — **source of truth**.

---

## 16. API considerations (кӯтоҳ)

- Endpoint-и dashboard: `GET /api/v1/reports/{dashboard}/` бо query filter — ниг. [endpoint-catalog](../06-api/endpoint-catalog.md).
- Ҷавоб: metric list + `generated_at` (timezone-aware), `currency`, `filters_applied`.
- Export: `POST /api/v1/reports/{key}/export` → async (Celery) → `report.export_ready` notification ([notification-matrix](./notification-matrix.md)) → signed download link.
- Пагинация барои drill-down list (cursor/page). Error envelope ягона ([errors](../06-api/errors.md)).

**Кӯтоҳ намунаи ҷавоб:**
```json
{
  "dashboard": "finance",
  "generated_at": "2026-07-25T09:00:00+05:00",
  "timezone": "Asia/Dushanbe",
  "currency": "TJS",
  "filters": {"period": "2026-07", "project_id": "..."},
  "metrics": [
    {"key": "F-1", "label": "Cash collected", "value": "1250000.00", "currency": "TJS", "as_of": "..."},
    {"key": "F-3", "label": "Overdue", "value": {"0-30": "50000.00", "31-60": "12000.00"}, "currency": "TJS"}
  ]
}
```

---

## 17. Export (Экспорт)

- Форматҳо: **Excel (.xlsx)**, **CSV**, **PDF** (Assumption A-2: PDF барои receipt/summary).
- Export async (Celery), signed link, TTL-дор, authorization пеш аз signing (ниг. Files decision).
- Export бузург → лимити сатр + digest/pagination.
- Rounding: Decimal, формати locale ([localization](./localization.md)), currency нишон дода шавад.

---

## 18. Validation & correctness (Дурустӣ)

- Ҳама пулӣ Decimal — **НЕ** float (round-off манъ).
- Division-by-zero (rate, conversion) → `null`/`—`, НЕ crash.
- Reversal ҳамеша net шавад (double-count манъ).
- Timezone boundary тест (нисфи шаб Душанбе).
- Currency mixing бе convert → ҷудо нишон дода шавад.
- Snapshot metrics (`as_of`) бояд deterministic бошанд (як сана = як рақам).

---

## 19. Edge cases (Ҳолатҳои канорӣ)

- Даврае, ки дар он ягон дода нест → `0` бо currency, НЕ хато/blank.
- Unit-и байни фурӯш ва reversal → status-и охирин ([status-transitions](../05-data/status-transitions.md)).
- Deal бо ду currency (TJS+USD) → ҷудо, ё convert бо rate + огоҳӣ.
- Agent аз branch кӯчид → метрикаи таърихӣ ба branch-и вақти event тааллуқ дорад (Assumption A-3).
- Import-и калон дар миёни refresh → materialized метавонад "stale" бошад → `generated_at` нишон.
- Soft-deleted lead/unit → аз aggregate хориҷ.

---

## 20. Security (Амният)

- **Cross-tenant aggregate = CRITICAL** — ҳар query бо `company_id`. Тести махсус.
- Scope-и рол дар DB query (row-level), НЕ UI.
- Export = potential data-exfil → audit ҳар export (кӣ, кай, кадом filter, чанд сатр) → [invariants](../05-data/invariants.md).
- Signed link TTL-дор, ба recipient scope.
- Owner metric-ҳо (пул, тахфиф) ба `SALES_AGENT` намоён нашаванд (leak-и стратегӣ).

---

## 21. Audit (Аудит)

- Export ва тағйири филтр/дашборд конфиг → `audit_log` (`report.exported`, actor, filters, row_count, request_id).
- Метрика танҳо read аст — вале export sensitive, лог ҳатмӣ.

---

## 22. Performance (Самаранокӣ)

- Materialized/summary table барои aggregate-и вазнин, refresh бо Celery Beat.
- Index: `Payment(company_id, paid_at)`, `Schedule(company_id, due_date, status)`, `Lead(company_id, stage, created_at)`, `Unit(company_id, status)`.
- Cache (Redis) KPI tile TTL 1–5m per (company, filter-hash).
- Drill-down = pagination, НЕ full load.
- N+1 манъ — annotate/aggregate дар DB, НЕ Python loop.
- Per-tenant cache key isolation (ҳеҷ leak).

---

## 23. Testing (Санҷиш)

- **Tenant isolation:** дашборд бо дода-и 2 company → рақам танҳо аз худ.
- **Reconciliation:** O-1 vs F-9, O-2 vs F-1, debt = signed − collected.
- **Reversal:** пардохт + сторно → net = 0.
- **Timezone:** event дар 23:30 Душанбе (18:30 UTC) → дар "имрӯз"-и Душанбе.
- **Currency:** TJS+USD deal → ҷудо/convert дуруст.
- **Scope:** SALES_AGENT танҳо дода-и худ.
- **Snapshot:** as_of санаи гузашта → рақами ҳамон вақт.

---

## 24. Risks (Хатарҳо)

| Risk | Таъсир | Роҳи паст |
|---|---|---|
| Currency convert бо rate-и нодуруст | Рақами гумроҳкунанда | rate + сана нишон; default по currency |
| Materialized stale | Қарори нодуруст | `generated_at` нишон, refresh кӯтоҳ барои муҳим |
| Cross-tenant leak | CRITICAL/қонунӣ | tenant guard + test |
| Metric-и такрори (2 таъриф) | Бетартибӣ | ин ҳуҷҷат = SoT ягона |
| Reversal double-count | Рақами нодурусти пул | net always, тест |

---

## 25. Open Questions & Assumptions

- **A-1:** Умқи Construction tracking дар MVP (stage/milestone) → агар набошад, C-1/C-2/C-5 FUTURE.
- **A-2:** PDF export дар MVP ё FUTURE.
- **A-3:** Метрикаи таърихӣ ҳангоми кӯчидани agent/branch — ба вақти event тааллуқ дорад (тасдиқ лозим).
- **OQ-1:** Рӯзи оғози ҳафта (душанбе) ва санаи молиявии оғози сол → [business-rules](./business-rules.md).
- **OQ-2:** Manbaъи rate-и TJS↔USD (NBT/manual/API) барои convert → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **OQ-3:** "Overdue" аз кадом рӯз ҳисоб мешавад (grace period)? → business-rules.
- **OQ-4:** Оё `SALES_AGENT` win-rate-и коллегаро мебинад (leaderboard) ё танҳо худ?

---

## 26. Acceptance criteria (Меъёри қабул)

- [ ] Ҳар метрика таъриф + формула + source + permission дорад.
- [ ] Ҳар query бо `company_id` + role scope filter (тести cross-tenant сабз).
- [ ] Пул Decimal, currency-aware, reversal net.
- [ ] Timezone bucket дар `Asia/Dushanbe`, `generated_at` нишон.
- [ ] Reconciliation: signed = collected + debt.
- [ ] Export async + signed link + audit.
- [ ] Refresh strategy (realtime/cache/scheduled) барои ҳар метрика муайян.

---
*Марбут:* [entity-catalog](../05-data/entity-catalog.md) · [status-transitions](../05-data/status-transitions.md) · [invariants](../05-data/invariants.md) · [notification-matrix](./notification-matrix.md) · [localization](./localization.md) · [business-rules](./business-rules.md) · [DECISIONS](../DECISIONS.md)
