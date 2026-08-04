# Phase 5 — Ҳисоботи performance

**Шоха:** `feat/phase-5-construction-management`
Далел: `backend/tests/test_construction_performance.py`, `tests/perf_construction.py`.

Ҳадафи асосии §25: **ҳеҷ N+1**. Ҳар endpoint-и рӯйхат бо
`select_related`/`prefetch_related` пӯшонида шуда ва бо тести буҷети query
таъмин шудааст.

---

## 1. Буҷети query (query budget)

`test_construction_performance.py` ду принсипро месанҷад:

1. **Ҳар пурсиши каноникӣ = ЯК SQL.** `test_one_page_costs_one_query` — рӯйхати
   task, WBS, defect ва ғ. бо `select_related` дар ЯК пурсиш меояд.
2. **Шумораи query аз ҳаҷми dataset вобаста НЕСТ.**
   `test_query_count_is_independent_of_dataset_size` — 10 ё 1000 сатр, ҳамон
   шумораи query (санҷиши воқеии N+1).

Мисолҳои мушаххас:
* `test_reading_the_task_page_does_not_touch_related_rows_one_by_one` — саҳифаи
  task related-ро сатр ба сатр НАМЕГИРАД.
* `test_reading_the_document_registry_does_not_touch_revisions_one_by_one` —
  `current_revision__file` дар `select_related`.
* `test_gantt_payload_costs_exactly_three_queries_at_any_size` — Gantt дар ҳама
  андоза МАҲЗ 3 query.

## 2. Нақшаи иҷро ва индексҳо

Тест `EXPLAIN (ANALYZE, BUFFERS)`-и ҳашт пурсиши каноникиро дар PostgreSQL иҷро
мекунад (нақшаи ВОҚЕАН интихобшуда бо вақти воқеӣ) ва `pg_indexes`-ро месанҷад.
SQLite `EXPLAIN QUERY PLAN`/`sqlite_master`-ро истифода мебарад — ҳарду ҳамон
саволро мепурсанд.

* Буҷети вақти иҷро аз рӯи худи `EXPLAIN ANALYZE` (миллисония) сабт шудааст.
* Ҳар пурсиш индекси даркориро дорад (FK-ҳо, `company`, `project`, `status`).

## 3. `ANALYZE` — доми Phase 4.5

Пас аз сохтани ҳар ду dataset як бор `ANALYZE` иҷро мешавад
(`test_construction_performance.py:380`). Бе он planner-и PostgreSQL нақшаи
фалокатбор мегирад ва тест ба таври сохта FAIL мешавад — ин таҷрибаи воқеии
Phase 4.5 буд.

## 4. Кэши analytics

9 endpoint-и analytics натиҷаро бо TTL кэш мекунанд
(`CONSTRUCTION_ANALYTICS_CACHE_TTL`). Celery task
`refresh_construction_analytics_cache` онро пеш аз истфода нав мекунад, бинобар ин
дархости корбар ба ҳисобкунии вазнин намерасад.

## 5. Rollup

`services_rollup.py` пешрафтро аз task → WBS → stage боло меғелонад. Он дар як
гузариш (не сатр ба сатр) ҳисоб мешавад, то навсозии пешрафт N+1 наорад.

## 6. Хулоса

| Ченак | Ҳолат |
|---|---|
| N+1 дар рӯйхатҳо | НЕСТ — тести буҷети query |
| Query аз ҳаҷм вобаста | НЕСТ — санҷида |
| Индексҳо | ҳама пурсиш индекс дорад (`pg_indexes`) |
| Gantt payload | 3 query дар ҳар андоза |
| Analytics | кэш + task-и нав кардан |
| `ANALYZE` дар тест | ҲАСТ (пешгирии false FAIL) |
