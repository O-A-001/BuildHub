# ADR-003 — Primary Datastore: PostgreSQL

| Майдон | Қимат |
| --- | --- |
| **ID** | ADR-003 |
| **Title** | Primary relational datastore — PostgreSQL |
| **Status** | **Accepted** |
| **Date** | 2026-07-25 |
| **Phase** | Phase 1 — BuildHub Core |
| **Deciders** | Principal Architect, Backend Lead, DBA/Infra |
| **Review date** | 2027-06-30 (ё ҳангоми расидан ба маҳдудияти масштаби як instance) |
| **Supersedes** | — |
| **Superseded by** | — |

> Регистр → [`../DECISIONS.md`](../DECISIONS.md). Persistence infra (Redis/Celery) дар ADR-и алоҳида/index. Меъмории додаҳо → [`../05-data/data-model-overview.md`](../05-data/data-model-overview.md) · Indexing → [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md).

---

## 1. Context (замина)

BuildHub ба як **RDBMS-и қавӣ бо транзаксияи ACID** ниёз дорад, зеро домени асосӣ молиявӣ ва ҳуқуқӣ аст:

- **Money = Decimal, ledger-like, immutable, сторно (reversal)** — ниг. [ADR-010/money](../DECISIONS.md) ва [`../05-data/invariants.md`](../05-data/invariants.md). Ҳисоби нодуруст = хатари ҷиддии тиҷоратӣ.
- **Booking/stock бо concurrency** — `SELECT ... FOR UPDATE` + optimistic locking (`row_version`) барои пешгирии double-booking/oversell — ниг. [`../06-api/concurrency.md`](../06-api/concurrency.md).
- **Multi-tenancy = shared DB + shared schema** ([ADR-002](ADR-002-multi-tenancy.md)) — як database бо `company_id`, эҳтимоли **Row-Level Security** ҳамчун қабати дуюм.
- **Модели релятсионии мураккаб** бо иерархия `Project→Building→Block→Entrance→Floor→Unit` ва алоқаҳои сершумор — ниг. [`../05-data/relationships.md`](../05-data/relationships.md).
- Ниёз ба **JSONB** (metadata-и нимсохтор, snapshot дар `audit_log`), **full-text search** (пойгоҳи каталог), **constraint-ҳои қавӣ** (CHECK, partial/unique index).
- **Append-only `audit_log`** бо old/new snapshot — ниг. [`../08-security/audit-policy.md`](../08-security/audit-policy.md).
- Django ORM ([ADR-001](ADR-001-modular-monolith.md)) — RDBMS-и хуб дастгиришаванда лозим.

Савол: **PostgreSQL** vs **MySQL/MariaDB** vs алтернативаҳо (CockroachDB, SQLite, NoSQL)?

---

## 2. Decision (қарор)

**PostgreSQL** (версияи барқарор, ⩾ 15; тавсия 16+) ҳамчун **datastore-и ягонаи асосӣ (system of record)** барои ҳама домени Phase 1 интихоб мешавад.

**Хусусиятҳое, ки махсусан истифода мешаванд:**

| Хусусият | Истифода дар BuildHub |
| --- | --- |
| **ACID + MVCC** | Транзаксияи `Booking→Contract→Payment` дар як `@transaction.atomic` |
| **`NUMERIC/DECIMAL`** | Пул (money) — ҳеҷ float; currency-aware (TJS/USD) |
| **`SELECT FOR UPDATE`** (row lock) | Booking/stock — пешгирии double-booking/oversell |
| **`JSONB`** | `audit_log` old/new snapshot, metadata-и нимсохтор |
| **Partial / composite / unique index** | `(company_id, …)` барои tenant-scope ва натуралӣ key |
| **CHECK constraints, FK, `EXCLUDE`** | Инвариантҳои сатҳи DB (масалан статус, диапазон) |
| **Full-text search (`tsvector`, GIN)** | Ҷустуҷӯи каталог/CRM (аввал) — ниг. [`../04-architecture/search.md`](../04-architecture/search.md) |
| **Row-Level Security (RLS)** | Қабати дуюми изолятсияи tenant (эҳтимолӣ) — ниг. [ADR-002](ADR-002-multi-tenancy.md) |
| **Read replicas, logical replication** | Масштаби хониш, аналитика |

Тафсилот → [`../05-data/data-model-overview.md`](../05-data/data-model-overview.md), [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md), [`../05-data/migration-strategy.md`](../05-data/migration-strategy.md).

---

## 3. Alternatives considered (алтернативаҳо бо rationale)

### 3.1 MySQL / MariaDB — рад шуд

- **Афзалиятҳо:** маъмул, дастгирии васеъ, репликатсияи баркамол.
- **Rationale барои рад:**
  - **JSONB** дар PostgreSQL қавитар ва индекспазиртар (GIN) аз JSON-и MySQL.
  - **Partial index, `EXCLUDE` constraint, expression index** — хусусиятҳое, ки барои инвариантҳои мо (масалан «як booking-и фаъол ба як Unit») фоиданоканд, дар PostgreSQL ғанитар.
  - **Row-Level Security** нативӣ дар PostgreSQL — барои модели multi-tenancy-и мо (belt-and-suspenders) арзишманд; MySQL RLS-и нативӣ надорад.
  - Semantics-и транзаксия ва тобеият ба стандарт (`NUMERIC`, CTE, `RETURNING`, window functions) дар PostgreSQL пуртар.
  - Экосистемаи Django + PostgreSQL хеле баркамол (`django.contrib.postgres`).
- **Trade-off, ки аз даст медиҳем:** дар баъзе read-heavy workload MySQL-и оддӣ метавонад каме тезтар/арзонтар бошад — вале барои мо дурустӣ + хусусият муҳимтар.

### 3.2 CockroachDB / distributed SQL — рад шуд (барои Phase 1)

- **Афзалиятҳо:** масштаби горизонталӣ, geo-distribution, Postgres wire-compatible.
- **Rationale барои рад:** мураккабӣ ва арзиши operational барои Phase 1 зиёд; баъзе хусусиятҳои Postgres пурра дастгирӣ намешаванд; масштаб дар Phase 1 талаб намешавад. Ниг. ба [ADR-001](ADR-001-modular-monolith.md) (соддагӣ аввал).
- **Кай бознигарӣ:** агар маҳдудияти масштаби як instance расад (ниг. §6).

### 3.3 SQLite — рад шуд

- Танҳо барои dev/test-и маҳаллӣ мувофиқ; concurrency-и записи ва хусусияти multi-tenant/production-ро дастгирӣ намекунад. **Истифода:** эҳтимол дар unit-test-и маҳаллӣ, вале **не** ҳамчун production store.

### 3.4 NoSQL (MongoDB/DynamoDB) ҳамчун store-и асосӣ — рад шуд

- **Rationale барои рад:** домени мо релятсионӣ ва транзаксионӣ (money ledger, FK, инвариант) аст; eventual consistency ва набудани join/ACID-и мустаҳкам ба ниёзи молиявӣ мухолиф. NoSQL метавонад дар оянда барои use-case-и мушаххас (масалан event/analytics store) илова шавад, на ҳамчун system of record.

### 3.5 PostgreSQL (ИНТИХОБШУДА)

- **Rationale барои қабул:** ягона интихобе, ки ҳамаи ниёзҳоро мепӯшонад — ACID + `NUMERIC` барои money, `FOR UPDATE` барои concurrency, `JSONB` барои audit/metadata, RLS барои tenant isolation, FTS барои search, экосистемаи баркамоли Django. Як store → соддагии operational ([ADR-001](ADR-001-modular-monolith.md)).

---

## 4. Consequences (оқибатҳо)

**Мусбат:**
- Як RDBMS дурустии молиявӣ + concurrency + audit + search-и ибтидоиро мепӯшонад — камтар технологияи мутаҳаррик.
- `JSONB` мослиқро бе денормализатсияи барвақт медиҳад.
- Роҳи возеҳи масштаб: read-replica → партиционинг → (агар лозим) distributed SQL.
- RLS имкони қабати дуюми изолятсияи tenant.

**Манфӣ / нарх:**
- **Write масштаби вертикалӣ** дар як primary — то нуқтае; масштаби горизонталии записи нативӣ нест (mitigation: replica барои хониш, партиционинг, эҳтимоли шардинг оянда).
- Ниёз ба **DBA/tuning** (vacuum, bloat, connection pooling — PgBouncer) ҳангоми афзоиш.
- Full-text search-и Postgres то ҳадде кофист; барои search-и пешрафта эҳтимол OpenSearch дар оянда — ниг. [`../04-architecture/search.md`](../04-architecture/search.md).

**Ҳатмиятҳо:**
- Ҳама money = `NUMERIC`, ҳеҷ `FLOAT` — invariant → [`../05-data/invariants.md`](../05-data/invariants.md).
- Concurrency-и booking/stock = `SELECT FOR UPDATE` + `row_version` → [`../06-api/concurrency.md`](../06-api/concurrency.md).
- Index-и tenant-scoped ва миграцияи ягона → [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md) · [`../05-data/migration-strategy.md`](../05-data/migration-strategy.md).

---

## 5. Risks & Mitigations (хатарҳо ва пешгирӣ)

| # | Risk | Эҳтимол/Таъсир | Mitigation |
| --- | --- | --- | --- |
| R1 | **Write bottleneck** дар як primary ҳангоми афзоиши tenant | Паст (Phase 1) / Баланд | Read replica барои хониш; connection pooling (PgBouncer); партиционинг аз рӯи `company_id`/сана; эҳтимоли distributed SQL — §6 |
| R2 | **Connection exhaustion** (Django + Celery worker-ҳо) | Миёна / Миёна | PgBouncer (transaction pooling); лимити connection per service |
| R3 | **Table/index bloat, vacuum** дар table-и append-heavy (`audit_log`, payments) | Миёна / Миёна | Autovacuum tuning; партиция аз рӯи сана; мониторинг → [`../10-infrastructure/`](../10-infrastructure/) |
| R4 | **Single point of failure** (як primary) | Паст / Баланд | HA бо streaming replication + автоматикии failover; backup/PITR; ниг. [`../10-infrastructure/`](../10-infrastructure/) |
| R5 | **FTS-и Postgres барои search-и калон нокифоя** | Миёна / Паст | Аввал Postgres FTS; агар лозим → OpenSearch (додаҳо аз Postgres синхрон) → [`../04-architecture/search.md`](../04-architecture/search.md) |
| R6 | Long transaction қулф эҷод мекунад (booking) | Миёна / Миёна | Транзаксияро кӯтоҳ; кори вазнин баъд аз commit ба Celery |

---

## 6. Review date & triggers

**Санаи бознигарӣ: 2027-06-30.** Зудтар бознигарӣ кунед, агар:

- **Write throughput** ба сақфи як primary наздик шавад → партиционинг ё distributed SQL (CockroachDB/Citus).
- Талаби **geo-distribution / data-residency** пайдо шавад (мутаносиб ба [ADR-002](ADR-002-multi-tenancy.md) hybrid).
- Search-и пешрафта Postgres FTS-ро аз ҳад гузарад → OpenSearch ADR-и алоҳида.

Натиҷаи эҳтимолӣ: ADR-и нав барои қабати масштаб/search; PostgreSQL ҳамчун system of record нигоҳ дошта мешавад.

---

## 7. Related

- Регистр → [`../DECISIONS.md`](../DECISIONS.md)
- Architecture style → [ADR-001](ADR-001-modular-monolith.md)
- Multi-tenancy → [ADR-002](ADR-002-multi-tenancy.md)
- Data model → [`../05-data/data-model-overview.md`](../05-data/data-model-overview.md) · Relationships → [`../05-data/relationships.md`](../05-data/relationships.md)
- Indexing → [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md) · Migration → [`../05-data/migration-strategy.md`](../05-data/migration-strategy.md)
- Invariants → [`../05-data/invariants.md`](../05-data/invariants.md) · Concurrency → [`../06-api/concurrency.md`](../06-api/concurrency.md)
- Audit → [`../08-security/audit-policy.md`](../08-security/audit-policy.md) · Search → [`../04-architecture/search.md`](../04-architecture/search.md)
- Infra → [`../10-infrastructure/`](../10-infrastructure/)
- Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
