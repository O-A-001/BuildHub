# Search Architecture — Ҷустуҷӯи глобалӣ (Global & Domain Search)

> Ин ҳуҷҷат **меъмории ҷустуҷӯ (search)**-и BuildHub-ро барои **Phase 1 / MVP**
> тасвир мекунад: чӣ гуна корбар воҳидҳо (**Units**), лидҳо (**Leads**), клиентҳо
> (**Clients**), ҳуҷҷатҳо (**Documents**) ва дигар объектҳоро ёфта метавонад.
>
> **Қарори асосӣ (MVP):** ҷустуҷӯ дар **PostgreSQL** сохта мешавад —
> **Full-Text Search (FTS, `tsvector`/`tsquery`)** + **trigram (`pg_trgm`)** барои
> fuzzy/prefix; **Elasticsearch/OpenSearch НЕ** дар MVP (ниг. §18 Risks ва
> [ADR-0021](../14-decisions/) — Open Question агар ADR ҳанӯз навишта нашуда бошад).
>
> Истилоҳот — сарчашмаи ягона: [`../GLOSSARY.md`](../GLOSSARY.md).
> Multi-tenancy (shared DB + shared schema, `company_id`): ниг.
> [`./multitenancy.md`](./multi-tenancy.md) *(Open Question агар ҳанӯз набошад)*.

---

## 1. Purpose (Ҳадаф)

Ба корбар имкон додани **тез ёфтани объект** дар доираи як **Company (Tenant)**:

- **Global search bar** (як майдони ҷустуҷӯ дар header-и `web-dashboard`) —
  «ёбед ҳама чизро»: Unit бо рақам, Client бо ном/телефон, Lead, Document.
- **Domain-scoped search** — ҷустуҷӯ дар дохили як рӯйхат (масалан, филтр+ҷустуҷӯ
  дар Chessboard, дар рӯйхати Leads, дар архиви Documents).
- **Autocomplete / typeahead** — пешниҳоди зуд ҳангоми чоп кардан.
- Пуштибонии **fuzzy** (хатоҳои имло), **prefix** (нопурра), **транслитератсия**
  (лотинӣ/кириллӣ — Open Question, ниг. §19).

Ҳадафи ғайрифунксионалӣ: латентӣ ба корбар **p95 < 300ms** барои typeahead дар
ҳаҷми MVP (ниг. §16 Performance).

---

## 2. Scope (Доира)

### Дар доира (In scope, MVP)
- **Global search** аз рӯи 4 навъи объект: **Units, Leads, Clients, Documents**.
- **Domain search/filter** дар рӯйхатҳо (Units/Chessboard, Leads, Clients, Payments,
  Contracts) — асосан бо `ILIKE`/trigram + фильтрҳои сохторӣ (structured filters).
- Tenant isolation-и ҳатмӣ (ҳар query бо `company_id`).
- Permission-aware натиҷаҳо (танҳо он чизе, ки корбар ҳақ дорад бинад).
- Ranking (relevance) + highlight (snippet).
- Индексатсияи incremental тавассути DB trigger / Django signal.

### Берун аз доира (Out of scope, MVP)
- **Elasticsearch/OpenSearch кластер** — future (ниг. §17 Future extraction).
- **Semantic / vector search (embeddings, AI)** — Phase 3 (Intelligence),
  ниг. [`../13-future/`](../13-future/).
- Ҷустуҷӯ дар **дохили мазмуни файл (OCR/PDF full-text)** — future; MVP танҳо
  metadata-и Document (номи файл, tag, тавсиф).
- **Cross-tenant / global admin search** дар `super-admin` — ҷудо, бо
  qоидаҳои алоҳида (ниг. §8 Security).
- Search analytics / query suggestion аз рӯи таърих — future.

---

## 3. Actors (Иштироккунандагон)

| Actor | Ҷустуҷӯ чӣ мекунад | Scope |
|---|---|---|
| **Sales manager** | Units, Leads, Clients | company / own (аз рӯи RBAC scope) |
| **Sales head / Director** | ҳама 4 навъ | company / branch |
| **Accountant** | Clients, Contracts, Payments, Documents | company |
| **Admin (company)** | ҳама | company |
| **Customer (portal)** | танҳо каталоги **public Units** + ҳуҷҷатҳои худ | own |
| **Super-admin** | cross-tenant (ҷудо, audit-шуда) | platform |

Rolҳо ва scope — сарчашма: [`../02-product/user-roles.md`](../02-product/user-roles.md),
[`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

---

## 4. Definitions (Мафҳумҳо)

- **FTS (Full-Text Search)** — механизми дохилии Postgres бо `tsvector` (ҳуҷҷати
  индексшуда) ва `tsquery` (пурсиш); ranking бо `ts_rank`.
- **`pg_trgm` (trigram)** — extension барои шабоҳати сатрӣ (similarity) ва
  `ILIKE`-и индексшуда (GIN/GiST); барои **fuzzy** ва **prefix**.
- **Searchable document** — сатри денормализатсияшуда (ё ситуни `tsvector`), ки
  матни ҷустуҷӯшавандаи як entity-ро нигоҳ медорад.
- **Lexeme / dictionary / config** — танзими забонии FTS (`simple`, `russian`);
  барои тоҷикӣ Open Question (ниг. §19).
- **Global search index** — ҷадвали ягонаи `search_index` (polymorphic) барои
  global bar.

---

## 5. Business rules (Қоидаҳои корӣ)

1. **BR-SRCH-01 (Tenant isolation).** Ҳар query-и ҷустуҷӯ **ҳатман** бо
   `company_id = current_tenant` филтр мешавад. Query бидуни `company_id` = **CRITICAL
   bug**, манъи қатъӣ (ниг. [`./multitenancy.md`](./multi-tenancy.md),
   [`../08-security/threat-model.md`](../08-security/threat-model.md)).
2. **BR-SRCH-02 (Permission-aware).** Натиҷа танҳо объектҳоеро дар бар мегирад,
   ки корбар аз рӯи RBAC + scope (company/branch/project/own) ҳақи дидан дорад.
   Filtering **баъд** аз tenant scope, вале **пеш** аз возврати натиҷа.
3. **BR-SRCH-03 (Soft-deleted).** Объектҳои `is_deleted=true` / archived бо
   default дар натиҷа НЕ (танҳо бо флаги ошкор).
4. **BR-SRCH-04 (Ranking).** Тартиб: (a) exact match > prefix > fuzzy; (b) навъи
   объект (boost — масалан Unit code exact = боло); (c) `updated_at` desc ҳамчун
   tie-breaker.
5. **BR-SRCH-05 (Min length).** Global typeahead танҳо аз **≥ 2 аломат** оғоз
   мешавад (сарбории DB-ро кам мекунад).
6. **BR-SRCH-06 (Sensitive fields).** Телефон/email-и Client/Lead ҷустуҷӯшаванда,
   вале дар натиҷа masked, агар корбар ҳақи PII-ро надошта бошад (ниг. §8).

---

## 6. Data model (Модели маълумот)

### 6.1 Global search index (polymorphic, як ҷадвал)

Барои **global search bar** — ҷадвали ягона, ки аз ҳама доменҳо ғизо мегирад:

```sql
-- pseudocode / schema sketch — НЕ production migration
CREATE TABLE search_index (
    id           BIGSERIAL PRIMARY KEY,
    company_id   BIGINT      NOT NULL REFERENCES company(id),
    entity_type  VARCHAR(32) NOT NULL,   -- 'unit' | 'lead' | 'client' | 'document'
    entity_id    BIGINT      NOT NULL,
    title        TEXT        NOT NULL,    -- намоиш: "Unit A-12", "Client Ализода"
    subtitle     TEXT,                    -- "Project X · Building B · 3-хона"
    body         TEXT,                    -- матни омехта барои FTS
    search_vector TSVECTOR,              -- ба title+subtitle+body ҳисоб мешавад
    extra        JSONB,                   -- деривативӣ (phone_normalized, tags...)
    branch_id    BIGINT,                  -- барои scope filtering
    project_id   BIGINT,                  -- барои scope filtering
    is_active    BOOLEAN     NOT NULL DEFAULT true,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, entity_type, entity_id)
);

-- FTS index (tenant-scoped истифода мешавад дар query, index глобалӣ)
CREATE INDEX idx_search_vector ON search_index USING GIN (search_vector);
-- Trigram барои fuzzy/prefix дар title (autocomplete)
CREATE INDEX idx_search_title_trgm ON search_index USING GIN (title gin_trgm_ops);
-- Composite барои tenant + type
CREATE INDEX idx_search_company_type ON search_index (company_id, entity_type);
```

> **Trade-off:** ҷадвали ягона (denormalized) vs. FTS дар ҳар ҷадвали domain.
> Ягона = global bar осон, як query; вале дубораи маълумот + мушкили sync.
> Ба ин хотир: `search_index` **танҳо** барои global bar; **domain list search**
> бевосита дар ҷадвали domain кор мекунад (ниг. 6.2).

### 6.2 Domain-level search (ситуни `tsvector` дар ҷадвали худи domain)

Барои list/filter дар дохили domain (Chessboard, Leads list) — ситуни generated
дар худи ҷадвал, бе денормализатсия:

```sql
-- намуна: Unit (ниг. ../03-domains/properties.md)
ALTER TABLE unit ADD COLUMN search_vector TSVECTOR
  GENERATED ALWAYS AS (
      to_tsvector('simple',
          coalesce(code,'') || ' ' ||
          coalesce(cast(floor_number as text),'') || ' ' ||
          coalesce(unit_type,''))
  ) STORED;
CREATE INDEX idx_unit_search ON unit USING GIN (search_vector);
CREATE INDEX idx_unit_code_trgm ON unit USING GIN (code gin_trgm_ops);
```

### 6.3 Чӣ ба индекс медарояд (per entity)

| entity_type | Манбаъ (домен) | Майдонҳои ҷустуҷӯшаванда | title | subtitle |
|---|---|---|---|---|
| `unit` | [properties](../03-domains/properties.md) | `code`, `floor_number`, `unit_type`, `status`, block/entrance | "Unit {code}" | Project·Building·Block·майдон |
| `lead` | [crm](../03-domains/crm.md) | `full_name`, `phone_normalized`, `email`, `source` | ном | stage·assignee |
| `client` | [clients](../03-domains/clients.md) | `full_name`, `phone_normalized`, `email`, `passport_no*` | ном | навъ·статус |
| `document` | [documents](../03-domains/documents.md) | `file_name`, `title`, `tags`, `doc_type` | номи ҳуҷҷат | навъ·сана |

`*` майдонҳои PII (passport, phone) — ниг. BR-SRCH-06 ва §8 Security.

---

## 7. Workflow (Ҷараён)

### 7.1 Query flow (global search)

```
Корбар "A-1" чоп мекунад
   │
   ▼
GET /api/v1/search?q=A-1&types=unit,client&limit=10
   │  (tenant middleware → company_id аз JWT/context)
   ▼
SearchService.search(company_id, q, types, user_scope)
   │  1. normalize(q)  → lower, trim, транслит (Open Q)
   │  2. build tsquery + trigram similarity
   │  3. WHERE company_id = :cid  AND is_active
   │  4. scope filter (branch/project/own аз user_scope)
   │  5. ORDER BY ts_rank + similarity + boost
   ▼
Permission post-filter (masking PII)
   ▼
Unified response envelope (results[] бо type, id, title, snippet, url)
```

### 7.2 Indexing flow (incremental)

Ду вариант (Decision — ниг. §18):

- **Вариант A (интихобшуда, MVP): Django signals + Celery task.**
  `post_save`/`post_delete` дар entity → `enqueue reindex(entity_type, id)` →
  Celery worker `search_index`-ро upsert мекунад. Асинхронӣ, латентии индексатсия
  ~секундаҳо (eventual consistency барои global bar — қобили қабул).
- **Вариант B: DB trigger** барои ситуни `tsvector` (6.2, `GENERATED STORED` —
  синхронӣ, ройгон барои domain list). Барои domain-level онро истифода мебарем.

> **Қоида:** domain list search = synchronous generated column (ҳамеша тоза);
> global `search_index` = async reindex (eventual, ~сония).

---

## 8. Permissions (Иҷозатҳо)

- Permission: `search.query` (умумӣ) — ҳар корбари authenticated дорад, вале
  **натиҷа** аз рӯи scope маҳдуд мешавад, НЕ худи ҳуқуқи ҷустуҷӯ.
- Per-type: натиҷаи `unit` тобеи `unit.read`, `lead` → `lead.read`, ва ғ.
- **Scope filter** (company/branch/project/own) ба query ҳамроҳ мешавад — сарчашма
  [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
- **PII masking:** агар корбар `client.read_pii` надошта бошад, phone/email/passport
  дар snippet masked (`+992 *** ** 45`) — вале сатр ҳанӯз findable (BR-SRCH-06).
- **Super-admin cross-tenant search** — permission ҷудо `platform.search`, ҳатман
  audit-log (ниг. §15).

---

## 9. API

Сарчашмаи ягонаи endpoint-ҳо: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).
Ин ҷо танҳо контур:

| Method | Path | Мақсад |
|---|---|---|
| GET | `/api/v1/search` | Global search (multi-type) |
| GET | `/api/v1/search/suggest` | Typeahead / autocomplete (сабуктар, title-only) |
| GET | `/api/v1/units?q=...` | Domain search дар доираи list (бо pagination/filter) |
| GET | `/api/v1/leads?q=...` | ҳамин барои Leads |

**Параметрҳо (global):** `q` (required, ≥2), `types` (csv, default ҳама),
`limit` (default 10, max 50), `cursor` (pagination). Envelope ва хатоҳо —
[`../06-api/errors.md`](../06-api/errors.md).

**Намунаи ҷавоб:**
```json
{
  "results": [
    { "type": "unit", "id": 412, "title": "Unit A-12",
      "subtitle": "ЖК Нур · Бинои B · 3-хона",
      "snippet": "код <b>A-12</b>", "url": "/units/412", "score": 0.91 },
    { "type": "client", "id": 88, "title": "Ализода Карим",
      "subtitle": "Client · фаъол", "snippet": "+992 *** ** 12",
      "url": "/clients/88", "score": 0.64 }
  ],
  "meta": { "took_ms": 41, "truncated": false }
}
```

---

## 10. Events (Ҳодисаҳо)

Сарчашма: [`./event-architecture.md`](./event-architecture.md).
Search **истеъмолкунанда (consumer)** аст, на producer:

- `unit.updated`, `unit.status_changed`, `unit.created`, `unit.deleted`
- `lead.created/updated/deleted`, `client.created/updated`
- `document.created/updated/deleted`

Ҳар кадоме → `reindex(entity_type, entity_id)` (async, Celery). Search худаш
domain event намебарорад (ба ғайр аз metrics/telemetry, ки operational аст).

---

## 11. Validation (Тафтиш)

- `q`: trim, min 2 аломат баъд аз normalize; агар < 2 → `422` ё натиҷаи холӣ
  (Decision: холӣ бо `meta.reason="query_too_short"` — беҳтар барои UX).
- `types`: танҳо аз enum `unit|lead|client|document`; номаълум → `400`.
- `limit`: 1..50, clamp.
- Query injection: параметрҳо тавассути parameterized query/ORM; `tsquery`-ро
  бо `websearch_to_tsquery` ё `plainto_tsquery` месозем (НЕ конкатенатсияи хом) —
  ниг. §8 Security.

---

## 12. Edge cases (Ҳолатҳои канорӣ)

- **Query холӣ / танҳо фосила** → натиҷаи холӣ, бе хатои сервер.
- **Аломатҳои махсус** (`&`, `|`, `:*`) → escape пеш аз `tsquery` (`websearch_to_tsquery`).
- **Кириллӣ vs лотинӣ** (Ализода / Alizoda) → транслитератсия (Open Question §19).
- **Рақами телефон бо формати гуногун** (`+992 90...`, `90...`, `00992...`) →
  ҷустуҷӯ дар `phone_normalized` (E.164) — normalize ҳам query, ҳам сатрро.
- **Unit code бо dash/фосила** (`A-12`, `A 12`, `a12`) → trigram + normalize.
- **Натиҷаи хеле зиёд** (>50) → truncate + `meta.truncated=true`, пешниҳоди
  «рафтан ба list бо filter».
- **Индекс ақибмонда** (async lag) → объекти нав ~сония дертар пайдо мешавад;
  барои critical (масалан баъд аз сохтани Unit) — fallback ба domain list query.

---

## 13. Failure scenarios (Ҳолатҳои нокомӣ)

| Ҳолат | Рафтор |
|---|---|
| DB overload аз typeahead | rate-limit (per user), debounce дар FE (≥250ms), min-length |
| `search_index` desync (Celery aftoд) | reconcile job (nightly full reindex, ниг. §16) |
| Extension `pg_trgm` намерасад | migration guard; бе trgm — fallback ба FTS-only |
| Query timeout | `statement_timeout` (масалан 500ms) → `503` ё натиҷаи қисман |
| Tenant context намерасад | query **иҷро НЕ мешавад** → `500`/reject (fail-closed, §8) |

---

## 14. Security (Амният)

Сарчашма: [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Cross-tenant leakage** — таҳдиди №1. Ҳама search query аз `TenantScopedManager`
  мегузарад; тестҳои explicit (ниг. §17 Testing) барои санҷиши `company_id`.
- **SQL/tsquery injection** — танҳо `websearch_to_tsquery`/parameterized; ҳеҷ
  конкатенатсияи q ба SQL.
- **PII exposure** — masking (BR-SRCH-06); ҷустуҷӯ бо passport/phone танҳо барои
  дорандаи `*.read_pii`.
- **Enumeration / scraping** — rate-limit + audit барои ҳаҷми ғайримуқаррарӣ.
- **Fail-closed** — набудани tenant/scope → reject, НЕ «ҳама».

---

## 15. Audit (Аудит)

- Search query-и оддӣ **audit намешавад** (ҳаҷм зиёд, арзиши паст) — Decision.
- **Audit мешавад:** `platform.search` (super-admin cross-tenant), export-и
  натиҷаҳо, ва ҷустуҷӯ бо PII (агар policy талаб кунад).
- Формати audit_log — сарчашма: [`../README.md`](../README.md) §Audit ва
  [`../08-security/`](../08-security/).

---

## 16. Performance (Иҷроиш)

- **GIN index** барои `tsvector` ва `gin_trgm_ops` — ҳатмӣ.
- Typeahead: title-only + `LIMIT`, hedef **p95 < 300ms** дар ҳаҷми MVP
  (даҳҳо ҳазор Unit/Client per tenant).
- FE: debounce 250–300ms, cancel-and-refetch, cache-и охирин query.
- `statement_timeout` барои search query алоҳида (500ms).
- **Nightly full reindex** (Celery Beat) барои self-heal-и `search_index`.
- Trade-off: GIN index навиштро (write) сустектар мекунад; барои Unit/Client
  ки навишт кам аст — қобили қабул.

---

## 17. Testing (Санҷиш)

- **Tenant isolation test (CRITICAL):** ду company, санҷиш ки company A натиҷаи
  company B-ро **ҳеҷ гоҳ** намебинад.
- Permission/scope test (own/branch/project).
- PII masking test.
- Fuzzy/prefix test (имлои хато, нопурра).
- Транслит test (агар татбиқ шавад).
- Injection test (аломатҳои `tsquery`).
- Performance/load test барои typeahead.

---

## 18. Risks & Decisions (Хатарҳо ва қарорҳо)

### Decision D1 — Postgres FTS+trgm барои MVP (НЕ Elasticsearch)

- **Rationale:** ҷустуҷӯ дар ҳаҷми MVP (як монолит, як Postgres, даҳҳо ҳазор сатр
  per tenant) бо FTS+`pg_trgm` пурра ҳал мешавад. Як манбаи ҳақиқат (DB), tenant
  isolation ҳамон механизми `company_id`, **бе sync pipeline**, бе кластери нав,
  бе хароҷоти DevOps.
- **Trade-off:** FTS-и Postgres нисбат ба Elasticsearch дар relevance tuning,
  забонҳои мураккаб (тоҷикӣ), synonyms, aggregations/facets заифтар аст; write
  дар ҷадвалҳои калон бо GIN сустектар.
- **Risk:** дар миқёси калон (садҳо ҳазор–миллион сатр, facet-и мураккаб,
  забонҳои сершумор) FTS ба маҳдудият мерасад; ба Elasticsearch кӯчидан пайдоиши
  sync pipeline талаб мекунад.
- **Mitigation:** SearchService-ро ҳамчун **абстраксия** (interface) месозем, то
  backend (Postgres → OpenSearch) бе тағйири domain code иваз шавад (ниг. §17 Future).
- **Alternative (рад шуд барои MVP):** *Elasticsearch/OpenSearch* — тавоно, вале
  инфрасохтори иловагӣ, sync (CDC/Debezium ё app-level), reindex, ва мушкили нигоҳ
  доштани tenant isolation + permission filtering дар engine-и ҷудо. Барои Phase 2+
  (Operations/Intelligence) дубора баррасӣ мешавад — **Open Question**, ниг. §19.
- **Alternative (рад шуд):** *танҳо `ILIKE '%q%'`* — бе индекс, sequential scan,
  дар ҳаҷми зиёд суст; бе ranking/fuzzy. Танҳо барои list-и хеле хурд қобили қабул.

### Decision D2 — Индексатсия: async Celery барои global, generated column барои domain
(ниг. §7.2) — тавозуни тозагӣ vs. арзиш.

### Ризикҳои иловагӣ
- Дастгирии забони **тоҷикӣ** дар FTS (dictionary/stemming) вуҷуд надорад —
  `simple` config + trigram (Open Question §19).
- Async lag → фаҳмиши нодурусти корбар «нав сохтам, нест» — mitigation §12.

---

## 18a. Future extraction — гузариш ба Elasticsearch/OpenSearch

Вақте ки триггерҳо фаъол мешаванд (Open Question §19 — метрикаи дақиқ):

- ҳаҷм > меъёр (масалан >1M searchable сатр per tenant ё >N tenant калон),
- ниёз ба **facets/aggregations** мураккаб, autocomplete-и глобалии босуръат,
- **semantic/vector search** (AI, Phase 3),
- ниёз ба забонҳои иловагӣ бо stemming/synonyms.

**Роҳи гузариш (migration path):**
1. `SearchBackend` interface аллакай мавҷуд (D1 mitigation) — Postgres impl-ро
   бо OpenSearch impl иваз/парал мекунем.
2. Index sync: domain events (§10) → indexing worker (ҳамон Celery event stream)
   → OpenSearch. `search_index` ҳамчун fallback/staging боқӣ монда метавонад.
3. Tenant isolation дар OpenSearch: index-per-tenant ё routing+filter бо
   `company_id` (Decision дар вақти extraction; хатари №1 боқӣ).
4. Permission/PII filtering дар **application layer** боқӣ мемонад (НЕ дар engine).

Ин ҷудошавӣ ба меъмории умумии **modular monolith → selective extraction**
мувофиқ аст (ниг. [`./architecture-overview.md`](./system-context.md)
*(Open Question агар набошад)*).

---

## 19. Open questions (Саволҳои кушода)

Сарчашма: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

- **OQ-SRCH-1:** Дастгирии забони тоҷикӣ дар FTS — `simple` config кофист ё
  dictionary/транслит лозим? (кириллӣ↔лотинӣ mapping).
- **OQ-SRCH-2:** Метрикаи дақиқи гузариш ба Elasticsearch (ҳаҷм/латентӣ).
- **OQ-SRCH-3:** Оё `search_index`-и polymorphic беҳтар аст ё FTS дар ҳар domain
  + federated query дар SearchService?
- **OQ-SRCH-4:** OCR/full-text-и мазмуни Document — кай ба scope дарояд?
- **OQ-SRCH-5:** ADR-и расмӣ барои ин қарор — рақами ADR дар
  [`../14-decisions/`](../14-decisions/).

---

## 20. Acceptance criteria (Меъёри қабул)

- [ ] Global `/api/v1/search` аз рӯи Units, Leads, Clients, Documents кор мекунад.
- [ ] Ҳар query бо `company_id` филтр — тести cross-tenant сабз.
- [ ] Натиҷа permission/scope-aware; PII masked барои беиҷозат.
- [ ] Typeahead p95 < 300ms дар dataset-и MVP.
- [ ] Fuzzy (имлои хато) ва prefix (нопурра) кор мекунад.
- [ ] GIN index-ҳо (tsvector, trgm) мавҷуд; injection-safe (`websearch_to_tsquery`).
- [ ] `SearchBackend` interface — иваз кардани backend бе тағйири domain code.
- [ ] Nightly reindex self-heal-и `search_index`.

---

### Алоқаманд (Related)
- [`./multitenancy.md`](./multi-tenancy.md) — tenant isolation
- [`./event-architecture.md`](./event-architecture.md) — reindex events
- [`../03-domains/properties.md`](../03-domains/properties.md) · [`crm`](../03-domains/crm.md) · [`clients`](../03-domains/clients.md) · [`documents`](../03-domains/documents.md)
- [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · [`../06-api/errors.md`](../06-api/errors.md)
- [`../08-security/threat-model.md`](../08-security/threat-model.md)
