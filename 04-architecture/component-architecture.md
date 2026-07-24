# Component Architecture — Layering дохили Django app (внутренняя архитектура домен-апп)

> Ин ҳуҷҷат **сохтори дохилии як домен (Django app)**-ро дар BuildHub Core
> (Phase 1 / MVP) муайян мекунад: кадом қабатҳо (layers) вуҷуд доранд, ҳар қабат
> чӣ кор мекунад, кӣ ба кӣ вобаста шуда метавонад (dependency rule) ва чӣ тавр
> ин сохтор **тестшавандагӣ (testability)**-ро таъмин мекунад.
>
> Ин **component-level** аст. Сатҳи болотар — тақсими система ба доменҳо,
> Modular Monolith ва cross-domain communication — дар
> [`./system-architecture.md`](./system-context.md) ва
> [`./event-architecture.md`](./event-architecture.md) тавсиф мешавад.
>
> Истилоҳот: [`../GLOSSARY.md`](../GLOSSARY.md) ·
> Қарорҳо: [`../DECISIONS.md`](../DECISIONS.md) ·
> Assumptions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) ·
> Open Questions: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

---

## 1. Purpose (Ҳадаф)

Ҳадафи ин ҳуҷҷат — муайян кардани **як шаблони ягона (single canonical pattern)**
барои сохтори дохилии ҳар домен-апп, то ки:

- Ҳар як разработчик донад **логикаро дар кадом файл гузорад** (view? service?
  selector? model?), бидуни баҳс дар ҳар PR.
- **Business logic** дар як ҷои муайян ҷамъ шавад (services), на дар views ё
  models пароканда (fat-view / fat-model антипаттернҳо манъ).
- **Read (query)** ва **write (command)** ҷудо бошанд, то query-ҳо оптимизатсия
  ва тест карда шаванд.
- Вобастагиҳо (dependencies) **як-самта (unidirectional)** бошанд — қабати поён
  ба қабати боло вобаста нашавад.
- Ҳар қабат **алоҳида тест** карда шавад (unit vs integration).

Ин шаблон барои **ҳамаи 24 домен** якхела аст (ниг.
[`../02-product/modules.md`](../02-product/modules.md)) — CRM, Properties,
Bookings, Contracts, Payments ва ғ.

---

## 2. Scope (Доира)

### Дар доира (In scope)
- Қабатҳои дохили як домен-апп: **api → services → selectors → models**, плюс
  **events**, **tasks**, **permissions**, **admin**, **apps.py**.
- Ҷойгиршавии файлҳо (file/folder layout) дар як домен.
- Dependency rule **дохили** домен (кӣ ба кӣ import карда метавонад).
- Нақши services (write/command) ва selectors (read/query).
- Ҳамкорӣ бо common, events/tasks, DRF.
- Testability: кадом қабатро чӣ тавр тест мекунем.

### Берун аз доира (Out of scope)
- **Cross-domain** wiring, domain events bus, dependency rule **байни** доменҳо
  → [`./system-architecture.md`](./system-context.md),
  [`./event-architecture.md`](./event-architecture.md).
- Multi-tenancy middleware ва `TenantScopedManager` детал →
  [`./system-architecture.md`](./system-context.md) +
  [`../05-data/`](../05-data/).
- API contract (envelope, pagination, errors) →
  [`../06-api/`](../06-api/).
- Async infra (Celery/Beat/Channels деплой) →
  [`../10-infrastructure/`](../10-infrastructure/).

---

## 3. Actors (Иштироккунандагон)

Ин ҳуҷҷат «actor»-и корбарӣ надорад — истеъмолкунандагонаш **разработчикон**-анд:

| Actor | Истифода |
|---|---|
| Backend developer | Логикаи навро дар қабати дуруст менависад. |
| Reviewer (PR) | Мутобиқати layering ва dependency rule-ро месанҷад. |
| QA / test author | Медонад кадом қабатро unit, кадомро integration тест кунад. |
| Architect | Тағйири шаблонро тавассути ADR идора мекунад. |

---

## 4. Definitions (Таърифҳо)

Ниг. [`../GLOSSARY.md`](../GLOSSARY.md). Дар ин ҷо мафҳумҳои калидии қабатҳо:

- **Layer (қабат)** — гурӯҳи файлҳо бо як масъулияти муайян ва қоидаи вобастагии
  сахт.
- **Service (сервис / команда, «команда-запись»)** — функцияи ягонаи **навиштан
  (write/mutation)**: як use-case-и бизнесро иҷро мекунад, транзаксия, invariant,
  audit ва event-ро идора мекунад.
- **Selector (селектор / запрос, «чтение»)** — функцияи ягонаи **хондан
  (read/query)**: `QuerySet` ё DTO бармегардонад, side-effect надорад.
- **Model (модел)** — Django ORM model + manager: сохтори дода ва инвариантҳои
  сатҳи майдон (field-level).
- **API layer** — DRF views + serializers: HTTP↔Python табдил, validation-и
  input, permission enforcement, серилизатсияи output.
- **Domain event** — далели рухдодаи гузашта (`booking.created`), ки services
  нашр мекунад; ниг. [`./event-architecture.md`](./event-architecture.md).
- **Task** — коре ки ба таври **async** тавассути Celery иҷро мешавад.
- **DTO (data transfer object)** — сохтори оддии доим (dataclass) барои интиқоли
  дода байни қабатҳо бидуни фош кардани ORM.
- **Dependency rule** — қоидаи «кӣ ба кӣ import карда метавонад» — сахт ва
  як-самта.

---

## 5. Business rules (Қоидаҳои қабатбандӣ)

Инҳо **қоидаҳои меъморӣ**-анд (на бизнес-домен); риояашон дар review ҳатмист.

### 5.1. Панҷ қабат + ду замима

```
        ┌──────────────────────────────────────────────┐
  HTTP  │  api/        views.py · serializers.py · urls │  ← DRF, HTTP-only
        └───────────────┬──────────────────────────────┘
                        │ вызывает (calls)
        ┌───────────────▼───────────┐   ┌──────────────────┐
 WRITE  │  services.py  (commands)  │   │  selectors.py    │ READ
        │  транзаксия, invariant,   │   │  queries, no side│
        │  audit, event, task       │   │  effect          │
        └───────┬───────────────────┘   └────────┬─────────┘
                │                                  │
        ┌───────▼──────────────────────────────────▼───────┐
  DATA  │  models.py · managers.py  (ORM, field invariants) │
        └───────────────────────────────────────────────────┘

  Замимаҳо (cross-cutting доохили домен):
    events.py   — эълони event-ҳо (эмиссия аз services)
    tasks.py    — Celery async (даъват аз services)
    permissions.py — DRF permission classes / policy
    selectors ↔ services ҳарду ба models дастрасӣ доранд
```

**QOIDA (R1) — Direction of dependency (самти вобастагӣ):**
Import танҳо **аз боло ба поён** иҷозат аст:
`api → services → selectors → models`.
Қабати поён **ҳеҷ гоҳ** қабати болоро import намекунад
(models → services МАНЪ, services → api МАНЪ).

**QOIDA (R2) — Business logic фақат дар services.**
Views ва models логикаи бизнес (шартҳо, ҳисоб, transition, side-effect)
надоранд. View = «тарҷумон»-и HTTP; model = «сохтори дода».

**QOIDA (R3) — Ҳама write тавассути service.**
Ҳеҷ view ба таври мустақим `Model.objects.create/update/delete` ё
`instance.save()` даъват намекунад. Танҳо service.

**QOIDA (R4) — Ҳама non-trivial read тавассути selector.**
Query-и мураккаб (join, filter, aggregate, tenant-scope) дар selector; view
натиҷаро мегирад ва серилизатсия мекунад.

**QOIDA (R5) — Selector side-effect надорад.**
Selector навиштан, event, task ё mutation намекунад — фақат мехонад.

**QOIDA (R6) — Service транзаксиониро идора мекунад.**
Ҳар service ки >1 навиштан дорад, `transaction.atomic()` истифода мебарад;
audit ва domain event **дохили ҳамон транзаксия** сабт мешаванд (outbox), ниг.
[`./event-architecture.md`](./event-architecture.md).

**QOIDA (R7) — Serializer логикаи навиштан надорад.**
`serializer.save()`-и стандартии DRF барои write истифода **намешавад**;
serializer танҳо **validate + shape** мекунад, баъд view service-ро даъват
мекунад бо `serializer.validated_data`.

**QOIDA (R8) — Cross-domain фақат аз services.**
Даъвати домени дигар (тавассути service layer-и он ё domain event) танҳо аз
`services.py` иҷозат аст, на аз view/selector/model. Detail:
[`./system-architecture.md`](./system-context.md).

### 5.2. Ҷадвали масъулият (responsibility matrix)

| Масъулият | api | services | selectors | models | events | tasks |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| HTTP parse / serialize | ✅ | — | — | — | — | — |
| Input validation (shape) | ✅ | — | — | — | — | — |
| Business validation (rules) | — | ✅ | — | ⚠️¹ | — | — |
| Write / mutation | — | ✅ | ❌ | — | — | ⚠️² |
| Transaction control | — | ✅ | — | — | — | — |
| Query (read) | — | ⚠️³ | ✅ | — | — | — |
| Emit domain event | — | ✅ | ❌ | — | (декл.) | — |
| Enqueue Celery task | — | ✅ | ❌ | — | — | — |
| Audit log write | — | ✅ | — | — | — | — |
| Permission check | ✅ | ⚠️⁴ | — | — | — | — |
| Tenant scoping | ⚠️⁵ | — | ✅ | ✅ | — | ✅ |

¹ Model танҳо **field/row-level invariant** (`clean()`, DB constraint,
`CheckConstraint`) — на use-case logic.
² Task одатан service-и дигарро даъват мекунад; худаш логика такрор намекунад.
³ Service метавонад selector-ро **даъват кунад** (барои хондани ҳолати ҷорӣ),
вале query-и мураккабро худаш нанависад.
⁴ Object-level policy метавонад дар service такрор санҷида шавад (defense in
depth); enforcement-и асосӣ дар api.
⁵ Tenant scope дар model manager ва middleware таъмин мешавад
([`./system-architecture.md`](./system-context.md)); api фақат
`request.company`-ро мегузаронад.

---

## 6. Data model / File layout (Сохтори файлҳо)

Ҳар домен **як Django app** аст. Layout-и стандартӣ (мисол: `bookings`):

```
bookings/
├── __init__.py
├── apps.py               # AppConfig; ready(): реҷистри signal/event handlers
├── models.py             # ORM models + inline field invariants
├── managers.py           # TenantScopedManager + custom querysets
├── selectors.py          # READ: функсияҳои query (no side-effect)
├── services.py           # WRITE: функсияҳои command (transaction+event+audit)
├── events.py             # эълони event-ҳо (payload dataclass, ном)
├── tasks.py              # Celery tasks (async)
├── permissions.py        # DRF permission / policy classes
├── constants.py          # enums, choices, статусҳо
├── exceptions.py         # domain-specific exceptions (DomainError зернамуд)
├── admin.py              # Django admin (танҳо super-admin/debug)
├── api/
│   ├── __init__.py
│   ├── urls.py           # router → /api/v1/bookings/...
│   ├── views.py          # DRF ViewSet/APIView (thin)
│   ├── serializers.py    # input/output serializers
│   └── filters.py        # django-filter FilterSet
├── migrations/
└── tests/
    ├── test_services.py      # unit-ish, бо DB
    ├── test_selectors.py     # query correctness + tenant isolation
    ├── test_api.py           # HTTP-level (permission, envelope, status)
    ├── test_events.py        # эмиссияи event
    └── factories.py          # factory_boy
```

> **Assumption A-CA-1:** барои доменҳои калон `services.py`/`selectors.py`
> метавонанд ба пакет табдил шаванд (`services/booking_create.py`, …) вале
> import-и берунӣ ҳамоно `from bookings import services` мемонад (public API-и
> модул). Тасдиқ дар [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

### 6.1. Мисоли қабатҳо (Booking create — кӯтоҳ, барои фаҳмонидан)

**model** — сохтор + инвариантҳои сатҳи майдон:

```python
# bookings/models.py
class Booking(models.Model):
    company = models.ForeignKey("companies.Company", on_delete=models.PROTECT)
    unit = models.ForeignKey("properties.Unit", on_delete=models.PROTECT)
    status = models.CharField(max_length=20, choices=BookingStatus.choices)
    row_version = models.PositiveIntegerField(default=0)   # optimistic lock
    price = MoneyField(...)  # Decimal, currency-aware
    objects = TenantScopedManager()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["unit"], condition=Q(status="ACTIVE"),
                name="uniq_active_booking_per_unit",   # инвариант дар DB
            ),
        ]
```

**selector** — фақат хондан:

```python
# bookings/selectors.py
def unit_has_active_booking(*, company_id, unit_id) -> bool:
    return Booking.objects.filter(
        company_id=company_id, unit_id=unit_id, status="ACTIVE"
    ).exists()
```

**service** — команда, транзаксия, invariant, event, audit:

```python
# bookings/services.py
@transaction.atomic
def create_booking(*, actor, company_id, unit_id, price, reason=""):
    unit = (properties_selectors            # cross-domain READ (иҷозат)
            .get_unit_for_update(company_id=company_id, unit_id=unit_id))
    if unit.status != "AVAILABLE":
        raise UnitNotAvailable(unit_id)     # exceptions.py → 409 envelope
    booking = Booking.objects.create(
        company_id=company_id, unit_id=unit_id,
        price=price, status="ACTIVE",
    )
    audit.record(actor=actor, action="booking.create", entity=booking, reason=reason)
    events.emit(BookingCreated(booking_id=booking.id, company_id=company_id))
    return booking
```

**api/view** — thin, HTTP-only:

```python
# bookings/api/views.py
def create(self, request):
    ser = BookingCreateSerializer(data=request.data)
    ser.is_valid(raise_exception=True)                # shape validation
    booking = services.create_booking(                # логика → service
        actor=request.user, company_id=request.company.id,
        **ser.validated_data,
    )
    return Response(BookingReadSerializer(booking).data, status=201)
```

> Ин **pseudocode-и фаҳмондадиҳанда** аст, на коди production. Idempotency-Key,
> `SELECT FOR UPDATE` ва envelope-и пурра дар [`../06-api/`](../06-api/) ва
> [`./bookings.md`](../03-domains/bookings.md).

---

## 7. Workflow (Ҷараёни дархост дар қабатҳо)

### 7.1. Write request (мутатсия)

```
HTTP POST /api/v1/bookings/
  → middleware: auth (JWT) + tenant resolve (request.company)
  → view.create()
      → serializer.is_valid()          # shape/type validation
      → services.create_booking(...)   # ← марзи логика
          ├─ transaction.atomic() BEGIN
          ├─ selector: ҳолати ҷорӣ хонда мешавад (SELECT FOR UPDATE)
          ├─ invariant санҷида мешавад → agar вайрон: raise DomainError
          ├─ Model.objects.create / .save()
          ├─ audit.record(...)
          ├─ events.emit(...)          # outbox дохили транзаксия
          └─ COMMIT
      → serializer(output).data
  → Response (envelope, 201)
  → пас аз commit: outbox → event bus → tasks.py (async handlers)
```

### 7.2. Read request (запрос)

```
HTTP GET /api/v1/bookings/?status=active
  → middleware: auth + tenant
  → view.list()
      → filters.FilterSet (django-filter)
      → selectors.list_bookings(company_id=..., filters=...)  # tenant-scoped QuerySet
      → pagination
      → serializer(output, many=True)
  → Response (envelope + page meta)
```

### 7.3. Async (task)

```
events.emit(BookingCreated)  → пас аз commit → handler (apps.ready реҷистр)
  → tasks.send_booking_notification.delay(booking_id)
      → Celery worker
      → services/selectors-и домени notifications даъват мешавад
```

Ниг. [`./event-architecture.md`](./event-architecture.md) барои outbox,
at-least-once ва idempotent handler.

---

## 8. Permissions (Иҷозатҳо дар қабатҳо)

- **Enforcement-и асосӣ:** `api/permissions.py` (DRF permission class) — пеш аз
  расидан ба service. Permission format `"domain.action"` (мас.
  `booking.create`), ниг. [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
- **Scope (company/branch/project/own):** дар permission class + selector
  (tenant/branch filter). Selector ҳамеша `company_id`-ро талаб мекунад — ҳеҷ
  query бе tenant scope набояд иҷро шавад.
- **Defense in depth:** service метавонад инвариантҳои critical-ро (мас. «фақат
  owner reassign мекунад») дубора санҷад — ба permission class-и HTTP такя
  накарда.
- Roles: [`../02-product/user-roles.md`](../02-product/user-roles.md).

---

## 9. API (Ҳамкории қабат бо API)

- Views **thin**-анд: parse → validate → даъвати service/selector → serialize.
  Ягон `if`-и бизнес дар view набояд бошад.
- Serializers ду навъ: `...CreateSerializer` (input, `validated_data` барои
  service) ва `...ReadSerializer` (output). Ниг. QOIDA R7.
- Error: service `DomainError`-и зернамуд мепартояд; exception handler-и умумӣ
  онро ба **error envelope**-и ягона табдил мекунад
  ([`../06-api/errors.md`](../06-api/errors.md)) — view `try/except` намекунад.
- Endpoint catalog: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).

---

## 10. Events (Эмиссия аз қабат)

- **Танҳо `services.py` event эмит мекунад** (QOIDA R6/R8). Selector/view/model
  ҳеҷ гоҳ.
- `events.py` payload-ро (dataclass) ва номи event-ро **эълон** мекунад; эмиссия
  дар service.
- Эмиссия **дохили транзаксия** (outbox pattern) — то consistency.
- Handler-ҳо дар `apps.py::ready()` реҷистр мешаванд ва **пас аз commit** иҷро
  мешаванд (одатан тавассути `tasks.py`).
- Ном/каталог: [`./event-architecture.md`](./event-architecture.md),
  realtime: [`../06-api/websocket-events.md`](../06-api/websocket-events.md).

---

## 11. Validation (Тақсими validation байни қабатҳо)

| Навъи validation | Ҷой | Мисол |
|---|---|---|
| Type / format / required | **serializer** (api) | `price` рақам, `unit_id` UUID |
| Field invariant | **model** (`clean`, DB constraint) | `price >= 0`, unique active booking |
| Business rule / use-case | **service** | «unit бояд AVAILABLE бошад» |
| Cross-entity consistency | **service** (+ selector read) | «дар ин project discount limit» |
| Tenant isolation | **manager/selector** | ҳама query бо `company_id` |

QOIDA: business validation-ро дар serializer **такрор накунед** — сарчашмаи
ягона service аст. Serializer факат shape-ро месанҷад.

---

## 12. Edge cases (Ҳолатҳои сарҳадӣ)

- **Read дар доираи write:** service барои гирифтани ҳолати ҷорӣ selector-ро
  даъват мекунад — ин иҷозат аст (services → selectors, R1). Аммо selector набояд
  худ навиштан кунад.
- **Selector-и вазнин дар list:** `select_related`/`prefetch_related` дар
  selector, на дар view/serializer — то N+1 пешгирӣ шавад.
- **Service ки service-и ҳамон домен даъват мекунад:** иҷозат, вале
  транзаксияро тақсим накунед — inner service бояд бе `atomic`-и мустақил кор
  кунад ё `savepoint` истифода барад.
- **Circular import:** agar services↔selectors бо typing печида шаванд —
  `from __future__ import annotations` + import-и дохили функсия.
- **Fat serializer:** agar serializer `.create()`/`.update()` дошта бошад — ин
  вайронии R7; ба service кӯчонед.
- **Model method бо side-effect:** `booking.cancel()` ки email мефиристад —
  манъ; логика ба `services.cancel_booking` меравад.

---

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Рафтор | Қабат |
|---|---|---|
| Invariant вайрон (unit банд) | `raise DomainError` → 409 envelope, rollback | services |
| Optimistic lock conflict (`row_version`) | `raise Conflict` → 409, retry ба зимаи client | services |
| DB constraint зада мешавад | транзаксия rollback; ба envelope табдил | models→services |
| Task нокомӣ (Celery) | retry бо backoff; идемпотент; DLQ | tasks |
| Event handler нокомӣ | at-least-once; handler идемпотент бошад | events/tasks |
| Cross-domain service нокомӣ | outer transaction rollback ё saga; ниг. system-arch | services |

Detail: [`./event-architecture.md`](./event-architecture.md),
[`../06-api/errors.md`](../06-api/errors.md).

---

## 14. Security (Амният дар қабатҳо)

- **Tenant isolation** дар model manager + selector — cross-tenant query
  = CRITICAL (ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md)).
  Selector бе `company_id` набояд навишта шавад; тести махсус
  (`test_selectors.py`) исботи isolation.
- **AuthZ пеш аз амал:** permission дар api, дубора инвариант дар service.
  Барои файл — signed URL танҳо пас аз authorization дар service
  ([`../DECISIONS.md`](../DECISIONS.md)).
- **Audit** аз service (append-only) — actor, company, action, entity, old/new,
  reason, request_id.
- **Money** Decimal, тавассути service; correction = reversal (сторно), на
  update.

---

## 15. Audit (Сабти тағйирот)

- `audit.record(...)` **танҳо дар services** даъват мешавад — дар як транзаксия
  бо мутатсия.
- Selector/view audit намекунад (read audit, agar лозим, алоҳида — Open
  Question).
- Формат ва сатҳи умумӣ: [`../08-security/`](../08-security/) +
  [`../DECISIONS.md`](../DECISIONS.md).

---

## 16. Performance (Иҷроиш)

- Query-optimization (`select_related`, `only`, `annotate`) **дар selector**
  ҷамъ — то дар як ҷо профил ва кэш карда шавад.
- Service набояд query-и вазнинро дубора нависад — selector-ро истифода барад
  (кэш ва оптимизатсия дар як ҷо).
- Pagination ҳатмист барои list selector-ҳо ([`../06-api/`](../06-api/)).
- Кори вазнин/дароз → `tasks.py` (async), на дар request cycle.
- N+1 санҷиш дар `test_api.py` бо `assertNumQueries`.

---

## 17. Testing (Тестшавандагӣ — ядрои ин ҳуҷҷат)

Ҷудошавии қабатҳо **бевосита** сатҳҳои тестро муайян мекунад:

| Қабат | Навъи тест | Чӣ санҷида мешавад | Инструмент |
|---|---|---|---|
| **services** | «unit-ish» (бо DB) | use-case logic, invariant, event эмит шуд, audit сабт шуд, транзаксия rollback | pytest-django, factory_boy |
| **selectors** | query test | дурустии натиҷа, **tenant isolation**, N+1, filter | pytest-django, `assertNumQueries` |
| **models** | unit | field invariant, DB constraint, `clean()` | pytest-django |
| **api/views** | integration (HTTP) | permission, status code, envelope, pagination, serializer | DRF `APIClient` |
| **serializers** | unit | shape validation, output shape | pytest |
| **events/tasks** | integration | эмиссия, идемпотентӣ, retry | pytest + celery eager |

Принсипҳои асосӣ, ки аз layering бармеоянд:

- **Service тестшаванда аст, зеро HTTP надорад** — онро мустақим бо
  `validated_data`-и тайёр даъват мекунӣ, бе `APIClient`. Тезтар ва равшантар.
- **Selector тестшаванда аст, зеро side-effect надорад** — вуруд→баромад, бе
  mock. **Тести tenant isolation** дар ин ҷо ҳатмист (ду company, санҷиш ки
  A додаи B-ро намебинад).
- **View тест «lohka»-ст** — зеро логика дар service тест шуд, view танҳо wiring
  (permission + status + envelope)-ро месанҷад, на такрори business rules.
- **Cross-domain** ба воситаи service **mock/fake** мешавад (service-и домени
  дигарро иваз мекунӣ) — тест дар марз мемонад.
- **Event эмиссия** тест мешавад бо ҷамъкунандаи event (test collector) —
  service `BookingCreated`-ро эмит кард ё не.

> **Assumption A-CA-2:** coverage-и ҳадафӣ — services ≥ 90%, selectors ≥ 85%,
> api smoke барои ҳар endpoint. Тасдиқ дар [`../11-quality/`](../11-quality/).

Санҷиши **dependency rule** худкор: import-linter (contract:
`api → services → selectors → models`, forbidden reverse) дар CI —
[`../11-quality/`](../11-quality/) / [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

---

## 18. Risks & Decisions (Хатарҳо ва қарорҳо)

Ҳар қарор бо **rationale / trade-off / risk / alternative**.

### D-CA-1 — Services + Selectors ҷудо (command/query separation)
- **Rationale:** business logic дар як ҷо (service), read оптимизатсия ва тест
  дар ҷои дигар (selector); fat-model/fat-view пешгирӣ.
- **Trade-off:** файлҳо ва boilerplate бештар; барои CRUD-и оддӣ каме зиёдатӣ.
- **Risk:** developer логикаро ба view/serializer «лағжонда» метавонад →
  бо review + import-linter + шаблон коҳиш меёбад.
- **Alternative:** (а) fat model («fat models, thin views») — рад шуд, зеро
  cross-domain ва транзаксия дар model ифлос мешавад; (б) Service objects-и
  синфӣ (class-based) — рад шуд ба фоидаи функсияҳои содда (тестшавандатар,
  камтар ҳолат).

### D-CA-2 — Функсияҳо, на классҳо барои service/selector
- **Rationale:** функсия stateless, тест осон, mock кам.
- **Trade-off:** «объектӣ» набудан барои баъзе развотчикон нооддӣ.
- **Risk:** параметрҳои зиёд → бо keyword-only (`*`) ва DTO ҳал.
- **Alternative:** Django «Service layer»-и синфӣ — мураккабии зиёдатӣ.

### D-CA-3 — DRF serializer.save() истифода намешавад барои write
- **Rationale:** ягона сарчашмаи write = service (audit/event/transaction як ҷо).
- **Trade-off:** аз «магияи» DRF даст мекашем; каме коди дастӣ бештар.
- **Risk:** такрори validation байни serializer ва service → сарҳад аниқ:
  serializer=shape, service=business.
- **Alternative:** ModelSerializer-и стандартӣ — рад, зеро логика ба serializer
  лағжида, audit/event гум мешавад.

### D-CA-4 — Layout якхела барои ҳамаи доменҳо
- **Rationale:** пешбинишавандагӣ; развотчик дар ҳар домен зуд ориентатсия.
- **Trade-off:** барои домени хеле хурд каме зиёдатӣ (мас. domate бе event).
- **Risk:** —; файлҳои холӣ иҷозатанд.
- **Alternative:** layout-и озод — рад, баҳси беохир дар review.

### Хатарҳои умумӣ
- **R-CA-1:** Import-linter конфигуратсия нашавад → dependency rule фақат «дар
  коғаз». Митигатсия: CI gate ҳатмӣ.
- **R-CA-2:** Selector-и бе `company_id` → tenant leak. Митигатсия:
  `TenantScopedManager` default + тести isolation + review checklist.

---

## 19. Open questions (Саволҳои кушода)

Ниг. [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md):

- **OQ-CA-1:** `services.py`/`selectors.py` як файл ё пакет (сар аз кадом андоза
  тақсим кунем)?
- **OQ-CA-2:** Оё DTO (dataclass) байни selector→api ҳатмист ё `QuerySet`
  мустақим ба serializer иҷозат аст?
- **OQ-CA-3:** Read-audit (кӣ чиро дид) дар кадом доменҳо лозим?
- **OQ-CA-4:** import-linter contracts дақиқ (layered + independence) — версияи
  ниҳоӣ дар [`../11-quality/`](../11-quality/).
- **OQ-CA-5:** inner-service транзаксия — savepoint ё «no nested atomic»
  конвенсия?

---

## 20. Acceptance criteria (Меъёрҳои қабул)

Ин ҳуҷҷат «қабулшуда» ҳисоб мешавад, agar:

- [ ] Панҷ қабат (api/services/selectors/models) + замимаҳо (events/tasks/
      permissions) аниқ тавсиф шуда, масъулияти ҳар як равшан бошад.
- [ ] Dependency rule (R1–R8) навишта шуда, самти вобастагӣ як-самта бошад.
- [ ] Ҷудошавии command (services) ва query (selectors) исбот бо мисол.
- [ ] File layout-и стандартӣ барои як домен дода шуда.
- [ ] Мисоли pseudocode барои ҳар қабат (model/selector/service/view) мавҷуд.
- [ ] Тақсими validation ва тест барои ҳар қабат ҷадвалбандӣ шуда.
- [ ] Ҳар қарор (D-CA-*) rationale/trade-off/risk/alternative дорад.
- [ ] Ҳама номаълумҳо ҳамчун Assumption/Open Question қайд шуда, на факт.
- [ ] Cross-link бо роҳҳои нисбӣ ба system-architecture, event-architecture,
      06-api, 08-security, 02-product, 11-quality.

---

> **Хулоса:** ҳар домен = Django app бо қабатҳои `api → services → selectors →
> models` (+ events/tasks). Логика дар **services**, хониш дар **selectors**,
> вобастагӣ **як-самта**, ки маҳз ҳамин ҷудошавӣ **тестшавандагӣ** ва риояи
> Modular Monolith-ро таъмин мекунад.
