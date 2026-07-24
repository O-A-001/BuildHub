# Invariants (Инвариантҳо) — қоидаҳои доимии ҳолати додаҳо

> Ҷузъи [05-data](../README.md) · **Манбаи ягона (SOURCE) барои INV-*** — рӯйхати инвариантҳое, ки ҳолати додаҳо (data state) ҳамеша бояд қонеъ кунад, новобаста аз роҳи расидан ба он.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст: (бронь), (сторно), (остаток).

Ҳуҷҷатҳои алоқаманд:
- Entities → [./entity-catalog.md](./entity-catalog.md) · Status transitions → [./status-transitions.md](./status-transitions.md) · Indexing → [./indexing-strategy.md](./indexing-strategy.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Домены → [../03-domains/bookings.md](../03-domains/bookings.md) · [../03-domains/contracts.md](../03-domains/contracts.md) · [../03-domains/payments.md](../03-domains/payments.md) · [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) · [../03-domains/properties.md](../03-domains/properties.md)
- Errors → [../06-api/errors.md](../06-api/errors.md) · Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Audit → [../DECISIONS.md](../DECISIONS.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Glossary → [../GLOSSARY.md](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Муайян кардани **инвариантҳо** — гузораҳое (predicate), ки ҳолати database-и BuildHub ҳамеша бояд қонеъ созад. Инвариант фарқ мекунад аз *business rule* (қоидаи workflow, метавонад контекст-вобаста бошад) бо он ки инвариант **бечунучаро** аст: агар вайрон шавад, додаҳо вайрон (corrupt) ҳисоб мешаванд.

Ин ҳуҷҷат барои ҳар инвариант муайян мекунад:
- **гузора (predicate)** — чӣ дуруст мемонад;
- **ҷойи иҷро (enforcement point)** — DB constraint / DB trigger / service-layer transaction / application invariant check;
- **сатҳи қатъият** (CRITICAL / HIGH / MEDIUM) ва рафтор ҳангоми вайроншавӣ;
- **error mapping** → [../06-api/errors.md](../06-api/errors.md).

## 2. Scope (Доира)

**Дар доира:** инвариантҳои сатҳи додаҳо барои MVP — multi-tenancy, booking, stock, contract, payment ledger, pricing, optimistic concurrency, referential integrity дар domain boundaries.

**Берун аз доира:** валидатсияи UI/form-level (→ packages/validation), қоидаҳои дарунидоменӣ, ки танҳо workflow-ро идора мекунанд бе таъсир ба integrity (→ [../02-product/business-rules.md](../02-product/business-rules.md)), performance constraints (→ [./indexing-strategy.md](./indexing-strategy.md)).

## 3. Enforcement layers (Ҷойҳои иҷро) — принсипи умумӣ

BuildHub инвариантро дар **чуқуртарин қабати имконпазир** иҷро мекунад (defence in depth). Тартиби афзалият:

| Қабат | Восита | Кай истифода мешавад | Кафолат |
|---|---|---|---|
| **L1 — DB constraint** | `NOT NULL`, `CHECK`, `UNIQUE`, partial `UNIQUE INDEX`, `FK`, `EXCLUDE` | ҳар вақт predicate декларативӣ ифода мешавад | қавитарин — новобаста аз app bug ё race |
| **L2 — DB trigger / function** | `BEFORE/AFTER` trigger, `pg` function | predicate cross-row/cross-table ва декларативӣ ифода намешавад | қавӣ, вале deploy/тест мушкилтар |
| **L3 — Service transaction** | Django `transaction.atomic` + `SELECT FOR UPDATE` | тартиби чандамалӣ (multi-step) бо read-modify-write | қавӣ дар дохили транзаксия; вобаста ба дуруст истифодаи lock |
| **L4 — Application check** | service-layer guard, DRF validator, domain event handler | UX-и барвақтӣ, паём, ё predicate-и ғайри-DB | заифтарин — фақат «fail fast», НЕ манбаи ҳақиқат |

**Қоида (DECISION):** ҳар инварианти CRITICAL бояд **ҳадди аққал як enforcement дар L1 ё L2 (DB)** дошта бошад. L3/L4 танҳо барои UX ва паёми беҳтар илова мешаванд, вале ҳаргиз ягона хат (last line) нестанд.
- **Rationale:** application code buggy мешавад, deploy-ҳо нохамфаз (out of sync) мешаванд, дар ҳоле ки DB constraint новобаста аз кӣ навиштани сатр иҷро мешавад.
- **Trade-off:** constraint-ҳо migration ва тестро сахттар мекунанд; баъзе predicate-ҳо (масалан «фақат як booking-и active») partial index/EXCLUDE талаб мекунанд.
- **Risk:** constraint violation ҳамчун `IntegrityError` бармегардад — service layer бояд онро ба error envelope-и тоза табдил диҳад, на 500.
- **Alternative (рад шуд):** танҳо app-level checks — рад шуд, зеро race condition ва bulk import онро вайрон мекунанд.

---

## 4. Инвариантҳо (Каталог INV-*)

Легенда severity: **CRITICAL** = corruption/пул/tenant leak; **HIGH** = вайронии қоидаи асосии домен; **MEDIUM** = номувофиқати ислоҳшаванда.

### INV-001 — Tenant isolation: `company_id` consistency

**Severity: CRITICAL.**

**Predicate:** ҳар сатри домен (ба ҷуз jadvalҳои платформавии `Company`, `SubscriptionPlan`, ва глобалӣ) `company_id NOT NULL` дорад, ва **ҳар FK байни ду сатри tenant-scoped бояд ба ҳамон `company_id` ишора кунад**. Яъне: `booking.company_id = unit.company_id = client.company_id`.

**Enforcement:**
- **L1:** `company_id NOT NULL` + `FK → company(id)` дар ҳар jadval.
- **L1/L2:** барои FK-ҳои муҳим — **composite FK** ба `(company_id, id)` ҳамроҳ бо `UNIQUE(company_id, id)` дар jadvали падар, то PostgreSQL кафолат диҳад, ки child ба падари ҳамон tenant ишора мекунад:
  ```sql
  ALTER TABLE unit ADD CONSTRAINT uq_unit_company UNIQUE (company_id, id);
  ALTER TABLE booking
    ADD CONSTRAINT fk_booking_unit_same_tenant
    FOREIGN KEY (company_id, unit_id) REFERENCES unit (company_id, id);
  ```
- **L3:** `TenantScopedManager` ҳар query-ро бо `company_id = current_tenant` филтр мекунад (default manager); навиштан `company_id`-ро аз tenant context мегирад, НЕ аз payload-и корбар.
- **L4:** tenant middleware `current_tenant`-ро аз JWT/subdomain муайян мекунад.

**Ҳангоми вайроншавӣ:** cross-tenant read/write → **фавран рад**, лог ба [../08-security/threat-model.md](../08-security/threat-model.md), error `TENANT_ISOLATION_VIOLATION` (500-и дохилӣ, ба клиент 404/403). Composite-FK approach манбаи ягона аст, ки app bug наметавонад booking-и tenant A-ро ба unit-и tenant B пайваст кунад.

> Assumption A-INV-1: composite `UNIQUE(company_id, id)` дар jadvалҳои асосӣ (unit, client, project, contract, booking) илова мешавад, ҳатто агар `id` худаш PK бошад. Trade-off: index-и иловагӣ. Ниг. [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

---

### INV-002 — Single active booking per Unit (як бронь-и фаъол)

**Severity: CRITICAL.** SOURCE-и техникӣ барои қоидаи домен → [../03-domains/bookings.md](../03-domains/bookings.md) (INV-BOOK-1).

**Predicate:** барои ҳар `unit_id` **ҳадди аксар як** Booking дар ҳолати «фаъол» вуҷуд дорад. Active-set = `{PENDING_APPROVAL, ACTIVE}` (Assumption A-INV-2 — тасдиқ дар domain).

**Enforcement:**
- **L1 — partial unique index** (тарзи асосӣ):
  ```sql
  CREATE UNIQUE INDEX uq_booking_active_unit
    ON booking (company_id, unit_id)
    WHERE status IN ('PENDING_APPROVAL', 'ACTIVE');
  ```
  Ин кафолат медиҳад, ки ду сатри active барои як unit ҳамзамон вуҷуд дошта наметавонанд — ҳатто дар race байни ду фурӯшанда.
- **L3 — `SELECT FOR UPDATE`** дар service: пеш аз сохтани booking, сатри `unit`-ро (ё advisory lock аз рӯи `unit_id`) lock мекунем, ҳолатро месанҷем, баъд insert. Ин UX-и тоза медиҳад (паёми «unit банд аст») пеш аз бархӯрдан ба index.
- **L4:** пеш аз намоиши тугмаи «Бронь» дар chessboard, статус read-only санҷида мешавад (метавонад stale бошад — НЕ манбаи ҳақиқат).

**Ҳангоми вайроншавӣ:** `IntegrityError` аз partial index → service онро ба `BOOKING_UNIT_ALREADY_HELD` (409 Conflict) табдил медиҳад. Idempotency-Key такрори бехатарро идора мекунад.

**Чаро partial index, на trigger:** декларативӣ, atomic, бе race window; PostgreSQL онро дар дохили ҳамон insert санҷида, deadlock-и триггериро пешгирӣ мекунад.
- Trade-off: index танҳо set-и муайяни статусро мепӯшонад; тағйири active-set → migration-и index.
- Alternative (рад): trigger бо `COUNT(*)` — race-prone бе `SERIALIZABLE`, гаронтар.

---

### INV-003 — No negative stock (остатоки манфӣ мамнӯъ)

**Severity: CRITICAL.** SOURCE-и домен → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md).

**Predicate:** барои ҳар `(company_id, warehouse_id, product_id)` мавҷудияти ҳисобшуда (on-hand quantity) **ҳаргиз < 0** намешавад. Stock ҳамчун **immutable ledger** (stock_movement) нигоҳ дошта мешавад; on-hand = ҷамъи ҳаракатҳо (movements).

**Enforcement:**
- **Model:** stock append-only ledger — ҳар движение (movement) сатри нав; on-hand дар jadvали denormalized `stock_balance(company_id, warehouse_id, product_id, qty, row_version)` нигоҳ дошта мешавад.
- **L1 — CHECK:** `CHECK (qty >= 0)` дар `stock_balance`.
- **L3 — атомӣ:** дар як `transaction.atomic`: `SELECT ... FOR UPDATE` сатри balance → санҷиш `qty + delta >= 0` → insert movement → update balance бо afzoiши `row_version`. Агар `qty + delta < 0` → рад пеш аз навиштан.
- **L1 (bulk safety):** ҳатто ҳангоми bulk import/adjustment, `CHECK (qty >= 0)` онро мепӯшонад.

**Ҳангоми вайроншавӣ:** `INSUFFICIENT_STOCK` (409). CHECK violation → `IntegrityError` → мап ба ҳамон код (last line).

**Чаро balance + ledger, на танҳо `SUM`:** `SUM(movements)` дар ҳар read гарон аст ва барои `FOR UPDATE` locking мувофиқ нест. Balance row барои lock-и нуқтаӣ ва CHECK хизмат мекунад, ledger барои audit/reconstruction.
- Trade-off: du манбаи ҳақиқат — бояд ҳамеша дар ҳамон транзаксия навишта шаванд (INV-004 меъёр).
- Alternative (рад): танҳо derived `SUM` — рад, зеро locking ва CHECK душвор.

---

### INV-004 — Payment ledger append-only (immutable, сторно)

**Severity: CRITICAL.** SOURCE-и домен → [../03-domains/payments.md](../03-domains/payments.md).

**Predicate:** сатрҳои `payment` ва `stock_movement` (ledger-like) пас аз commit **тағйир дода ё нест карда намешаванд**. Ислоҳ = **reversal (сторно)** — сатри нави баръакс (contra) бо `reverses_id` ба сатри аслӣ. `SUM(amount)` барои реҷаи ҳисобӣ ҳамеша дуруст мемонад.

**Enforcement:**
- **L1/L2 — trigger:** `BEFORE UPDATE OR DELETE ON payment` → `RAISE EXCEPTION` (ба ҷуз майдонҳои иҷозатдодашуда, масалан `reconciled_at`, ки whitelisted аст). Псевдо:
  ```sql
  CREATE TRIGGER trg_payment_immutable
    BEFORE UPDATE OR DELETE ON payment
    FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();
  -- forbid_ledger_mutation: агар OLD.status='POSTED' ва
  -- майдонҳои моливу-муҳим тағйир ёбанд → EXCEPTION
  ```
- **L1 — CHECK:** `amount <> 0`; `reverses_id` танҳо барои сатрҳои contra пур; contra-и як payment ягона: `UNIQUE(company_id, reverses_id) WHERE reverses_id IS NOT NULL`.
- **L3:** service ягона роҳи сторно медиҳад (`create_reversal`), UPDATE-и мустақим дар код нест.
- **L4:** `permission = "payment.reverse"` + `reason` ҳатмӣ → audit_log.

**Ҳангоми вайроншавӣ:** кӯшиши UPDATE/DELETE → DB exception → `LEDGER_IMMUTABLE` (409). Ин INV аз fraud/ислоҳи пинҳонии пул муҳофизат мекунад.

**Чаро trigger, на танҳо app:** app metavonad UPDATE-и тасодуфӣ иҷро кунад (масалан admin через ORM); trigger онро дар DB манъ мекунад.
- Trade-off: майдонҳои воқеан mutable (reconciliation flags) бояд аз whitelist гузаранд — trigger-ро мураккабтар мекунад.
- Alternative (рад): event-sourcing-и пурра — аз MVP гаронтар (ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

---

### INV-005 — Immutable signed contract (созишномаи имзошуда)

**Severity: CRITICAL.** SOURCE-и домен → [../03-domains/contracts.md](../03-domains/contracts.md).

**Predicate:** пас аз он ки Contract ба ҳолати `SIGNED` (ё баландтар: `ACTIVE`, `COMPLETED`) гузашт, **шартҳои моливу-ҳуқуқии он** (total_amount, currency, unit_id, client_id, payment schedule-и baseline, discount) **тағйирнопазир** мешаванд. Тағйир танҳо тавассути **amendment/annex (замима)** — сатри нав бо `parent_contract_id`, ё бекоркунӣ (`TERMINATED`) + contract-и нав.

**Enforcement:**
- **L2 — trigger:** `BEFORE UPDATE ON contract` → агар `OLD.status IN ('SIGNED','ACTIVE','COMPLETED')` ва майдони қуфлшуда тағйир ёбад → EXCEPTION. Танҳо гузаришҳои иҷозатдодаи статус (масалан `ACTIVE→COMPLETED/TERMINATED`) ва майдонҳои non-financial (масалан `note`) иҷозат доранд.
- **L3:** service statusро месанҷад пеш аз ҳар mutation; amendment роҳи алоҳида.
- **L4:** `permission = "contract.amend"` + optimistic `row_version` (INV-007).

**Ҳангоми вайроншавӣ:** `CONTRACT_IMMUTABLE` (409). Ин integrity-и ҳуқуқӣ ва мутобиқати payment schedule-ро кафолат медиҳад.

**Гузариши статус** идорашаванда тавассути [./status-transitions.md](./status-transitions.md); ин INV танҳо **immutability-и майдонҳо**-ро баъд аз SIGNED мепӯшонад, на худи гузариши статусро.

---

### INV-006 — Price change audited (тағйири нарх сабтшуда)

**Severity: HIGH.** SOURCE-и домен → [../03-domains/properties.md](../03-domains/properties.md) (Pricing), Audit → [../DECISIONS.md](../DECISIONS.md).

**Predicate:** ҳар тағйири нархи Unit (`unit.base_price` ё price list entry) бояд:
1. сатри `audit_log` бо `old`/`new`/`actor`/`reason` тавлид кунад; ва
2. **price snapshot** дар Booking/Contract-и вобаста **тағйир надиҳад** — booking/contract нархро дар лаҳзаи сохтан snapshot мекунад (`price_at_booking`), ки минбаъд тағйири price list ба он таъсир намерасонад.

**Enforcement:**
- **L2 — trigger:** `AFTER UPDATE OF base_price ON unit` → insert ба `audit_log` (кафолати сабт ҳатто агар service фаромӯш кунад).
- **L3:** service тағйири нархро танҳо бо `reason` қабул мекунад (`permission = "pricing.update"`); snapshot ҳангоми `booking.create`/`contract.create` дар як транзаксия навишта мешавад.
- **L1:** `price_at_booking NOT NULL` дар `booking`; `CHECK (price_at_booking >= 0)`.

**Ҳангоми вайроншавӣ:** тағйири нарх бе snapshot дар downstream → номувофиқати молиявӣ. Trigger audit-ро кафолат медиҳад; snapshot-и NOT NULL номувофиқатро пешгирӣ мекунад.

**Money invariant (пайваст):** ҳама маблағҳо `Decimal`, currency-aware (TJS default, USD), **ҳеҷ float** (ниг. [../DECISIONS.md](../DECISIONS.md)). DB: `NUMERIC(18,2)` + `currency CHAR(3) NOT NULL`; `CHECK (currency IN ('TJS','USD'))`. Ҷамъ/муқоисаи маблағҳо танҳо дар як currency; conversion сатри алоҳида бо `fx_rate` snapshot.

---

### INV-007 — Optimistic concurrency (`row_version`)

**Severity: HIGH.** SOURCE-и қарор → [../DECISIONS.md](../DECISIONS.md) (optimistic locking).

**Predicate:** jadvалҳое, ки concurrent edit доранд (unit, booking, contract, stock_balance, price list, client), майдони `row_version INTEGER NOT NULL DEFAULT 0` доранд. Ҳар UPDATE `row_version`-ро +1 мекунад ва **танҳо** вақте иҷро мешавад, ки `row_version`-и клиент = сатри ҷорӣ:
```sql
UPDATE booking SET ..., row_version = row_version + 1
WHERE id = :id AND company_id = :tenant AND row_version = :client_version;
-- агар 0 сатр навишта шуд → conflict
```

**Enforcement:**
- **L3:** service (ё Django ORM `select_for_update`/version check) `rowcount`-ро месанҷад; 0 → conflict.
- **L1:** `row_version NOT NULL`; барои booking/stock ҳамроҳ бо `SELECT FOR UPDATE` (pessimistic) ҳангоми high-contention ops.
- **API:** мутобиқ ба `If-Match`/`ETag` (Assumption A-INV-7 — mapping ETag↔row_version, тасдиқ дар [../06-api/errors.md](../06-api/errors.md)).

**Ҳангоми вайроншавӣ:** `CONFLICT_STALE_VERSION` (409) → клиент refetch + retry. Пешгирии lost update (два корбар ҳамзамон нархро таҳрир мекунанд).

**Optimistic vs pessimistic:** optimistic барои таҳрири маъмулӣ (арзон, бе lock hold); pessimistic (`SELECT FOR UPDATE`) танҳо барои booking/stock-и critical section. Иккивоservice ҳам истифода мешаванд (INV-002, INV-003).

---

### INV-008 — Referential integrity дар domain boundaries

**Severity: HIGH.**

**Predicate:** cross-domain reference-ҳо (booking→unit, contract→booking, payment→contract) бояд ба сатри мавҷуда ишора кунанд ва тартиби ҳаёт (lifecycle) риоя шавад: Contract бе Unit/Client вуҷуд надорад; Payment бе Contract/Client; Receipt бе Payment.

**Enforcement:**
- **L1:** FK-ҳо бо `ON DELETE RESTRICT` (не CASCADE барои сатрҳои молиявӣ/ҳуқуқӣ). Нест кардани Unit-и дорои Contract манъ.
- **Soft-delete:** сатрҳои молиявӣ/ҳуқуқӣ hard-delete намешаванд — `deleted_at` (soft delete) + filter дар manager. FK-ҳо ба сатри soft-deleted боқӣ мемонанд.
- **L3:** service қоидаи lifecycle-ро месанҷад (масалан convert booking→contract танҳо аз `ACTIVE`).

**Alternative (рад):** `ON DELETE CASCADE` барои молиявӣ — рад, зеро таърих гум мешавад ва audit вайрон.

---

### INV-009 — Status monotonicity (гузариши қонунӣ)

**Severity: MEDIUM–HIGH.** SOURCE → [./status-transitions.md](./status-transitions.md).

**Predicate:** майдони `status` танҳо аз рӯи graph-и иҷозатдодаи гузариш тағйир меёбад; ҳолатҳои terminal (`CONVERTED`, `TERMINATED`, `COMPLETED`, `CANCELLED`, `EXPIRED`, `REJECTED`) **берун гузариш надоранд**.

**Enforcement:**
- **L3:** state machine дар service (ягона ҷойи тағйири status).
- **L2 (муҳимтаринҳо):** trigger барои contract/payment, ки гузариш аз terminal-ро манъ мекунад.
- **L4:** DRF action + permission гейт.

**Ҳангоми вайроншавӣ:** `INVALID_STATE_TRANSITION` (409).

---

### INV-010 — Unique business keys (калидҳои корӣ) per tenant

**Severity: MEDIUM.**

**Predicate:** идентификаторҳои корӣ дар доираи як tenant ягона: `contract.number`, `receipt.number`, `invoice.number`, `user.email`, `unit`-и як манзил дар иерархия.

**Enforcement:**
- **L1 — composite UNIQUE:**
  ```sql
  UNIQUE (company_id, number)            -- contract, receipt, invoice
  UNIQUE (company_id, lower(email))      -- staff user
  UNIQUE (company_id, entrance_id, unit_no) -- unit дар подъезд
  ```
- **Numbering:** ketma-ket (sequential) рақамҳо per tenant тавассути counter table + `SELECT FOR UPDATE` (не global sequence, то gap ва tenant leak нашавад). Ниг. Open Q дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) оид ба формати рақамгузорӣ.

---

## 5. Ҷамъбасти enforcement (матритса)

| INV | Гузора | Severity | L1 DB | L2 Trigger | L3 Service | Error code |
|---|---|---|---|---|---|---|
| INV-001 | company_id consistency | CRITICAL | ✅ composite FK/UNIQUE | — | ✅ manager | `TENANT_ISOLATION_VIOLATION` |
| INV-002 | single active booking | CRITICAL | ✅ partial UNIQUE | — | ✅ FOR UPDATE | `BOOKING_UNIT_ALREADY_HELD` |
| INV-003 | no negative stock | CRITICAL | ✅ CHECK ≥0 | — | ✅ FOR UPDATE | `INSUFFICIENT_STOCK` |
| INV-004 | payment ledger append-only | CRITICAL | ✅ CHECK | ✅ forbid UPDATE/DELETE | ✅ reversal-only | `LEDGER_IMMUTABLE` |
| INV-005 | signed contract immutable | CRITICAL | — | ✅ guard fields | ✅ amendment-only | `CONTRACT_IMMUTABLE` |
| INV-006 | price change audited | HIGH | ✅ snapshot NOT NULL | ✅ audit insert | ✅ reason required | `PRICE_CHANGE_UNAUDITED` |
| INV-007 | optimistic version | HIGH | ✅ NOT NULL | — | ✅ rowcount check | `CONFLICT_STALE_VERSION` |
| INV-008 | referential integrity | HIGH | ✅ FK RESTRICT | — | ✅ lifecycle | `DEPENDENT_ROWS_EXIST` |
| INV-009 | status monotonicity | HIGH | — | ✅ terminal guard | ✅ state machine | `INVALID_STATE_TRANSITION` |
| INV-010 | unique business keys | MEDIUM | ✅ composite UNIQUE | — | ✅ counter | `DUPLICATE_BUSINESS_KEY` |

---

## 6. Validation & testing (санҷиш)

- **Constraint tests:** ҳар INV-и CRITICAL озмоиши мусбат + манфӣ дорад, аз ҷумла **тести concurrency** (ду транзаксия ҳамзамон → яке бояд шикаст хӯрад бо `IntegrityError`/conflict). Мисол: ду `booking.create` ба як unit → яке 409.
- **IntegrityError mapping test:** санҷиш, ки DB error → error envelope-и дуруст (не 500).
- **Fuzz/bulk:** Excel import (MVP) бояд ҳар INV-ро иҷро кунад — import бояд аз ҳамон service/constraint гузарад, на bulk raw SQL.
- Ниг. [../11-quality](../README.md).

## 7. Security & audit

- INV-001 асоси tenant isolation аст — тестҳои cross-tenant дар CI ҳатмӣ (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)).
- INV-004/005/006 append-only + trigger аз ислоҳи пинҳонии пул/шартнома муҳофизат мекунад; ҳар mutation → `audit_log` (append-only).
- Super-admin (платформа) наметавонад INV-001-ро вайрон кунад — ҳатто platform ops сатри tenant-ро мустақим таҳрир намекунад.

## 8. Risks & trade-offs (ҷамъбаст)

| Хатар | Таъсир | Пешгирӣ |
|---|---|---|
| Trigger-ҳо тест/deploy-ро мураккаб мекунанд | суст шудани migration | trigger танҳо барои CRITICAL; тести махсус |
| `IntegrityError` ҳамчун 500 берун меравад | UX-и бад | миёнаи мап дар DRF exception handler → [../06-api/errors.md](../06-api/errors.md) |
| Balance + ledger (INV-003) дукарата | drift | ҳатман як транзаксия; reconciliation job (Celery Beat) |
| Partial index active-set тағйир ёбад | migration-и index | active-set дар domain doc қулф; тағйир = migration |
| Composite FK overhead | index-и иловагӣ | қабулшуда — tenant safety > storage (ниг. [./indexing-strategy.md](./indexing-strategy.md)) |

## 9. Open questions

- O-INV-1: active-set-и дақиқи INV-002 — оё `DRAFT` low-hold мешавад? → [../03-domains/bookings.md](../03-domains/bookings.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- O-INV-2: майдонҳои whitelisted-и mutable дар payment (reconciliation) — рӯйхати дақиқ → [../03-domains/payments.md](../03-domains/payments.md).
- O-INV-3: mapping-и `row_version` ↔ HTTP `ETag`/`If-Match` → [../06-api/errors.md](../06-api/errors.md).
- O-INV-4: формати ketma-кети рақами contract/receipt per tenant → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 10. Acceptance criteria

- [ ] Ҳар INV-и CRITICAL ҳадди аққал як enforcement дар L1 ё L2 дорад.
- [ ] Ҳар INV озмоиши мусбат + манфӣ + (барои CRITICAL) concurrency test дорад.
- [ ] Ҳар `IntegrityError`-и константӣ ба error code-и мушаххас дар [../06-api/errors.md](../06-api/errors.md) мап шудааст.
- [ ] Excel import ва bulk ops аз ҳамон constraint/service мегузаранд.
- [ ] Cross-tenant test дар CI сабз аст (INV-001).
- [ ] Index-ҳои марбут дар [./indexing-strategy.md](./indexing-strategy.md) мавҷуданд (partial unique, composite).
