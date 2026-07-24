# Performance Testing — санҷиши коркард ва сарбории BuildHub (нагрузочное тестирование)

> Ҷузъи [11-quality](./definition-of-done.md) · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс).
> Ин ҳуҷҷат муайян мекунад, ки BuildHub-ро чӣ гуна барои **performance** (сарбории воқеӣ) месанҷем: кадом сенария, бо кадом абзор, бо кадом ҳадаф (target/SLO), ва чӣ вақт release-ро блок мекунад.
>
> **Targets дар ин ҷо `Assumption`-анд** то андозагирии воқеӣ дар staging бо додаҳои production-like — ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

Ҳуҷҷатҳои алоқаманд:
- Quality: [definition-of-done.md](./definition-of-done.md) · [migration-testing.md](./migration-testing.md) · [security-testing.md](./security-testing.md) · [backup-restore-testing.md](./backup-restore-testing.md)
- Architecture: [scalability](../04-architecture/scalability.md) · [caching](../04-architecture/caching.md) · [background-jobs](../04-architecture/background-jobs.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [realtime-architecture](../04-architecture/realtime-architecture.md)
- Data: [indexing-strategy](../05-data/indexing-strategy.md) · [invariants](../05-data/invariants.md)
- API: [concurrency](../06-api/concurrency.md) · [pagination-filtering](../06-api/pagination-filtering.md) · [idempotency](../06-api/idempotency.md) · [endpoint-catalog](../06-api/endpoint-catalog.md)
- Infra: [monitoring](../10-infrastructure/monitoring.md) · [ci-cd](../10-infrastructure/ci-cd.md) · [environments](../10-infrastructure/environments.md)
- Domains: [properties](../03-domains/properties.md) · [crm](../03-domains/crm.md) · [bookings](../03-domains/bookings.md)
- Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Санҷиши performance исбот мекунад, ки BuildHub дар зери **сарбории воқеии tenant** (миқдори реалистии Unit, Lead, корбар, booking ҳамзамон) дар доираи **latency ва throughput target** кор мекунад ва зери сарбори ба таври **пешбинишаванда** (predictable) вайрон намешавад (graceful degradation, на collapse).

Мақсадҳои мушаххас:
- Муайян кардани **hot path**-ҳо (Chessboard-и бинои калон, CRM lists, concurrent booking, report queries) ва санҷиши онҳо алоҳида.
- Гузоштани **баҷет (budget)** барои latency/DB query/payload ва блок кардани regression.
- Санҷиши **concurrency correctness** зери сарбор (optimistic locking, `SELECT FOR UPDATE`, idempotency) — на танҳо суръат, балки **дурустӣ** зери рақобат.
- Санҷиши рафтори система ҳангоми **tenant калон** vs **бисёр tenant хурд** (shared DB + shared schema → ниг. [multi-tenancy](../04-architecture/multi-tenancy.md)).

## 2. Scope (Доира)

**Дар доира (MVP):**
- Backend API (DRF) latency ва throughput дар hot endpoint-ҳо.
- DB query performance (индекс, N+1, seq scan) → [indexing-strategy](../05-data/indexing-strategy.md).
- Concurrent write correctness (booking race, discount approval race).
- Report/aggregate queries (dashboard, chessboard availability, sales funnel).
- Celery task throughput (Excel import, notification fan-out, receipt PDF).
- WebSocket/Channels зери N connection (chessboard realtime update).

**Берун аз доира (ҳоло):**
- Load-и AI/Intelligence (марҳилаи баъдӣ).
- Load-и mobile (Flutter, future).
- Multi-region / geo-latency (single-region MVP → [scalability](../04-architecture/scalability.md)).
- Chaos engineering ва DR failover тайминг (қисман дар [backup-restore-testing](./backup-restore-testing.md)).

## 3. Actors (Иштироккунандагон)

| Actor | Нақш дар performance testing |
|---|---|
| Backend engineer | Test-и k6/locust менависад, budget мегузорад, regression-ро ислоҳ мекунад |
| QA / SDET | Сенарияи load-ро нигоҳ медорад, натиҷаро тафсир мекунад |
| SRE / DevOps | Staging-и production-like, monitoring, resource sizing → [monitoring](../10-infrastructure/monitoring.md) |
| Tech lead | Target/SLO-ро тасдиқ мекунад, gate-и release |
| DBA (ё backend бо нақши DBA) | `EXPLAIN ANALYZE`, index tuning |

## 4. Test environment (Муҳити санҷиш)

Load test **ҳеҷ гоҳ дар production** иҷро намешавад. Муҳит: **`staging` production-like** → [environments](../10-infrastructure/environments.md).

Талабот ба муҳит:
- Ҳамон версияи PostgreSQL, Redis, instance type ки production (ё нисбати мутаносиб маълум).
- **Production-like seed data** — на table-и холӣ. Ниг. §5.
- Изолятсия: load test дар вақти худ, бе трафики дигар, то натиҷа ифлос нашавад.
- Monitoring фаъол: p50/p95/p99, DB query time, CPU/mem, Redis, Celery queue depth, connection pool saturation.

> **Assumption (PERF-ENV):** staging ~ 50% resource-и production. Натиҷаро бо коэффисиент танзим мекунем то бенчмарки воқеии production. → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 5. Test data model (Додаҳои санҷишӣ — production-like)

Performance бе ҳаҷми воқеии дода маъно надорад. Seed generator (fixture/factory) бояд **tenant калон** ва **бисёр tenant** созад:

| Объект | Ҳаҷми "tenant калон" (Assumption) | Ҳаҷми парк (fleet) |
|---|---|---|
| Company (tenant) | — | 200 tenant |
| Project | 15 / tenant | 3 000 |
| Building | 4 / project | 12 000 |
| Unit (объекти фурӯш) | 400–1 200 / building калон | ~3–5 млн сатр |
| Lead | 50 000 / tenant калон | ~2 млн |
| Client | 20 000 / tenant | — |
| Activity (CRM) | 500 000 / tenant калон | — |
| Booking (active+history) | 200 000 / tenant | — |
| Payment (ledger сатр) | 1–2 млн / tenant калон | — |
| audit_log | даҳҳо млн (append-only) | — |

Талабот:
- Ҳар сатр `company_id` дуруст — то TenantScopedManager дар load ҳам филтр кунад ([data-isolation](../04-architecture/data-isolation.md)).
- Тақсимоти ғайрияксон (skew): 1–2 tenant хеле калон, аксарият хурд — то hot tenant-ро санҷем.
- Chessboard target: як **building = 1 200 Unit** дар як подъезд/этаж grid — сенарияи бадтарин.

> **Open Question (PERF-DATA):** ҳаҷми воқеии tenant калони аввалин муштарӣ? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md). Ададҳои боло — assumption.

## 6. Performance targets / SLO (Ҳадафҳо — Assumption)

> Ҳамаи ин ададҳо **`Assumption` (PERF-SLO)**-анд то validation дар staging. Онҳо budget-и аввалин мегузоранд, на ваъда.

**Latency (server-side, бе network то браузер), зери сарбори номиналӣ:**

| Категория endpoint | p50 | p95 | p99 | Эзоҳ |
|---|---|---|---|---|
| Read сабук (detail, GET one) | ≤ 80 ms | ≤ 250 ms | ≤ 500 ms | cache-friendly |
| List бо pagination + filter (CRM leads, units) | ≤ 150 ms | ≤ 400 ms | ≤ 800 ms | keyset pagination тавсия → [pagination-filtering](../06-api/pagination-filtering.md) |
| Chessboard (building калон, availability grid) | ≤ 300 ms | ≤ 700 ms | ≤ 1200 ms | aggregate + cache |
| Write транзаксионӣ (booking create) | ≤ 200 ms | ≤ 600 ms | ≤ 1000 ms | includes lock |
| Report/dashboard aggregate | ≤ 500 ms | ≤ 1500 ms | ≤ 3000 ms | pre-aggregate тавсия |
| Auth (login, token refresh) | ≤ 120 ms | ≤ 350 ms | ≤ 700 ms | Argon2 cost таъсир мекунад |

**Throughput / capacity (Assumption):**
- ≥ 200 req/s sustained дар як backend node бо p95 дар доира.
- Error rate < 0.1% (5xx) зери сарбори номиналӣ; < 1% дар пик.
- WebSocket: ≥ 5 000 connection ҳамзамон / node (chessboard viewers) бе message lag > 2s.
- Celery: Excel import 10 000 сатр ≤ 90 s; notification fan-out 1 000 гиранда ≤ 30 s.

**Resource ceiling:**
- DB CPU < 70% дар сарбори номиналӣ (ҳошия барои пик).
- Connection pool saturation < 80%.
- Redis memory дар доираи eviction policy бе thrash.

> Legend: **p95** = 95-ум процентил (95% дархостҳо тезтар аз ин). SLO-и асосии gate = **p95**.

## 7. Load profiles / scenarios (Профилҳои сарбор)

### 7.1 Chessboard-и бинои калон (hot path #1)
Сенарияи бадтарин: building бо **1 200 Unit**, corridor-и фурӯшанда grid-ро мекушоянд, filter/status рангоранг, realtime update ҳангоми booking.
- **Test:** GET chessboard availability барои building калон, 50–200 корбари ҳамзамон, mix бо filter (status, floor, price range).
- **Хатар:** N+1 (Unit → pricing → booking status), seq scan рӯи миллион Unit бе index composite `(company_id, building_id, status)`.
- **Тасдиқ:** query count собит (бе N+1), cache hit рӯи availability snapshot, WebSocket update < 2s пас аз booking.
- Ниг. [caching](../04-architecture/caching.md), [realtime-architecture](../04-architecture/realtime-architecture.md).

### 7.2 CRM lists (hot path #2)
Lead/Client/Activity list бо filter, search, sort, pagination рӯи tenant бо 50k+ Lead.
- **Test:** GET `/api/v1/leads?status=&assigned_to=&q=&ordering=` бо offset-и амиқ ва keyset.
- **Хатар:** deep OFFSET pagination (OFFSET 100000 → seq scan), ILIKE search бе trigram index, sort бе index.
- **Тасдиқ:** keyset pagination собит-latency новобаста аз саҳифа; index рӯи `(company_id, status, created_at)`; search index.
- Ниг. [pagination-filtering](../06-api/pagination-filtering.md), [crm](../03-domains/crm.md).

### 7.3 Concurrent bookings (hot path #3 — correctness зери сарбор)
N корбар як Unit-ро ҳамзамон бронь мекунанд (double-booking race).
- **Test:** 50–500 virtual user як `unit_id`-ро дар як лаҳза POST booking мекунанд.
- **Тасдиқ (муҳимтарин):** **фақат 1** booking муваффақ; бақия `409 Conflict`/optimistic lock error, ягон double-book. Idempotency-Key такрорро safe мекунад ([idempotency](../06-api/idempotency.md)).
- **Механизм:** `SELECT FOR UPDATE` + `row_version` optimistic lock ([concurrency](../06-api/concurrency.md), [invariants](../05-data/invariants.md) INV-booking).
- Инчунин: discount approval race (ду approver як booking).
- **Метрика:** lock wait time, deadlock rate (бояд ~0), throughput бо contention.

### 7.4 Report / dashboard queries (hot path #4)
Sales funnel, availability summary, payment schedule due, revenue дар давра.
- **Test:** dashboard load барои tenant калон, mix бо filter davra/project.
- **Хатар:** full aggregate рӯи миллион payment/booking дар request time.
- **Тасдиқ:** pre-aggregation / materialized snapshot / cached counter; query time дар budget; ягон lock-и дароз рӯи table-и transactional.
- Ниг. [reports-catalog](../02-product/reports-catalog.md).

### 7.5 Load shapes (шакли сарбор)
| Shape | Мақсад |
|---|---|
| **Smoke** | 1–5 VU, ~1 дақ — тезтар аз deploy, sanity |
| **Load (baseline)** | сарбори номиналӣ, 10–30 дақ — SLO gate |
| **Stress** | зиёд кардан то шикаст — ёфтани breaking point |
| **Spike** | ногаҳон 10x (масалан кушодани фурӯши нав) — recovery санҷиш |
| **Soak / endurance** | 2–8 соат сарбори миёна — memory leak, connection leak, cache growth |

## 8. Tooling (Абзорҳо)

**Тавсияи асосӣ: [k6](https://k6.io)** (JS scenario, CI-friendly, thresholds native).

**Alternative: Locust** (Python — ба стеки backend наздик, бо распределённый worker).

| Меъёр | k6 | Locust |
|---|---|---|
| Забон | JS | Python (ба тим наздиктар) |
| CI integration | аъло (exit code + threshold) | хуб |
| Distributed | k6 cloud / operator | native master/worker |
| Метрика | built-in p95/p99, custom | built-in, extensible |

**Қарор (DEC-PERF-TOOL):** **k6** барои API/HTTP load (threshold-и декларативӣ мустақим release-ро блок мекунад); **Locust** ихтиёрӣ барои сенарияи мураккаби stateful бо Python.
- **Rationale:** k6 threshold → CI gate бе glue-code; резюме p95/p99 стандартӣ.
- **Trade-off:** тими Python-ро JS барои test лозим мешавад.
- **Risk:** k6 stateful workflow-и мураккабро (login → booking → payment chain) душвортар мекунад → барои онҳо Locust.
- **Alternative:** Gatling (Scala) — қавӣ, вале забони бегона; JMeter — вазнин, XML, рад.

Абзорҳои иловагӣ:
- **`EXPLAIN (ANALYZE, BUFFERS)`** — таҳлили ҳар query-и hot.
- **`django-silk` / `nplusone`** — ошкори N+1 дар dev/CI.
- **`pg_stat_statements`** — top query дар staging зери load.
- **Locust/k6 + Grafana** — визуализатсия ([monitoring](../10-infrastructure/monitoring.md)).

## 9. Workflow (Раванди иҷро)

```
1. Seed production-like data (§5) дар staging
2. Warm-up (cache, connection pool)   → натиҷаи cold алоҳида қайд
3. Smoke test (sanity)
4. Baseline load (SLO gate) бо monitoring фаъол
5. EXPLAIN ANALYZE рӯи query-ҳои сусттарин
6. Stress + Spike + Soak (даврӣ, на ҳар PR)
7. Тафсир: p95/p99 vs target, error rate, resource
8. Regression? → block / tune / assumption-ро нав кун
9. Ҳисобот + сабти baseline нав (trend)
```

## 10. CI/CD integration (Ҳамгироӣ бо pipeline)

→ [ci-cd](../10-infrastructure/ci-cd.md)

| Test | Кай | Gate? |
|---|---|---|
| N+1 detection (`nplusone`) | ҳар PR | **Ҳа** — fail агар query нав |
| Smoke load (k6, 1 дақ) | ҳар merge ба main | Ҳа (агар p95 > budget × 1.5) |
| Baseline load | nightly / pre-release | Ҳа (release gate) |
| Stress / Spike / Soak | ҳафтаина / pre-release | Ҳисобот, на hard-block |

k6 threshold мисол (кӯтоҳ, барои фаҳмонидан):
```js
export const options = {
  thresholds: {
    http_req_duration: ['p(95)<400', 'p(99)<800'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};
```

## 11. Metrics (Метрикаҳо)

- **Latency:** p50/p95/p99 (client-observed + server-side).
- **Throughput:** req/s, booking/s.
- **Error rate:** 4xx (legit? 409 бо contention нормал), 5xx (bug).
- **DB:** query time, calls/req (N+1 indicator), lock wait, deadlock count, connection pool saturation, seq-scan ratio.
- **Redis:** hit ratio, memory, evictions.
- **Celery:** queue depth, task latency, retry rate.
- **WS:** connection count, message latency, dropped.
- **Resource:** CPU, mem, GC (агар), open FD.

## 12. Edge cases & failure scenarios (Ҳолатҳои канорӣ)

- **Tenant калони танҳо** трафики node-ро мегирад → "noisy neighbor" дар shared DB. Санҷиш: як tenant калон load дорад — оё tenant хурд низ latency-и бад мегирад? → тадбир: rate-limit per-tenant, connection budget.
- **Deep pagination** (OFFSET 500000) — latency таркиш. Тасдиқ: keyset.
- **Cache stampede** — expiry-и ҳамзамон рӯи chessboard snapshot → thundering herd ба DB. Тадбир: jitter/lock ([caching](../04-architecture/caching.md)).
- **Celery backlog** — Excel import калон queue-ро банд мекунад → notification дер. Тадбир: queue алоҳида/priority.
- **Connection pool exhaustion** зери spike → 5xx cascade. Тадбир: pool sizing + circuit.
- **Lock convoy** дар booking hot Unit → throughput афтод. Тасдиқ: deadlock ~0, wait дар доира.
- **WebSocket fan-out** ба 5000 viewer ҳангоми як booking → CPU spike дар Channels layer.

## 13. Security & tenant safety (Амният ҳангоми load)

- Load test **бо додаҳои сунъӣ**; ягон PII-и воқеӣ дар staging → [data-protection](../08-security/data-protection.md).
- Тасдиқ: зери сарбор ҳам TenantScopedManager кор мекунад — **regression test-и cross-tenant дар зери concurrency** (race метавонад isolation-ро вайрон кунад?). → [security-testing](./security-testing.md), [multi-tenancy](../04-architecture/multi-tenancy.md).
- Auth cost (Argon2): зери load login CPU-ро мегирад — sizing ба назар гирифта шавад.

## 14. Performance regression policy (Сиёсати regression)

- Baseline нигоҳ дошта мешавад (trend). p95 бадтар аз **+20%** нисбат ба baseline бе сабаб = **regression** → блоки release ё waiver бо сабт.
- N+1-и нав = **автоматӣ fail**.
- Ҳар tuning (index, cache) бо баъд-андоза (before/after) сабт мешавад.

## 15. Testing checklist (пеш аз release)

- [ ] Chessboard building калон дар p95 target.
- [ ] CRM list keyset, собит-latency рӯи саҳифаи амиқ.
- [ ] Concurrent booking: 0 double-book, 409 дуруст, deadlock ~0.
- [ ] Report queries pre-aggregated, дар budget.
- [ ] N+1 gate дар CI фаъол.
- [ ] Soak 2 соат бе memory/connection leak.
- [ ] Tenant калон noisy-neighbor-ро паҳн намекунад.
- [ ] Baseline сабт ва бо target муқоиса шуд.

## 16. Risks (Хатарҳо)

| Risk | Таъсир | Тадбир |
|---|---|---|
| Target-ҳо assumption, воқеӣ дигар | budget нодуруст | validation дар staging, review |
| Staging ≠ production sizing | натиҷаи гумроҳкунанда | коэффисиент + production canary |
| Seed data ғайривоқеӣ | hot path пинҳон мемонад | skew-и воқеӣ, tenant калон |
| Load test дар prod иштибоҳан | data corruption / outage | манъи қатъӣ, танҳо staging |
| Concurrency bug фақат зери load | double-book дар prod | stress + correctness assertion |

## 17. Open questions

→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- PERF-SLO: target-ҳои воқеии p95/throughput баъди аввалин муштарии калон.
- PERF-DATA: ҳаҷми воқеии tenant калон.
- PERF-ENV: нисбати staging/production ва коэффисиенти танзим.
- Оё per-tenant rate-limit/quota дар MVP лозим аст ё баъд?

## 18. Acceptance criteria (Меъёри қабул)

- [ ] Ҳар 4 hot path (chessboard, CRM list, concurrent booking, report) test-и load доранд.
- [ ] Target-ҳо ҳамчун `Assumption` сабт ва дар CI ҳамчун threshold амалӣ.
- [ ] Concurrent booking correctness зери сарбор исбот (0 double-book).
- [ ] N+1 gate дар pipeline.
- [ ] Baseline сабтшуда ва regression policy фаъол.
- [ ] Ин ҳуҷҷат бо [scalability](../04-architecture/scalability.md), [indexing-strategy](../05-data/indexing-strategy.md), [concurrency](../06-api/concurrency.md) ҳамоҳанг.
