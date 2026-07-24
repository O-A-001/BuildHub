# Indexing Strategy (Стратегияи индексатсия) — PostgreSQL

> Ҷузъи [05-data](../README.md) · Стратегияи индексҳо барои BuildHub дар PostgreSQL: composite index-и **company_id-first**, chessboard, филтрҳои CRM, payment schedule, partial unique (active booking), full-text/trigram search, ва partitioning (audit, stock_movement).
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

Ҳуҷҷатҳои алоқаманд:
- Invariants → [./invariants.md](./invariants.md) · Entities → [./entity-catalog.md](./entity-catalog.md) · Status transitions → [./status-transitions.md](./status-transitions.md)
- Caching → [../04-architecture/caching.md](../04-architecture/caching.md) · Scaling → [../04-architecture/scaling.md](../04-architecture/scalability.md)
- Домены → [../03-domains/properties.md](../03-domains/properties.md) · [../03-domains/crm.md](../03-domains/crm.md) · [../03-domains/bookings.md](../03-domains/bookings.md) · [../03-domains/payments.md](../03-domains/payments.md) · [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md)
- Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md) · Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Glossary → [../GLOSSARY.md](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Муайян кардани **стратегияи индексатсияи** BuildHub дар PostgreSQL — модели **shared DB + shared schema multi-tenant** (Company=Tenant, ҳар сатр `company_id`). Ҳадафҳо:
1. Ҳар query-и tenant-scoped selective ва арзон бошад (**company_id ҳамеша дар пеши composite index**).
2. Read-heavy сатҳҳо (chessboard, CRM list, dashboard) бе seq scan кор кунанд.
3. Инвариантҳо (INV-002 partial unique, INV-010 business keys) бо index иҷро шаванд → ниг. [./invariants.md](./invariants.md).
4. Ҷустуҷӯи матнӣ (client name, unit code) бо trigram/FTS.
5. Jadvалҳои афзоишёбанда (audit_log, stock_movement) тавассути partitioning идорашаванда монанд.

## 2. Scope (Доира)

**Дар доира:** B-tree composite, partial index, unique (аз ҷумла invariant-enforcing), GIN trigram/FTS, BRIN барои time-series, декларативии range/list partitioning, эзоҳ оид ба covering (`INCLUDE`).

**Берун аз доира:** query tuning-и мушаххаси ҳар endpoint (ниг. [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)), read-replica routing (→ [../04-architecture/scaling.md](../04-architecture/scalability.md)), application cache (→ [../04-architecture/caching.md](../04-architecture/caching.md)).

## 3. Принсипҳои асосӣ (Guiding principles)

1. **company_id-first (қоидаи №1).** Ҳар index дар jadvали tenant-scoped бо `company_id` **оғоз** мешавад. Сабаб: ҳар query аз `TenantScopedManager` `WHERE company_id = :tenant` дорад; аввалин сутуни index бояд онро мувофиқ кунад, вагарна PostgreSQL index-ро самаранок истифода намебарад.
   - **Trade-off:** `company_id` селективияти паст дорад (арзиши такроршаванда) — вале дар композит бо сутуни дуюми селективӣ index боз ҳам муассир. Танҳо index рӯи `company_id` каммаъно аст; ҳамеша composite.
2. **Index барои workload, на барои сутун.** Индекс аз рӯи query-и воқеӣ (WHERE + ORDER BY + JOIN) сохта мешавад, на «ҳар FK-ро index кун».
3. **Invariant-enforcing index-ҳо ҳатмӣ** (partial unique, composite unique) — ниг. [./invariants.md](./invariants.md).
4. **Write-cost-ро эҳтиром кун.** Ҳар index write-ро суст ва storage-ро зиёд мекунад; барои jadvали write-heavy (payment, stock_movement, audit_log) индексҳоро махсус интихобан илова мекунем.
5. **Selective ORDER BY-и index-covered** барои pagination-и keyset (не OFFSET-и калон).

---

## 4. company_id-first composite indexes (намунаҳо)

Формати умумӣ: `(company_id, <filter cols>, <sort col>)`.

| Jadval | Query-и маъмул | Index |
|---|---|---|
| `unit` | рӯйхати unit-и project бо status | `(company_id, project_id, status)` |
| `booking` | booking-ҳои фаъоли фурӯшанда | `(company_id, agent_id, status, expires_at)` |
| `client` | client-ҳои филиал, навтарин аввал | `(company_id, branch_id, created_at DESC)` |
| `payment` | пардохтҳои contract, аз рӯи сана | `(company_id, contract_id, paid_at)` |
| `activity` | фаъолиятҳои lead | `(company_id, lead_id, created_at DESC)` |

**Чаро на index-и ҷудогона рӯи ҳар сутун:** PostgreSQL метавонад чанд index-ро bitmap-and кунад, вале composite барои query-и маъмул тезтар ва covering-friendly. Танҳо индексҳои single-column-ро вақте илова мекунем, ки сутун мустақилона филтр мешавад (масалан `unit.status` барои dashboard-и умумӣ).

> Assumption A-IDX-1: аксари jadvалҳо `branch_id`-ро низ доранд (scope company/branch/project/own). Барои scope-и branch, index-ҳо `(company_id, branch_id, ...)` мешаванд. Тасдиқ дар [./entity-catalog.md](./entity-catalog.md).

---

## 5. Chessboard (шахматка) — read-heavy grid

Chessboard = grid-и Unit-ҳо аз рӯи `Project → Building → Block → Entrance(подъезд) → Floor` бо `status` ва `price` барои ҳар Unit. Read-heavy, филтр аз рӯи иерархия.

**Query-и асосӣ:** «ҳамаи unit-ҳои як Building/Entrance бо status ва price».

**Индексҳо:**
```sql
-- дастрасии grid аз рӯи иерархия
CREATE INDEX ix_unit_chessboard
  ON unit (company_id, building_id, entrance_id, floor_no, unit_no);

-- filter-и status дар доираи project (масалан «ҳамаи AVAILABLE»)
CREATE INDEX ix_unit_status
  ON unit (company_id, project_id, status);

-- covering: аз index price/status-ро гирем бе heap fetch
CREATE INDEX ix_unit_chessboard_cover
  ON unit (company_id, building_id, entrance_id, floor_no)
  INCLUDE (status, base_price, unit_no, area);
```

**Chessboard-и caching:** grid бо TTL кӯтоҳ кэш мешавад ва бо domain event (`unit.status_changed`) invalidate → ниг. [../04-architecture/caching.md](../04-architecture/caching.md). Index барои recompute-и арзон.

- **Trade-off (covering/`INCLUDE`):** index-и калонтар, write гаронтар — вале chessboard read >> write, пас арзанда. Барои `unit`-и write-heavy (нест дар мо) covering-ро эҳтиёт мекардем.
- **Alternative (рад):** materialized view барои chessboard — рад дар MVP: invalidation-и MV дар realtime мураккаб; cache + covering index кофӣ. Метавонад дар Intelligence-фаза баррасӣ шавад.

---

## 6. CRM filters (Lead / Client / Activity)

Screens-и CRM филтрҳои combinatorial доранд: status, agent, source, sana range, next-action. Индекс барои маъмултарин комбинатсияҳо, на барои ҳама.

```sql
-- pipeline-и lead: филтр status + owner, сорт аз рӯи навбат
CREATE INDEX ix_lead_pipeline
  ON lead (company_id, status, owner_id, created_at DESC);

-- «lead-ҳои ман бо амали фардо» — partial барои сатри фаъол
CREATE INDEX ix_lead_next_action
  ON lead (company_id, owner_id, next_action_at)
  WHERE status NOT IN ('WON', 'LOST');

-- source analytics (reports)
CREATE INDEX ix_lead_source
  ON lead (company_id, source, created_at);

-- activity timeline
CREATE INDEX ix_activity_owner
  ON activity (company_id, owner_id, created_at DESC);
```

**Партиал барои сатри фаъол:** аксари lead-ҳо terminal (`WON`/`LOST`) мешаванд; partial index танҳо сатри кориро мепӯшонад → хурдтар, тезтар.

- **Trade-off:** ҳар филтр-комбинатсияи нодир index надорад → баъзе query bitmap scan ё partial index-scan мекунанд. Ин қабулшуда: index барои top-N query, на ҳама.
- **Risk:** «index bloat» аз индексҳои зиёди CRM. Пешгирӣ: танҳо индекс барои query-и профилшуда (pg_stat_statements) илова мекунем; ниг. §12.

---

## 7. Payment schedule & payments

Payment schedule = ҷадвали пардохтҳои интизории contract; query-и маъмул — «пардохтҳои гузашта (overdue)», «графики contract», «cash flow дар давра».

```sql
-- график аз рӯи contract, тартиби сана
CREATE INDEX ix_pay_sched_contract
  ON payment_schedule (company_id, contract_id, due_date);

-- overdue scan (Celery Beat + dashboard): partial барои пардохтнашуда
CREATE INDEX ix_pay_sched_overdue
  ON payment_schedule (company_id, due_date)
  WHERE status IN ('PENDING', 'PARTIAL');

-- ledger-и payment: cash flow аз рӯи давра
CREATE INDEX ix_payment_period
  ON payment (company_id, paid_at, method);

-- reconciliation аз рӯи contract
CREATE INDEX ix_payment_contract
  ON payment (company_id, contract_id, paid_at);
```

**Overdue partial index** барои job-и рӯзонаи «ёдоварии қарз» (Celery Beat) ва dashboard-и debtors — сатри пардохтшуда индекс намешавад, пас scan хурд.

- **Trade-off:** `payment` append-only ledger аст (INV-004) — write-heavy; ҳар index write-ро гаронтар мекунад. Пас танҳо 2 index муҳим нигоҳ дошта мешавад, на бештар.
- Money invariant → [./invariants.md](./invariants.md) (INV-006); `paid_at`/`due_date` `timestamptz`.

---

## 8. Partial unique — active booking (invariant-enforcing)

SOURCE-и invariant → [./invariants.md](./invariants.md) (INV-002).

```sql
CREATE UNIQUE INDEX uq_booking_active_unit
  ON booking (company_id, unit_id)
  WHERE status IN ('PENDING_APPROVAL', 'ACTIVE');
```

Ин **ҳам invariant-ро иҷро мекунад** (як booking-и фаъол ба як unit) **ҳам query-и «оё unit банд аст?»-ро зуд мекунад** (index-only барои set-и хурди active). Дигар partial unique-ҳои invariant-enforcing:

```sql
-- contra-и payment ягона (INV-004)
CREATE UNIQUE INDEX uq_payment_reversal
  ON payment (company_id, reverses_id)
  WHERE reverses_id IS NOT NULL;

-- business keys (INV-010)
CREATE UNIQUE INDEX uq_contract_number ON contract (company_id, number);
CREATE UNIQUE INDEX uq_user_email ON app_user (company_id, lower(email));
```

- **Чаро partial:** unique танҳо дар зермаҷмӯи мантиқан фаъол; сатрҳои terminal (expired/cancelled booking) маҳдудият надоранд, пас корбар метавонад чанд booking-и гузаштаи ҳамон unit дошта бошад.
- **Trade-off:** тағйири set-и статус → migration-и index. Set дар domain doc қулф.

---

## 9. Full-text & trigram search (FTS / trigram)

Ҷустуҷӯ: номи Client (тоҷикӣ/русӣ), `unit_no`/code, номи Project, телефон. Fuzzy + substring лозим (`pg_trgm`), барои матни калон — FTS (`tsvector`).

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- trigram барои substring/typo дар номи client
CREATE INDEX ix_client_name_trgm
  ON client USING gin (full_name gin_trgm_ops);

-- ҷустуҷӯи unit аз рӯи код/рақам
CREATE INDEX ix_unit_code_trgm
  ON unit USING gin (unit_no gin_trgm_ops);

-- FTS барои матни озод (эзоҳ, тавсиф) — tsvector-и generated
ALTER TABLE lead ADD COLUMN search_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', coalesce(full_name,'') || ' ' || coalesce(phone,''))) STORED;
CREATE INDEX ix_lead_tsv ON lead USING gin (search_tsv);
```

**Забон:** `'simple'` config истифода мешавад (на `russian`/`english`), зеро контенти тоҷикӣ/русӣ омехта аст ва stemmer-и тоҷикӣ дар PG нест. Trigram барои fuzzy тоҷикӣ мувофиқтар.

- **Tenant scope дар search:** GIN trigram `company_id`-ро дар пеш дошта наметавонад (GIN single-expression). Пас query бояд `WHERE company_id = :tenant AND full_name % :q` — planner аввал trigram-ро истифода мебарад, баъд `company_id`-ро филтр. Барои tenant-и калон: composite btree `(company_id)` + trigram bitmap-and, ё partial GIN per каталог (Open Q O-IDX-2).
- **Trade-off (GIN):** сохтан ва update-и GIN гарон; write-ро суст мекунад. Барои jadvали search-heavy, read-heavy (client, unit) арзанда; барои write-heavy ledger — не.
- **Alternative (рад дар MVP):** Elasticsearch/OpenSearch — рад: пайдоиши infra-и иловагӣ; `pg_trgm` + FTS барои MVP кофӣ. Reassess дар Intelligence-фаза (ниг. [../13-future](../README.md)).

---

## 10. Partitioning — audit_log & stock_movement

Ин jadvалҳо **append-only ва афзоишёбанда** (unbounded growth): `audit_log` (ҳар mutation) ва `stock_movement` (ledger). Бе partitioning index/vacuum вазнин мешавад.

### 10.1 audit_log — range partition аз рӯи вақт (моҳона)

```sql
CREATE TABLE audit_log (
  id           bigint GENERATED ALWAYS AS IDENTITY,
  company_id   bigint NOT NULL,
  ts           timestamptz NOT NULL,
  actor_id     bigint, action text, entity_type text, entity_id bigint,
  old jsonb, new jsonb, request_id uuid, ip inet, ...
) PARTITION BY RANGE (ts);

CREATE TABLE audit_log_2026_07 PARTITION OF audit_log
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
-- index дар ҳар partition:
CREATE INDEX ON audit_log_2026_07 (company_id, entity_type, entity_id, ts DESC);
```

- **Чаро аз рӯи `ts` (не `company_id`):** query-и асосии audit «entity-и мушаххас дар давра» ё «ҳама дар давра» аст; retention/archival аз рӯи вақт (партисияи кӯҳна DROP/archive мешавад — арзон, бе `DELETE`-и калон). `company_id` дар index-и дохили partition боқӣ мемонад.
- **Автоматизатсия:** партисияи навбатӣ пешакӣ бо `pg_partman` ё Celery Beat job сохта мешавад.
- **Trade-off:** partition pruning танҳо вақте кор мекунад, ки query `ts`-range дорад; query бе `ts` ҳама partition-ро мехонад. Аксари audit query time-bounded, пас мувофиқ.

### 10.2 stock_movement — range аз рӯи вақт (+ subpartition имконпазир)

```sql
CREATE TABLE stock_movement (...) PARTITION BY RANGE (created_at);
CREATE INDEX ON stock_movement_2026_07
  (company_id, warehouse_id, product_id, created_at);
```

- **Чаро:** on-hand аз `stock_balance` (denormalized) гирифта мешавад (ниг. [./invariants.md](./invariants.md) INV-003), пас `stock_movement` асосан append + audit/reconstruction аст. Партисияи вақтӣ retention ва reconciliation-и давриро осон мекунад.
- **Alternative (рад):** partition аз рӯи `company_id` (list/hash per tenant) — рад дар MVP: tenant-ҳо зиёд ва хурд, партисия аз рӯи tenant → садҳо партисия, идоракунӣ душвор. Time-range соддатар. Reassess агар як tenant хеле калон шавад (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

> **Partitioning дар MVP:** ин **Assumption/тавсия** аст, на ҳатмии рӯзи аввал. Барои MVP-и хурд jadvали оддӣ + index кофист; partitioning вақте ҷорӣ мешавад, ки ҳаҷм остонаро гузарад (Assumption A-IDX-3). Ниг. [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

---

## 11. BRIN & дигар навъҳо (кай истифода)

- **BRIN** барои jadvали хеле калони append-only, ки физикӣ аз рӯи вақт тартиб дорад (`stock_movement`, `audit_log` дохили партисия) — `CREATE INDEX ... USING brin (created_at)`. Хеле хурд, вале танҳо барои range scan-и васеъ. Иловагӣ ба btree, на ивазкунанда.
- **B-tree** — default барои ҳама composite/unique.
- **GIN** — trigram/FTS/jsonb (`audit_log.old/new` агар query рӯи jsonb лозим шавад).
- **Hash** — истифода намешавад (btree баробар ё беҳтар).

---

## 12. Мониторинг & гигиенаи index

- `pg_stat_user_indexes` — index-и **истифоданашуда** (idx_scan=0) → номзади нест кардан.
- `pg_stat_statements` — query-и суст → index-и нав фақат баъд аз профил.
- Index bloat → `REINDEX CONCURRENTLY` дар маинтенанс.
- **Migration-и index дар prod:** ҳамеша `CREATE INDEX CONCURRENTLY` (бе lock-и jadval); Django migration бо `AddIndexConcurrently` + `atomic = False`.

## 13. Performance targets (Assumption)

| Query | Ҳадаф (p95) |
|---|---|
| Chessboard-и як Entrance (≤200 unit) | < 50ms (аз cache < 5ms) |
| CRM lead list (page 1, filter) | < 100ms |
| «Оё unit банд аст?» (booking check) | < 5ms (partial index) |
| Overdue payment scan (Beat) | < 500ms барои tenant-и миёна |
| Client search (trigram) | < 150ms |

Ниг. [../11-quality](../README.md) — ин ҳадафҳо Assumption, тасдиқ баъд аз load test.

## 14. Risks & trade-offs (ҷамъбаст)

| Хатар | Таъсир | Пешгирӣ |
|---|---|---|
| Индексҳои аз ҳад зиёд | write суст, storage зиёд | index танҳо баъд аз профил; мониторинги idx_scan |
| `company_id` low-selectivity дар пеши composite | index камсамар агар сутуни дуюм ҳам паст | сутуни дуюм ҳамеша селективӣ (id, status, date) |
| GIN write cost дар trigram | insert/update суст | GIN танҳо рӯи read-heavy (client/unit), не ledger |
| Partition pruning бе `ts`-filter кор намекунад | seq scan рӯи ҳама партисия | query-и audit ҳамеша time-bounded; default filter |
| Partition management overhead | партисия фаромӯш → insert fail | автоматизатсия (pg_partman/Beat) + мониторинг |
| Migration-и index блок мекунад | downtime | ҳамеша `CONCURRENTLY` |

## 15. Open questions

- O-IDX-1: остонаи дақиқи ҳаҷм барои ҷорӣ кардани partitioning (rows/GB) → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- O-IDX-2: strategy-и tenant-scope дар GIN trigram барои tenant-и хеле калон (partial GIN per каталог?).
- O-IDX-3: оё `stock_movement`/`audit_log` дар prod рӯзи 1 партисия шаванд ё баъд аз остона (Assumption A-IDX-3).
- O-IDX-4: retention policy-и audit_log (чанд моҳ online пеш аз archive) → [../08-security](../README.md) + compliance.

## 16. Acceptance criteria

- [ ] Ҳар jadvали tenant-scoped ҳадди аққал як composite index-и `company_id`-first дорад, ки query-и асосии он-ро мепӯшонад.
- [ ] Chessboard бе seq scan кор мекунад (EXPLAIN тасдиқ).
- [ ] Index-ҳои invariant-enforcing мавҷуданд ва бо [./invariants.md](./invariants.md) мувофиқанд (INV-002, INV-004, INV-010).
- [ ] Client/unit search бо trigram GIN кор мекунад.
- [ ] Партисияи audit_log/stock_movement (ё нақшаи ҷорикунӣ) ҳуҷҷатнок ва автоматизатсияи партисия мавҷуд.
- [ ] Ҳама migration-и index-и prod `CONCURRENTLY`.
- [ ] Мониторинги index-и истифоданашуда дар maintenance runbook.
