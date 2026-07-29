# Phase 3D — Санҷиши performance-и analytics-и CRM (ҳисобот)

**Сана:** 2026-07-27
**Шоха:** `feat/phase-3-sales-crm`
**Доира:** муҳаррики analytics-и CRM (`apps/crm/analytics_crm.py`) дар dataset-и калон.

---

## 1. Чӣ сохта шуд

| Файл | Таъинот |
| --- | --- |
| `backend/tests/perf_crm.py` | Фабрикаи dataset-и калон (`build_large_crm`) — НЕ тест. Пурра бо `bulk_create`, бо `random.Random(seed)`-и собит, дар як `transaction.atomic()`. Ҳар reservation объекти (Unit) ҶУДОГОНА мегирад — инварианти «як объект — як банди фаъол» (`uq_reservation_active_unit`) вайрон намешавад. Таърихи ҳадди ақали lead/deal/намоиш/банд сохта мешавад, то воронка маънидор бошад (зинапояи +2 рӯз ба ҳар қадам). |
| `backend/tests/test_crm_analytics_performance.py` | 21 тест: 8 тести баробарии шумораи query (хурд == калон), 8 тести буҷети вақт, 4 тести дурустии рақамҳо дар ҳаҷм, 1 муҳофизи суръати фабрика. Ҳама сабз. |

Андозаҳои dataset:

| Профил | leads | opportunities | activities | reservations | Иловагӣ |
| --- | ---: | ---: | ---: | ---: | --- |
| Хурд | 50 | 25 | 250 | 25 | 12 намоиш, 65 объект |
| Калон | 1000 | 500 | 5000 | 500 | 250 намоиш, 540 объект, 8 агент |

Тақсимоти воқеии dataset-и калон (seed-и собит `20260727`): 980 lead-и зинда
(20 архивӣ), 865 lead бо масъул, 352 deal-и кушоди зинда, 90 won, 49 lost,
9 архивӣ, 230 банди банднигоҳдоранда; арзиши қубур `165 605 749.40` TJS
(Decimal, то тин детерминистӣ).

## 2. Методикаи санҷиш

1. **Баробарии шумораи query.** Барои ҲАР ҳашт endpoint (`summary`, `funnel`,
   `pipeline`, `sources`, `agents`, `activities`, `showings`, `reservations`)
   шумораи query бо `CaptureQueriesContext` дар dataset-и хурд (leads=50) ва
   калон (leads=1000) чен ва талаб карда мешавад, ки **маҳз баробар** бошанд.
   Ин ягона исботи воқеии набудани N+1 аст — ҳудуди «на бештар аз N» метавонад
   N+1-и сустро пинҳон кунад, баробарӣ — не.
2. **Буҷети вақт.** Ҳар endpoint дар dataset-и калон бояд зери 5 сония (SQLite)
   ҷавоб диҳад — на benchmark-и дақиқ, балки муҳофиз аз таназзули фалокатбор.
   Дар амал ҳамаи ҳашт ҳисоб дар ҳиссаи сонияанд.
3. **Дурустӣ дар ҳаҷм.** Ҷамъи `deal_count`-и pipeline = deal-ҳои кушоди зинда
   (352); ҷамъи `lead_count`-и sources = ҳамаи lead-ҳои зинда, аз ҷумла сатри
   `unknown` (980); қадамҳои funnel бо ҳисобкунакҳои ДАҚИҚи фабрика (ва бо
   ҳисоби мустақими база) мувофиқанд; snapshot-и бандҳо ва ҷамъи агентҳо то тин
   (Decimal) баробар.

Тестҳо қабати SERVICE-ро месанҷанд (на URL): endpoint-ҳои analytics ҳанӯз ба
`apps/crm/urls.py` васл нашудаанд ва тестҳо router-и худро ҳамроҳ НАМЕКУНАНД —
маҳз ҳамон функсияҳое санҷида мешаванд, ки view-ҳо даъват мекунанд.

## 3. Шумораи query (хурд == калон, аз ҳаҷм НОвобаста)

| Endpoint | Query (хурд, leads=50) | Query (калон, leads=1000) | Баробар? |
| --- | ---: | ---: | :---: |
| summary | 5 | 5 | ✅ |
| funnel | 8 | 8 | ✅ |
| pipeline | 2 | 2 | ✅ |
| sources | 4 | 4 | ✅ |
| agents | 7 | 7 | ✅ |
| activities | 2 | 2 | ✅ |
| showings | 3 | 3 | ✅ |
| reservations | 2 | 2 | ✅ |

Ҳеҷ endpoint ҳангоми даҳкарата афзоиши маълумот як query-и иловагӣ ҳам
намезанад — N+1 нест.

## 4. EXPLAIN ANALYZE (PostgreSQL 16, docker-compose.test.yml)

Иҷро: dataset-и калон дар контейнери `backend-test` сохта шуд, се ҳисоби
вазнинтарин (`funnel`, `pipeline`, `agents`) иҷро ва барои query-ҳои аз ҳама
сустарашон `EXPLAIN (ANALYZE, BUFFERS)` гирифта шуд — **баъд аз `ANALYZE`**
(нигоҳ ба §4.3, чаро ин муҳим аст).

### 4.1 Ҷадвали натиҷа (баъди `ANALYZE`)

| Ҳисоб | Query (моҳият) | Навъи scan | Index-и истифодашуда | Вақти иҷро |
| --- | --- | --- | --- | ---: |
| funnel | `lead_status_history` GROUP BY lead (қадами lead_created) | Seq Scan + Hash Join + HashAggregate | — (seq scan интихоби дурусти planner дар 2.4k сатр) | 0.91 ms |
| funnel | `lead_status_history` GROUP BY lead (қадами contacted) | Seq Scan + Hash Join + HashAggregate | — | 0.77 ms |
| funnel | `opportunity_stage_history` GROUP BY deal (қадами opportunity_created) | Seq Scan + Hash Join + HashAggregate | — | 0.48 ms |
| pipeline | GROUP BY stage болои deal-ҳои OPEN | Seq Scan + HashAggregate | — | 0.32 ms |
| pipeline | рӯйхати марҳилаҳо (`dictionary_queryset`) | Seq Scan (12 сатр) | — | 0.04 ms |
| agents | GROUP BY agent болои 5000 фаъолият | Seq Scan + HashAggregate | — | 1.20 ms |
| agents | GROUP BY agent болои 1000 lead | Seq Scan + HashAggregate | — | 0.39 ms |
| agents | GROUP BY agent болои 500 deal | Seq Scan + HashAggregate | — | 0.26 ms |

**Хулоса:** query-и вазнинтарини тамоми муҳаррик — GROUP BY болои 5000
фаъолият — 1.2 ms мегирад. Ҳамаи наќшаҳо як марҳилаи aggregate доранд ва бе
ҳалқаи такрорӣ (nested loop бо N loops) кор мекунанд.

### 4.2 Дар бораи seq scan-ҳо: чаро index илова НАШУД

Дар ин ҳаҷм (ҷадвали калонтарин — 5.5k сатр, ~232 саҳифаи buffer) PostgreSQL
seq scan-ро ҚАСДАН интихоб мекунад: хондани пурраи ҷадвали хурд аз даводави
index арзонтар аст. Ин интихоби дурусти planner аст, на набудани index —
пеш аз `ANALYZE` ҳамин query-ҳо маҳз бо index-ҳои мавҷуда
(`crm_opportu_company_c9aa18_idx` — `(company, opportunity)`-и таърих,
`crm_lead_company_892cff_idx` — `(company, assigned_to, status)`,
`crm_opportu_company_d6ee02_idx` — `(company, stage)`) кор мекарданд, яъне
барои ҳолати «база калон, ширкат хурд» роҳи index-ӣ аллакай мавҷуд аст ва
planner худаш ба он мегузарад.

Аз ин рӯ **index-и нав илова накардем** — зарурати возеҳ нест. Номзадҳо барои
оянда (танҳо агар ҷадвалҳои таърих ба миллионҳо расанд ва профили воқеӣ
дардро нишон диҳад) дар §6 қайд шудаанд.

### 4.3 Огоҳии муҳим: `ANALYZE` баъди bulk-load

Дар иҷрои АВВАЛ (бе `ANALYZE`) planner ҳамаи ҷадвалҳои нав bulk-шударо
`rows=1` мепиндошт ва nested-loop-и бардурӯғ месохт: query-и funnel болои
`opportunity_stage_history` ба 18 ms мерасид (719 × 245 муқоисаи join filter,
175 564 сатри партофташуда). Баъди `ANALYZE` ҳамон query 0.48 ms шуд — 37×
тезтар, бо hash join.

Барои санҷишҳо ин танҳо огоҳии методикӣ аст (autovacuum дар истеҳсолот инро
худаш мекунад), вале барои ҷараёнҳои воридоти оммавии оянда (import-и Phase 3)
хулосаи амалӣ дорад: **баъди bulk-import-и калон `ANALYZE`-и ҷадвалҳои
дахлдорро иҷро кардан лозим** — вагарна то autovacuum-и навбатӣ ҳисоботҳо бо
нақшаҳои ғайриоптималӣ кор мекунанд.

## 5. Натиҷаи иҷрои санҷишҳо

| Фармон | Натиҷа |
| --- | --- |
| `pytest tests/test_crm_analytics_performance.py -q` | 21 тест сабз |
| `pytest -q --tb=no` (тамоми маҷмӯа) | ҳама сабз (exit 0, танҳо warning-ҳои маълуми DRF) |
| `mypy apps` | Success: no issues found in 228 source files |
| `ruff format` / `ruff check` | тоза |

## 6. Тавсияҳо (бе амал — то зарурати возеҳ)

1. **Index-и нав ҳоло лозим нест** (§4.2). Агар ҷадвалҳои таърих ба миллионҳо
   сатр расанд, номзадҳои аввалини баррасӣ: index-и таркибии
   `(company, to_status, created_at)` барои `crm_lead_status_history` /
   `reservations_status_history` (қадамҳои funnel маҳз бо ҳамин се сутун филтр
   мекунанд) ва `(company, status, assigned_to)`-и мавҷударо кофӣ месанҷем.
   Қарор танҳо баъди profiling дар маълумоти воқеӣ.
2. **`ANALYZE` баъди bulk-load** — ба ҷараёни import-и оянда илова шавад
   (§4.3).
3. **Васли URL** — endpoint-ҳои analytics то ҳол ба `apps/crm/urls.py` васл
   нашудаанд (қадами ҷудогонаи соҳиби репозиторий); то он вақт тестҳои
   API-сатҳ 404 медиҳанд ва ин интизории дуруст аст.
