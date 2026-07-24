# Concurrency — Optimistic Locking, `SELECT FOR UPDATE`, Race Handling

> Қисми API contract-и BuildHub. Ин ҳуҷҷат ҳифзи **lost-update** ва **double-booking**-ро муайян мекунад.
> Idempotency (safe retry) → [./idempotency.md](./idempotency.md) · Error envelope → [./errors.md](./errors.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md)

**Фарқ аз идемпотентӣ:** идемпотентӣ = **як** request ду бор омад. Concurrency = **ду request-и фарқкунанда** ба як resource дар як лаҳза. Ду масъалаи мустақил, ду ҳал.

BuildHub ду механизмро истифода мебарад:
- **Optimistic locking** (`row_version` + `If-Match`/ETag) — барои ҳама update-и оддии resource (Unit edit, Pricing edit, Client edit).
- **Pessimistic locking** (`SELECT ... FOR UPDATE`) — барои амалиёти critical stock/money: Booking hold, Contract, Payment ledger.

---

## 1. Purpose (Мақсад)

Пешгирии ду синфи хато дар муҳити multi-user:
1. **Lost update** — ду редактор resource-и якхеларо мехонанд, ҳар як тағйир медиҳад ва save мекунад; тағйири дуюм аввалро **бе огоҳӣ** нест мекунад.
2. **Double-booking / oversell** — ду фурӯшанда як **Unit**-ро дар як лаҳза book мекунанд → ду Booking рӯи як объекти фурӯшшаванда, ки инвариант мешиканад.

## 2. Scope (Доира)

**Дар доира:** ҳама mutating endpoint (`PUT`/`PATCH`/`DELETE`/critical `POST`), row_version, ETag/If-Match, `SELECT FOR UPDATE`, retry-и client, кодҳои `409/412/423`.
**Берун аз доира:** safe retry (→ [./idempotency.md](./idempotency.md)); distributed transaction байни микросервисҳо (микросервис ҳоло нест → [../DECISIONS.md](../DECISIONS.md)).

## 3. Actors

| Actor | Нақш |
|---|---|
| Client (web-dashboard, portal) | `If-Match`-ро аз `ETag`-и охирин мефиристад; ҳангоми `409/412` reload+merge |
| DRF view / serializer | version-ро месанҷад, mismatch → `412`/`409` |
| Domain service (booking/payment) | Дар транзаксия `SELECT FOR UPDATE` мегирад, инвариантро санҷида commit мекунад |
| Postgres | Row lock, MVCC, UNIQUE constraint ҳамчун хатти охирини муҳофизат |

## 4. Definitions

- **`row_version`** — integer дар ҳар jadval-и mutable, дар ҳар update `+1`. Аз `0` шурӯъ.
- **ETag** — намояндагии HTTP-и `row_version`, масалан `ETag: "7"`.
- **`If-Match`** — header-и client: "ман версияи 7-ро дидам, танҳо агар ҳоло ҳам 7 бошад update кун".
- **Optimistic locking** — фарзия: бархӯрд кам аст; версияро **ҳангоми write** месанҷем, lock намегирем.
- **Pessimistic locking** — resource-ро **пеш аз** хондан lock мекунем (`FOR UPDATE`), то дигаре тағйир дода натавонад.
- **Hold** — booking маблағи муваққатии stock-и Unit-ро мегирад (status `held`) бо TTL (муҳлат) → [../05-data/status-transitions.md](../05-data/status-transitions.md).

## 5. Optimistic locking — `row_version` + `If-Match`/ETag

Барои update-и **оддии** resource (кам бархӯрд, тезии баланд).

**Схема:**
```
unit
  id            UUID PK
  company_id    FK Company
  ...
  status        enum(available, held, booked, sold, blocked)
  row_version   integer NOT NULL DEFAULT 0
  updated_at    timestamptz
```

**Read → ETag бармегардонад:**
```http
GET /api/v1/units/u-501
HTTP/1.1 200 OK
ETag: "7"
{ "id": "u-501", "price": "480000.00", "row_version": 7, ... }
```

**Update → client `If-Match` мефиристад:**
```http
PATCH /api/v1/units/u-501
If-Match: "7"
{ "price": "490000.00" }
```

**Server (concept):**
```sql
UPDATE unit
   SET price = :new_price, row_version = row_version + 1, updated_at = now()
 WHERE id = :id AND company_id = :company_id AND row_version = 7;
-- affected rows == 0 → касе version-ро тағйир дод → 412
```

| Натиҷа | HTTP |
|---|---|
| version мувофиқ, update шуд | `200 OK` + `ETag: "8"` |
| `If-Match` нест (дар resource-и муҳофизатшуда) | `428 Precondition Required` |
| version фарқ (касе қаблан тағйир дод) | `412 Precondition Failed` + `error.code=STALE_VERSION` |

**Rationale:** аксари edit-ҳо бархӯрд надоранд; lock нагирифтан = тезтар, бе deadlock.
**Trade-off:** ҳангоми бархӯрд client бояд reload+retry кунад (UX-и иловагӣ).
**Risk:** client `If-Match`-ро нафиристад → lost update. Кам кардан: `428` барои endpoint-ҳои муҳофизатшуда маҷбур.
**Alternative рад шуд:** last-write-wins — сода, вале маълумотро хомӯшона гум мекунад; барои pricing/inventory қобили қабул нест.

## 6. Pessimistic locking — `SELECT FOR UPDATE` (Booking / Stock / Payment)

Барои амалиёте ки **инвариант**-и stock/money-ро месанҷанд ва бархӯрди воқеӣ дорад (ду фурӯшанда, як Unit). Ин ҷо optimistic кофӣ нест, чун check-then-act бояд атомӣ бошад.

**Booking create (double-booking guard):**
```python
# псевдокод — тамоми process нест, танҳо ядрои lock
with transaction.atomic():
    unit = (Unit.objects
            .select_for_update()               # row lock то commit
            .get(id=unit_id, company_id=cid))

    if unit.status != UnitStatus.AVAILABLE:    # check ДАРУНИ lock
        raise Conflict("UNIT_NOT_AVAILABLE")   # → 409

    Booking.objects.create(
        unit=unit, company_id=cid, status=BookingStatus.HELD,
        expires_at=now() + HOLD_TTL)
    unit.status = UnitStatus.HELD
    unit.row_version += 1
    unit.save(update_fields=["status", "row_version", "updated_at"])
    # COMMIT → lock озод
```

Request-и дуюми ҳамзамон дар `select_for_update()` **мунтазир** мемонад то commit-и аввал; баъд `unit.status == held`-ро мебинад → `409 UNIT_NOT_AVAILABLE`. Double-booking ғайриимкон.

**Payment / ledger:** ҳамин намуна — Contract-и волидро `FOR UPDATE` мегирем, тавозун/scheduleро месанҷем, payment-и immutable ledger илова мекунем → [../DECISIONS.md](../DECISIONS.md) (Money=Decimal, immutable ledger).

**Rationale:** check-then-act (санҷиши stock → сохтани booking) бояд атомӣ бошад; optimistic version барои invariant-и cross-row кофӣ нест.
**Trade-off:** lock = каме мунтазирӣ, хатари deadlock агар тартиби lock якхела набошад.
**Risk:** deadlock, lock-hold-и дароз. Кам кардан: доимо lock-ро бо тартиби собит (Unit → Booking → Payment), транзаксияи кӯтоҳ, `NOWAIT`/`SKIP LOCKED` дар ҷои мувофиқ, timeout.
**Alternative рад шуд:** application-level distributed lock (Redis) — иловагӣ ва камтар боэътимод аз Postgres row lock барои маълумоти ҳамон DB.

## 7. Хатти охирини муҳофизат — DB constraint

Ҳатто бо lock, инвариантҳои critical бояд дар DB-level низ кафолат дошта бошанд:
- `UNIQUE partial index`: як Unit танҳо **як** booking-и фаъол дошта бошад:
  ```sql
  CREATE UNIQUE INDEX uq_active_booking
    ON booking (unit_id)
    WHERE status IN ('held', 'confirmed');
  ```
- Ин защита-и "belt and suspenders" аст: агар lock logic bug дошта бошад, DB `IntegrityError` медиҳад → `409`. → [../05-data/invariants.md](../05-data/invariants.md)

## 8. Workflow — Optimistic (диаграмма)
```
GET resource → ETag "N"
client edit
PUT/PATCH If-Match "N"
  server WHERE row_version=N
    rows=1 → 200, ETag "N+1"
    rows=0 → 412 STALE_VERSION
      client: GET дубора → merge → retry бо ETag-и нав
```

## 9. Workflow — Pessimistic (диаграмма)
```
POST /bookings (unit u)
BEGIN
  SELECT unit FOR UPDATE           ← request-и B ин ҷо мунтазир
  IF status != available → 409 (ROLLBACK)
  INSERT booking(held); UPDATE unit(held, version+1)
COMMIT                             ← lock озод, B идома → status=held → 409
```

## 10. Кодҳои хато (409 Conflict ва ҳамгинон)

Ҳама тибқи → [./errors.md](./errors.md).

| Ҳолат | HTTP | `error.code` |
|---|---|---|
| Optimistic version mismatch | `412 Precondition Failed` | `STALE_VERSION` |
| `If-Match` дар resource-и муҳофизатшуда нест | `428 Precondition Required` | `PRECONDITION_REQUIRED` |
| Unit дигар available нест (double-booking guard) | `409 Conflict` | `UNIT_NOT_AVAILABLE` |
| Booking hold-и фаъол мавҷуд (UNIQUE) | `409 Conflict` | `BOOKING_ALREADY_EXISTS` |
| Payment аз тавозуни schedule зиёд | `409 Conflict` | `PAYMENT_EXCEEDS_BALANCE` |
| Resource lock-шуда, `NOWAIT` fail | `423 Locked` | `RESOURCE_LOCKED` |
| Deadlock detected (Postgres 40P01) | `409 Conflict` | `CONCURRENCY_CONFLICT` (retry-safe) |

**Response намунавӣ (`412`):**
```json
{
  "error": {
    "code": "STALE_VERSION",
    "message": "Resource аз замони хондани шумо тағйир ёфт. Дубора бор кунед.",
    "details": { "your_version": 7, "current_version": 9 },
    "request_id": "req_01J..."
  }
}
```

## 11. Retry (стратегия)

| Хато | Client бояд чӣ кунад |
|---|---|
| `412 STALE_VERSION` | `GET` дубора → тағйиротро аз нав татбиқ/merge → `PUT` бо ETag-и нав. **Auto-retry бе merge не** (хатари lost data). |
| `409 UNIT_NOT_AVAILABLE` | Retry-и худкор **фоида надорад** — Unit гирифта шуд. UI: "объект банд шуд", рӯйхатро refresh. |
| `409 CONCURRENCY_CONFLICT` (deadlock/serialization) | **Retry-safe** — exponential backoff, ≤ 3 бор. Бо ҳамон `Idempotency-Key` (→ [./idempotency.md](./idempotency.md)) то дубликат нашавад. |
| `423 RESOURCE_LOCKED` | Backoff кӯтоҳ + retry. |

**Муҳим:** retry-и booking/payment **ҳатман** бо `Idempotency-Key` — то retry дубликат насозад. Ин ду механизм якҷоя кор мекунанд.

## 12. Race scenarios (сенарияҳои воқеӣ)

| Сенария | Ҳифз | Натиҷа |
|---|---|---|
| Ду фурӯшанда як Unit-ро ҳамзамон book | `SELECT FOR UPDATE` + UNIQUE partial index | Яке `201 held`, дигаре `409 UNIT_NOT_AVAILABLE` |
| Ду edit-и pricing ҳамзамон | `row_version`/`If-Match` | Яке `200`, дигаре `412 STALE_VERSION` |
| Booking hold expire ↔ фурӯшандаи дуюм | Celery Beat hold-ро `expired` → Unit `available`; фурӯшандаи дуюм баъд lock мегирад | Бе double-booking |
| Payment ду бор аз retry | `Idempotency-Key` (не concurrency) | Дуюм replay → [./idempotency.md](./idempotency.md) |
| Ду payment-и фарқ ба як contract ҳамзамон, тавозун танг | Contract `FOR UPDATE` + balance check дарун lock | Яке OK, дигаре `409 PAYMENT_EXCEEDS_BALANCE` |
| Discount approval ↔ booking convert ҳамзамон | Booking `FOR UPDATE`, status check | Тартиби собит, mismatch → `409` |

## 13. Edge cases / Failure

| Ҳолат | Рафтор |
|---|---|
| Lock-hold дароз (транзаксияи суст) | `statement_timeout` (масалан 5с) → транзаксия abort → `409 CONCURRENCY_CONFLICT`, retry |
| Deadlock (тартиби lock вайрон) | Postgres яке abort → `409` retry-safe. Пешгирӣ: тартиби собити lock |
| Client `If-Match` намефиристад | `428` барои муҳофизатшуда; барои дигар — сервер қабул, вале хатари lost update ба зиммаи client |
| `row_version` overflow | integer калон; амалан хатар нест |
| Hold expire дар лаҳзаи convert-to-contract | Convert `FOR UPDATE` + `status==held && not expired` санҷад; вагарна `409 HOLD_EXPIRED` |

## 14. Security

- Ҳар query бо `company_id` scope (TenantScopedManager) — lock/version-и cross-tenant дастрас нест → [../08-security/threat-model.md](../08-security/threat-model.md).
- `error.details.current_version` танҳо version-и рақамӣ фош мекунад, на маълумоти ҳассос.
- DoS тавассути lock-hold-и қасдан: `statement_timeout` + транзаксияи кӯтоҳ.

## 15. Audit

Ҳар update-и муваффақ `row_version`-и кӯҳна→нав ва тағйиротро дар `audit_log` (`old`/`new`) сабт мекунад. Бархӯрди `409/412` ҳамчун event-и `conflict` бо `request_id` қайд мешавад → [../GLOSSARY.md](../GLOSSARY.md).

## 16. Performance

- Optimistic: бе lock → throughput баланд барои edit-и оддӣ.
- Pessimistic: lock танҳо рӯи як row-и Unit/Contract, кӯтоҳ (< дафъа-и мушаххас); хондани дигарон (MVCC) банд намешавад.
- `SKIP LOCKED` барои queue-и booking-и batch (масалан auto-assign) агар лозим.
- Index рӯи `(company_id, status)` барои санҷиши stock.

## 17. Testing

- Concurrent booking (2 thread, як Unit) → маҳз як `held`.
- Concurrent PATCH бо ҳамон ETag → яке `200`, дигаре `412`.
- Deadlock reproduction → `409` retry-safe.
- Hold expire race → бе double-booking.
- UNIQUE index → дубликати booking `IntegrityError → 409`.
- `statement_timeout` → lock-hold-и дароз abort.

## 18. Risks (rationale/trade-off/risk/alternative)

**Қарор: hybrid — optimistic барои edit, pessimistic барои stock/money.**
- **Rationale:** аксари edit кам-бархӯрд (optimistic тез); booking/payment critical ва бархӯрди воқеӣ доранд (pessimistic дуруст).
- **Trade-off:** ду механизм = мураккабии бештари client (ETag + Idempotency-Key).
- **Risk:** deadlock, developer optimistic-ро дар ҷои pessimistic истифода барад. Кам кардан: тартиби собити lock, review-и endpoint-ҳои critical, DB constraint ҳамчун backstop.
- **Alternative рад шуд:** ҳама pessimistic — throughput паст, deadlock зиёд; ҳама optimistic — double-booking-ро санҷиши атомӣ надорад.

## 19. Open questions

- OQ-CONC-1: hold TTL чанд дақиқа/соат? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- OQ-CONC-2: оё serializable isolation барои payment ба ҷои `FOR UPDATE`? Trade-off-и retry rate.
- OQ-CONC-3: booking queue бо `SKIP LOCKED` барои auto-assign лозим аст?

## 20. Assumptions & Acceptance

**Assumptions** → [../ASSUMPTIONS.md](../ASSUMPTIONS.md):
- **A-CONC-1:** `row_version` дар ҳама jadval-и mutable-и MVP мавҷуд.
- **A-CONC-2:** default isolation `READ COMMITTED`; critical section-ҳо ба `FOR UPDATE` такя мекунанд, на serializable.
- **A-CONC-3:** client SDK `ETag`→`If-Match`-ро худкор идора мекунад.

**Acceptance criteria:**
- [ ] Ду booking-и ҳамзамон рӯи як Unit → маҳз яке муваффақ, дигаре `409 UNIT_NOT_AVAILABLE`.
- [ ] Optimistic update бо version-и кӯҳна → `412 STALE_VERSION` бо `current_version`.
- [ ] UNIQUE partial index double-active-booking-ро дар DB-level банд мекунад.
- [ ] Booking/payment retry бо `Idempotency-Key` дубликат намесозад.
- [ ] Deadlock → `409` retry-safe, транзаксия тоза rollback.
- [ ] Ҳама lock/version query бо `company_id` scope.

---
Марбут: [./idempotency.md](./idempotency.md) · [./errors.md](./errors.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../DECISIONS.md](../DECISIONS.md)
