# Data Model Overview — Модели умумии додаҳо

> **Домен:** 05-data (Data layer) · **Марҳила:** Core / MVP
> **Ин файл = source-of-truth барои конвенсияҳои умумии моделсозӣ** (PK, tenant column, soft delete, timestamps, currency, naming). Феҳристи мушаххаси entity → [`entity-catalog.md`](./entity-catalog.md). Диаграмма → [`er-diagram.mmd`](./er-diagram.mmd).
> Матни асосӣ тоҷикӣ (кириллӣ); истилоҳ англисӣ; русӣ дар қавс ҷои фоиданок.

Ин ҳуҷҷат қоидаҳои **умумӣ**-ро (ки ба **ҳамаи** jadval-ҳо дахл доранд) муайян мекунад. Он **НЕ** ҷадвали алоҳидаро тасвир мекунад — барои он [`entity-catalog.md`](./entity-catalog.md).

---

## 1. Purpose (Мақсад)

- Муайян кардани **конвенсияҳои ягона** барои ҳамаи Django model-ҳо: PK, `company_id`, soft delete, timestamps, pul (money), naming.
- Кафолати он ки ҳар domain (Django app) **як хел** модел месозад → migration-ҳо пешбинишаванда, index-ҳо мувофиқ, cross-domain FK бехатар.
- Заминаи техникӣ барои invariant-ҳо ([`invariants.md`](./invariants.md)) ва state machine-ҳо ([`status-transitions.md`](./status-transitions.md)).

## 2. Scope (Доира)

**Дохил:** PK strategy, tenant column қоида, soft delete, timestamp, `row_version` (optimistic lock), money/Decimal, enum-ҳо, naming, aggregate boundary, index/constraint қоидаҳои умумӣ.
**Берун (ҷои дигар):**
- Изолятсияи tenant (middleware, manager) → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md), [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md), [ADR-002](../14-decisions/ADR-002-multi-tenancy.md).
- Феҳристи entity-ҳо → [`entity-catalog.md`](./entity-catalog.md).
- Гузаришҳои ҳолат → [`status-transitions.md`](./status-transitions.md).
- Invariant-ҳо (money, immutability, сторно) → [`invariants.md`](./invariants.md).

## 3. Aggregates (Агрегатҳо — DDD)

BuildHub = **modular monolith**; ҳар domain (Django app) як ё якчанд **aggregate** дорад. **Aggregate root** = entity-и асосӣ, ки транзаксия ва invariant-ро идора мекунад. **Қоида:** ба дарунии aggregate-и домейни дигар танҳо тавассути **service layer + domain event** дастрасӣ; **direct ORM reach-in манъ** (→ [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md)).

| Aggregate root | Домейн (app) | Child entity-ҳои дохилӣ (ҳамон транзаксия) | Ба берун — фақат FK-и id |
|---|---|---|---|
| **Company** | companies | CompanySettings, Branch | — (решаи tenant) |
| **User** | accounts | — | Membership ба User бо `user_id` |
| **Membership** | accounts | RoleAssignment | User, Company, Branch |
| **Project** | properties | Building, Block, Entrance, Floor | Company, Branch |
| **Unit** | properties | UnitPrice (current), UnitAttribute | Floor, Company |
| **Lead** | crm | Activity (lead-scoped) | Company, assigned User |
| **Client** | clients | ClientContact | Company, Lead (source) |
| **Booking** | bookings | — | Unit, Client, Company |
| **Contract** | contracts | ContractParty, Amendment | Unit, Client, Booking, Company |
| **PaymentPlan** | payments | PaymentScheduleItem | Contract, Company |
| **Payment** | payments | — (immutable ledger entry) | ScheduleItem, Client, Company |
| **Receipt** | payments | — | Payment, Company |
| **AuditLogEntry** | (common/audit) | — (append-only) | — (platform-wide, ниг. §5.2) |

**Қоидаи муомилот (transaction boundary):** як `save()`/`atomic()` блок **фақат як aggregate**-ро тағйир медиҳад. Тағйири ду aggregate → **ду транзаксия** пайваст бо **domain event** (eventual consistency) ё як service-и координаткунанда, НЕ ORM reach-in. Мисол: `Contract signed` → event → `Unit.status: contracted` (домейни properties, ба таври aloҳida).

**Rationale:** aggregate boundary ба future service extraction ([`../04-architecture/future-service-extraction.md`](../04-architecture/future-service-extraction.md)) мувофиқ; invariant дар як ҷо ҷамъ.
**Trade-off:** eventual consistency байни aggregate → эҳтимоли лаҳзаи кӯтоҳи номувофиқ (mitigation: event дар ҳамон DB транзаксия — transactional outbox, ниг. [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)).
**Risk:** developer «осонтар» ORM reach-in мекунад → coupling. **Mitigation:** import-linter/lint rule + code review.
**Alternative:** anemic model бе aggregate boundary (рад — invariant пароканда, race-ро душвор мекунад).

---

## 4. Primary Key strategy (Стратегияи PK) — **ҚАРОР: UUID**

**Қарор:** ҳар jadval PK = **`id UUID`** (одатан **UUIDv7** — time-ordered), НЕ auto-increment `bigint`. Тавлид дар сатҳи application (Python `uuid`) пеш аз insert.

```python
class BaseModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid7, editable=False)
    class Meta:
        abstract = True
```

| Меъёр | **UUIDv7 (интихоб)** | bigint auto-increment (alternative) |
|---|---|---|
| Guessability / enumeration (IDOR) | Ғайри-пешбинишаванда — ID дар URL افшо намекунад | Пайдарпай → enumeration/scraping осон |
| Merge/import аз якчанд манбаъ (Excel) | Ягона глобалӣ, бе конфликт | Конфликти range ҳангоми merge |
| Тавлид дар client/offline пеш аз save | Мумкин (idempotency осонтар) | Танҳо баъди DB insert |
| Андозаи index/storage | 16 byte, калонтар | 8 byte, хурдтар |
| Locality/insert performance | UUIDv7 time-ordered → B-tree locality нағз (қариб мисли bigint) | Беҳтарин locality |
| Хондани инсон (лог/дебаг) | Дароз, нохушхон | Кӯтоҳ, хушхон |

**Rationale:** multi-tenant SaaS-и B2B бо ID-ҳо дар URL/API — ғайри-пешбинишаванда будан амнияти воқеӣ илова мекунад (kамкунии IDOR/enumeration дар якҷоягӣ бо tenant scope); Excel import ва потенсиали offline/merge UUID-ро талаб мекунанд; UUIDv7 масъалаи locality-и UUIDv4-ро ҳал мекунад.
**Trade-off:** +8 byte дар ҳар PK/FK, index каме калонтар, ID дар лог дароз.
**Risk:** UUIDv4 (random) → fragmentation-и B-tree ва write amplification. **Mitigation:** истифодаи **UUIDv7 (time-ordered)**, НЕ v4, барои сатрҳои hot-insert (Payment, Activity, AuditLog).
**Alternative-ҳои радшуда:**
- `bigint` sequential — рад (enumeration + merge conflict дар import).
- Composite natural key (масалан `unit_code`) ҳамчун PK — рад (natural key тағйирёбанда; FK-ро вазнин мекунад). `unit_code` = **business unique key**, НЕ PK (ниг. §11).

> **Изоҳи ҳамоҳангсозӣ:** [`er-diagram.mmd`](./er-diagram.mmd) ҳама PK-ро `uuid` нишон медиҳад — мувофиқ. Дар [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) §7 мисоли snippet `company_id BIGINT` оварда шудааст — ин **номувофиқатии ҳуҷҷатӣ** аст. → **Open Question OQ-DATA-1** (ниг. §19): snippet-и multi-tenancy бояд ба `UUID` ислоҳ шавад.

---

## 5. Tenant column қоида (`company_id`)

### 5.1 Қоидаи асосӣ
Ҳар сатри **tenant-owned** сутуни зерин дорад:

```
company_id  UUID  NOT NULL  REFERENCES company(id)  ON DELETE RESTRICT
```

- **NOT NULL** — набудани `company_id` = хатои critical.
- Ҳеҷ гоҳ аз client қабул намешавад — фақат аз context (JWT/membership). Тафсилот → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) §5–8, [ADR-002](../14-decisions/ADR-002-multi-tenancy.md).
- `TenantScopedManager` ба ҳама query `filter(company_id=current)` илова мекунад ва дар `create()` худкор мегузорад.
- **Cross-tenant query = CRITICAL, манъи қатъӣ** (→ [`../08-security/threat-model.md`](../08-security/threat-model.md)).

Модели пойгоҳ:

```python
class TenantModel(BaseModel):
    company = models.ForeignKey("companies.Company", on_delete=models.PROTECT,
                                db_index=True, editable=False)
    objects = TenantScopedManager()      # пешфарз: filter бо company_id
    all_tenants = models.Manager()       # танҳо super-admin/платформа, explicit
    class Meta:
        abstract = True
```

### 5.2 Категорияҳо — кадом jadval `company_id` дорад?

| Категория | Мисол | `company_id`? |
|---|---|---|
| **Tenant-owned** (аксарият) | Project, Unit, Lead, Booking, Contract, Payment, Activity | **HA — NOT NULL** |
| **Tenant-registry** | Company (худи tenant), Membership | Company = решаи tenant (PK-и он); Membership `company_id` = FK |
| **Global reference** (муштарак, read-only) | Currency, Country, Language | **НЕ** (глобалӣ, бе tenant) |
| **Platform / cross-tenant** | AuditLogEntry, Subscription/Billing | `company_id` **nullable** (баъзе event-ҳои платформавӣ tenant надоранд) |
| **User** | User (аккаунти ягона) | **НЕ** дар худи User; алоқа тавассути Membership (`user_id + company_id`) |

**Rationale:** як user метавонад узви якчанд company бошад → identity аз tenant ҷудо (Membership пул мекунад).
**Trade-off:** ҳар query бояд company-ро дар назар гирад; фаромӯшӣ → хатари leak (mitigation: manager default + partial-index + test).
**Risk:** сатр бе `company_id` → сатҳи defense-и охирин `NOT NULL` DB constraint.
**Alternative:** schema-per-tenant / db-per-tenant — рад ([ADR-002](../14-decisions/ADR-002-multi-tenancy.md), нархи operational).

### 5.3 FK бояд ҳамон tenant бошад
Ҳар FK-и дохилидомейнӣ бояд ба сатре ишора кунад, ки **ҳамон `company_id`** дорад. Санҷиш дар service/validation (DB cross-column FK constraint дар PG маҳдуд аст) + партиал index. Ниг. [`invariants.md`](./invariants.md).

---

## 6. Soft delete (Ҳазфи мулоим)

**Қарор:** **soft delete интихобӣ (opt-in) аз рӯи entity**, НЕ глобалӣ. Сутун: `deleted_at TIMESTAMPTZ NULL` (+ ихтиёрӣ `deleted_by UUID`).

```python
class SoftDeleteModel(TenantModel):
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    objects = SoftDeleteTenantManager()   # default: deleted_at IS NULL
    all_objects = TenantScopedManager()   # ба ҳазфшуда ҳам дастрасӣ
```

| Категорияи entity | Стратегия |
|---|---|
| **Immutable ledger** (Payment, Receipt, AuditLog) | **Ҳеҷ ҳазф** — на soft, на hard. Ислоҳ = reversal/сторно (→ [`invariants.md`](./invariants.md)) |
| **Business entity** (Lead, Client, Project, Unit, Booking, Contract) | **Soft delete** (`deleted_at`) — таърих ва FK нигоҳ дошта мешавад |
| **Config/lookup дохилитенант** (Role, Tag, Template) | Soft delete ё `is_active` flag |
| **Join/technical** (session, cache-like, throwaway) | **Hard delete** мумкин |

**Rationale:** ширкати сохтмонӣ таърих ва audit талаб мекунад; FK-и Payment ба Contract набояд шиканад; барқарорсозӣ (undo) имконпазир.
**Trade-off:** ҳар query бояд `deleted_at IS NULL`-ро дар назар гирад (mitigation: default manager); unique constraint бояд `deleted_at`-ро ба ҳисоб гирад (ниг. §11).
**Risk:** фаромӯшии filter → сатри ҳазфшуда пайдо мешавад. **Mitigation:** default manager + test.
**Risk 2:** `UNIQUE(company_id, unit_code)` баъди soft delete → сохти дубора имконнопазир. **Mitigation:** partial unique `WHERE deleted_at IS NULL`.
**Alternative:** hard delete ҳамаҷо (рад — audit/FK); soft delete глобалӣ маҷбурӣ (рад — ledger immutable-ро вайрон мекунад).

---

## 7. Timestamps

Ҳар model (ба ғайр аз immutable append-only, ки танҳо `created_at` дорад):

| Сутун | Навъ | Қоида |
|---|---|---|
| `created_at` | `TIMESTAMPTZ NOT NULL` | `auto_now_add`; ҳеҷ гоҳ тағйир намеёбад |
| `updated_at` | `TIMESTAMPTZ NOT NULL` | `auto_now`; дар ҳар save нав |
| `deleted_at` | `TIMESTAMPTZ NULL` | танҳо агар soft-delete (§6) |

- Ҳама ва**қт UTC (`TIMESTAMPTZ`)**; табдил ба timezone-и корбар дар сатҳи presentation. Пешфарзи tenant TZ → Open Question (Asia/Dushanbe эҳтимол).
- Immutable ledger: танҳо `created_at` (+ `value_date`/`posted_at` барои мантиқи бизнес). `updated_at` **нест** — сатр ҳеҷ гоҳ тағйир намеёбад.

**Rationale:** audit ва debugging; `TIMESTAMPTZ` аз хатоҳои DST/offset ҳимоя.
**Trade-off:** +2 сутун ҳама ҷо (арзиши ночиз).
**Alternative:** timestamp-и наивӣ (бе TZ) — рад (хатари offset).

---

## 8. Optimistic locking — `row_version`

Барои entity-ҳои concurrency-sensitive (Booking, Unit stock, Contract, PaymentPlan) сутун:

```
row_version  INTEGER  NOT NULL  DEFAULT 0
```

- Ҳар `UPDATE` — `SET row_version = row_version + 1 WHERE id=? AND row_version=?`. Агар 0 сатр навсозӣ шуд → `409 conflict` (stale).
- Барои race-и вазнин (booking/stock) илова бар ин **`SELECT FOR UPDATE`** (pessimistic) дар транзаксия. Ниг. [`../06-api/concurrency.md`](../06-api/concurrency.md), [ADR-009](../06-api/api-principles.md).

**Rationale:** пешгирии lost update дар double-submit/парал­лел.
**Trade-off:** client бояд `row_version`-ро баргардонад; overhead-и retry.
**Risk:** фаромӯшии санҷиши version → lost update. **Mitigation:** дар base `save()` мантиқ.
**Alternative:** танҳо `updated_at` compare — рад (аниқии кам, clock skew).

---

## 9. Currency & Decimal (Пул)

**Қатъӣ:** пул = **`Decimal`**, currency-aware; **НЕ float, ҳеҷ гоҳ**.

| Сутун | Навъ | Изоҳ |
|---|---|---|
| `amount` (ё monetary field) | `DECIMAL(18, 2)` | precision 18, scale 2 |
| `currency` | `CHAR(3)` | ISO-4217: default **`TJS`** (сомонӣ), инчунин **`USD`** |
| `fx_rate` (агар мултивалюта) | `DECIMAL(18, 6)` | курси табдил дар лаҳзаи амалиёт (snapshot) |

- **Ledger-like:** Payment, Receipt, PaymentScheduleItem immutable; ислоҳ = **reversal (сторно)** сатри нав бо аломати муқобил, НЕ edit/delete. → [`invariants.md`](./invariants.md), [`../03-domains/payments.md`](../03-domains/payments.md).
- Ҳисоб дар як currency; омехтани TJS/USD дар як ҷамъ манъ бе fx snapshot.
- Django: `DecimalField(max_digits=18, decimal_places=2)`; ҳисоби пул дар `Decimal` (Python `decimal`), rounding `ROUND_HALF_UP` бо quantize.

**Rationale:** float → хатои round дар пул = ғайриқобили қабул барои молия.
**Trade-off:** Decimal сусттар аз float (ночиз барои ин ҳаҷм).
**Risk:** омехтани currency дар aggregate → ҷамъи бемаъно. **Mitigation:** ҳама money-field ҳамроҳ currency; санҷиш дар service.
**Alternative:** нигоҳдорӣ дар integer minor units (тийин) — қобили қабул, вале `DECIMAL(18,2)` барои хониш ва гузориш содатар интихоб шуд.

---

## 10. Enum-ҳо (Status ва навъҳо)

- Enum-ҳо ҳамчун **`CharField(choices=...)`** бо TextChoices (арзиши хондашаванда, масалан `'available'`), НЕ integer magic number.
- **Манбаи расмии enum-и status ва гузаришҳо → [`status-transitions.md`](./status-transitions.md)**; феҳрист дар [`entity-catalog.md`](./entity-catalog.md) §-ҳо. Ин файл такрор намекунад.
- Гузариши status **танҳо** тавассути service method (single transition point) + санҷиши state machine; вайронӣ → `409 invalid_status_transition` (BR-011).

**Rationale:** арзиши хондашаванда → лог/дебаг/API возеҳ; migration-и enum осон.
**Trade-off:** сатр каме калонтар аз int.
**Alternative:** Postgres native `ENUM` type — рад (тағйири enum = migration-и вазнин; TextChoices чандиртар).

---

## 11. Naming conventions (Номгузорӣ)

| Объект | Қоида | Мисол |
|---|---|---|
| Jadval (table) | `snake_case`, **ҷамъ (plural)** | `units`, `payment_schedule_items` |
| Сутун | `snake_case` | `company_id`, `expires_at`, `row_version` |
| PK | ҳамеша `id` | `id` |
| FK | `<entity>_id` | `unit_id`, `client_id`, `booking_id` |
| Boolean | `is_` / `has_` prefix | `is_active`, `has_totp` |
| Timestamp | `_at` suffix | `created_at`, `signed_at`, `expires_at` |
| Date (танҳо сана) | `_date` suffix | `value_date`, `due_date` |
| Enum/status | исм, `status` ё `<x>_type` | `status`, `contract_type` |
| Money | `amount` ё маъноӣ + `currency` | `total_amount` + `currency` |
| Business unique key | маъноӣ, composite бо `company_id` | `UNIQUE(company_id, unit_code) WHERE deleted_at IS NULL` |
| Index | `ix_<table>_<cols>` | `ix_units_company_status` |
| Django app / папка | англисӣ, `snake_case` ё `kebab` дар docs | `properties`, `payments` |

**Қоидаҳои index/constraint-и умумӣ:**
- Ҳар index-и hot-path бояд **`company_id`-ро сутуни якум** дошта бошад: `(company_id, status)`, `(company_id, created_at)`.
- Ҳар **business `UNIQUE`** composite бо `company_id` (беназирӣ дар дохили tenant, НЕ глобалӣ) ва partial `WHERE deleted_at IS NULL` (агар soft-delete).
- Partial unique барои invariant: `UNIQUE(unit_id) WHERE status='active'` (як booking-и фаъол ба Unit, BR-030).

**Rationale:** ягонагӣ → developer пешбинӣ мекунад, query planner index-ро истифода мебарад.
**Trade-off:** сахтгирӣ; вайронкунандагон дар review гирифта мешаванд.

---

## 12. Data model diagram (Диаграмма)

- **ER diagram (MVP core):** [`er-diagram.mmd`](./er-diagram.mmd) — Company → Branch/Project → Building → Block → Entrance → Floor → Unit; Lead → Client → Booking → Contract → PaymentPlan → PaymentScheduleItem → Payment. Ҳама бо `company_id`.
- **Domain-diagram-ҳо:** [`domain-diagrams/crm-payments.mmd`](./domain-diagrams/crm-payments.mmd), [`domain-diagrams/construction-inventory.mmd`](./domain-diagrams/construction-inventory.mmd).
- Иерархияи амволӣ: `Project → Building → Block → Entrance (подъезд) → Floor → Unit`. **Unit = объекти фурӯшшаванда** (→ [GLOSSARY](../GLOSSARY.md)).

---

## 13. Validation & integrity (умумӣ)

- `NOT NULL` дар `company_id`, `id`, timestamp-ҳо.
- FK `ON DELETE`: business entity → `PROTECT`/`RESTRICT` (ҳазфи волидайн бе фарзандон манъ); soft-delete тавассути `deleted_at`, НЕ cascade hard delete.
- CHECK: `amount >= 0` ҷои мувофиқ (ба ғайр аз reversal, ки манфӣ); `currency IN ('TJS','USD')`.
- Cross-tenant FK integrity → service-level (§5.3).
- Тафсилот → [`invariants.md`](./invariants.md).

## 14. Security & Audit (умумӣ)

- Ҳар тағйири entity-и муҳим → append-only **audit_log** (actor, company, action, entity_type, entity_id, old, new, reason, request_id, ip, ts). → [`../08-security/audit-policy.md`](../08-security/audit-policy.md).
- `company_id` ҳеҷ гоҳ аз client; leak = CRITICAL. → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md).

## 15. Performance (умумӣ)

- Index бо `company_id` пеш; композитӣ барои hot-path.
- UUIDv7 (time-ordered) барои locality-и insert.
- Read-heavy report → эҳтимол materialized view/read-replica бо `company_id`-и аввал. → [`../04-architecture/scalability.md`](../04-architecture/scalability.md).

## 16. Testing (умумӣ)

- Тест барои: default manager `deleted_at IS NULL` filter; tenant leak (query бе `company_id` набояд натиҷа диҳад); `row_version` conflict → 409; Decimal rounding; enum transition guard.

---

## 17. Risks (Хатарҳо — ҷамъбаст)

| Хатар | Severity | Mitigation |
|---|---|---|
| Query бе `company_id` filter → cross-tenant leak | CRITICAL | Default TenantScopedManager + test + review |
| UUIDv4 (random) fragmentation | MEDIUM | UUIDv7 time-ordered |
| Soft-delete + unique conflict | MEDIUM | Partial unique `WHERE deleted_at IS NULL` |
| float дар пул | HIGH | Decimal маҷбурӣ + lint/review |
| ORM reach-in байни домейн | HIGH | import-linter + review |
| Номувофиқатии snippet-и multi-tenancy (`BIGINT`) | LOW | OQ-DATA-1 |

## 18. Open Questions

- **OQ-DATA-1:** Snippet-и `company_id BIGINT` дар [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) §7 бояд ба `UUID` ислоҳ шавад (мувофиқ ба [`er-diagram.mmd`](./er-diagram.mmd)). → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).
- **OQ-DATA-2:** UUIDv7 vs UUIDv4 — тасдиқи library/Postgres 18 native `uuidv7()` дар вобастагӣ аз версияи PG.
- **OQ-DATA-3:** Пешфарзи tenant timezone (Asia/Dushanbe?) барои presentation. → Assumption дар [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md).
- **OQ-DATA-4:** Money storage `DECIMAL(18,2)` vs integer minor-units — қарори ниҳоӣ пеш аз migration-и молия.

## 19. Acceptance (Меъёри қабул)

- [ ] Ҳар tenant model аз `TenantModel` (company_id NOT NULL) мерос мегирад.
- [ ] Ҳама PK = UUID; ҳеҷ auto-increment дар domain jadval.
- [ ] Soft-delete entity-ҳо `deleted_at` + default manager filter доранд; ledger immutable (бе delete).
- [ ] `created_at`/`updated_at` дар ҳама (ledger танҳо `created_at`).
- [ ] Money = `DECIMAL(18,2)` + currency; ҳеҷ float.
- [ ] Business unique = composite бо `company_id` + partial `WHERE deleted_at IS NULL`.
- [ ] `row_version` дар Booking/Unit/Contract/PaymentPlan.

---

### Алоқа (See also)
[`entity-catalog.md`](./entity-catalog.md) · [`status-transitions.md`](./status-transitions.md) · [`invariants.md`](./invariants.md) · [`er-diagram.mmd`](./er-diagram.mmd) · [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) · [`../02-product/business-rules.md`](../02-product/business-rules.md) · [`../GLOSSARY.md`](../GLOSSARY.md) · [`../DECISIONS.md`](../DECISIONS.md)
