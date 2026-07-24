# Pagination, Filtering, Sorting & Search — конвенсияи query-и collection

> **Status:** Draft v1 · **Layer:** API (cross-cutting) · **MVP:** Phase 1 (Core)
> **Ин ҳуҷҷат = SOURCE OF TRUTH барои pagination/filter/sort/search-и list endpoint-ҳо.** Ҳар endpoint-и коллексия бояд ин конвенсияро риоя кунад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (страница), (курсор), (фильтр).

**Марбут:** [errors](errors.md) · [endpoint-catalog](endpoint-catalog.md) · [caching](../04-architecture/caching.md) · [search](../04-architecture/search.md) · [invariants](../05-data/invariants.md) · [entity-catalog](../05-data/entity-catalog.md) · [permissions-matrix](../02-product/permissions-matrix.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Ҳамаи endpoint-ҳои `GET`-и коллексия (list) дар `/api/v1/` бояд бо як усули пешбинишаванда:
1. **Pagination** — маҳдуд кардани ҳаҷми response ва гардиш дар натиҷа.
2. **Filtering** — маҳдуд кардани сатрҳо аз рӯи майдонҳо (тавассути `django-filter`).
3. **Sorting** — тартиб (`ordering`).
4. **Search** — ҷустуҷӯи матнии сабук (`q` / `search`).
5. **Limits** — ҳифзи сервер аз query-и вазнин.

**Мақсади асосӣ:** DX-и якхела дар тамоми API + ҳифзи performance (heavy scan-ро пешгирӣ) + мутобиқат бо tenant isolation ва permission scope.

---

## 2. Scope (Доира)

**In scope (MVP):**
- Ду стратегияи pagination: **page-based** (хурд/UI) ва **cursor-based** (коллексияҳои калон/лентаӣ).
- Конвенсияи `django-filter` (FilterSet), operator suffix, filter-и range/enum/date.
- `ordering` (multi-field, `-` барои desc), whitelist-и field.
- Search param `q` (сода) — робита бо [search](../04-architecture/search.md).
- Limit-ҳо: `page_size` max, cursor page size, adjustable.
- Response envelope-и list (page vs cursor) + мисолҳои JSON.

**Out of scope (ин ҳуҷҷат):**
- Full-text/ranked search (Postgres FTS, trigram) → [search](../04-architecture/search.md).
- Error format-и умумӣ → [errors](errors.md) (ин ҷо танҳо чӣ гуна param-и нодуруст → `validation_error`).
- Кэши response → [caching](../04-architecture/caching.md).
- Chessboard-и махсус (grid-и Unit) — layout-и худ дорад, ниг. properties домен.

---

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| **API client** | query param месозад, `next`/`previous` cursor-ро мегирад ва такрор мекунад |
| **DRF pagination class** | envelope-и list месозад (`PageNumberPagination` / `CursorPagination`) |
| **`django-filter` FilterSet** | queryset-ро аз рӯи param филтр мекунад |
| **`OrderingFilter` / `SearchFilter`** | sort ва search |
| **TenantScopedManager** | queryset аллакай ба `company_id` маҳдуд (пеш аз ҳама филтр) |

---

## 4. Definitions
- **Page-based** — `?page=N&page_size=M`; offset-и мантиқӣ, `count`-и умумӣ маълум.
- **Cursor-based** — `?cursor=<opaque>`; token-и рамзгузошташуда, `count` нест, барои коллексияи калон/тағйирёбанда.
- **`ordering`** — рӯйхати field бо вергул; префикси `-` = нузулӣ (descending).
- **`q`** — search term-и сода (icontains аз болои майдонҳои муайян).
- **FilterSet** — синфи `django-filter` ки param → ORM lookup map мекунад.

---

## 5. Pagination — интихоби стратегия

BuildHub ду стратегия дорад; интихоб аз рӯи табиати endpoint (**на** дилхоҳи клиент):

| Меъёр | **Page-based** (хурд) | **Cursor-based** (калон) |
|---|---|---|
| Кай | Collection-и хурд/миёна, UI-и саҳифадор, `count` лозим | Feed/лог, коллексияи калон ё тез-тағйирёбанда |
| Param | `page`, `page_size` | `cursor`, `page_size` |
| `count` | Ҳа (`count`) | Не (гарон) |
| «Ба саҳифаи 5 паридан» | Ҳа | Не (танҳо next/prev) |
| Дурустӣ ҳангоми insert | Метавонад «lshift/дубл» | Устувор (stable) |
| Мисоли endpoint | `GET /units`, `GET /clients`, `GET /projects` | `GET /audit-logs`, `GET /activities`, `GET /notifications`, `GET /payments` |

> **Decision:** Page-based = default барои коллексияҳои маҳдуд бо UI-и саҳифанома; Cursor-based = барои коллексияҳои калон/лентаӣ (audit, activity, notification, payment ledger). **Rationale:** cursor стабил ва арзон дар масштаб (`WHERE (created_at, id) < (…)` + index), page-based UX-и «саҳифаи N» ва `count`-ро медиҳад. **Trade-off:** cursor ба саҳифаи дилхоҳ намепарад ва `count` надорад; page-based дар offset-и калон ва insert ноустувор. **Risk:** offset-и калон (`page=5000`) OFFSET-и вазнин → мо `page_size` ва (Assumption) `max_page` маҳдуд мекунем. **Alternative:** танҳо як стратегия барои ҳама — рад шуд (ё UX ё performance қурбон мешуд).

### 5.1 Page-based — param ва envelope
Param:
- `page` — integer ≥ 1 (default `1`).
- `page_size` — integer, default `25`, **max `100`** (аз ҳад зиёд → clamp ба 100, на хато). → Assumption A-PG-01.

Envelope:
```jsonc
{
  "count": 1342,                    // ҷамъи умумӣ (баъд аз филтр, дар дохили tenant)
  "page": 2,
  "page_size": 25,
  "total_pages": 54,
  "next": "https://api.buildhub.tj/api/v1/units?page=3&page_size=25&status=available",
  "previous": "https://api.buildhub.tj/api/v1/units?page=1&page_size=25&status=available",
  "results": [ { /* ... */ } ]
}
```
Мисоли дархост:
```
GET /api/v1/units?project=UUID&status=available&ordering=-price&page=2&page_size=25
```

### 5.2 Cursor-based — param ва envelope
Param:
- `cursor` — opaque token (base64); клиент онро **parse накунад** — танҳо аз `next`/`previous` бигирад.
- `page_size` — integer, default `50`, **max `200`**. → Assumption A-PG-02.

Envelope (`count` нест):
```jsonc
{
  "next": "https://api.buildhub.tj/api/v1/audit-logs?cursor=cD0yMDI2LTA3LTI0KzE1JTNBMzA...",
  "previous": null,
  "results": [ { /* ... */ } ]
}
```
Мисоли дархост:
```
GET /api/v1/audit-logs?entity_type=unit&created_at__gte=2026-07-01&cursor=cD0yMDI2...
```
- Cursor-ordering бояд аз рӯи field-и **устувор ва index-дор** бошад (default `("-created_at","-id")`) — `id` барои tie-break (дубли `created_at`).

---

## 6. Filtering (`django-filter`)

Ҳар list endpoint FilterSet-и худро дорад — **whitelist** аз майдонҳои филтршаванда (ҳеҷ филтри худсарона). Синтаксис: `?<field>[__<lookup>]=<value>`.

### 6.1 Lookup-ҳои дастгиришаванда
| Lookup | Мисол | Маъно |
|---|---|---|
| exact (default) | `status=available` | баробар |
| `__in` | `status__in=available,booked` | яке аз (вергул) |
| `__gte` / `__lte` | `price__gte=100000&price__lte=500000` | range (аз/то) |
| `__gt` / `__lt` | `floor__gt=3` | қатъӣ |
| `__icontains` | `name__icontains=алишер` | зершатр (case-insensitive) |
| `__date` / `__date__gte` | `created_at__date=2026-07-24` | муқоисаи сана |
| `__isnull` | `contract__isnull=true` | холӣ/на |

### 6.2 Мисоли FilterSet (иллюстративӣ)
```python
# properties/api/filters.py  (на production-и пурра)
class UnitFilter(django_filters.FilterSet):
    price = django_filters.RangeFilter()                    # price_min / price_max
    area  = django_filters.RangeFilter()
    status = django_filters.MultipleChoiceFilter(choices=Unit.STATUS)  # ?status=available&status=booked
    project = django_filters.UUIDFilter(field_name="block__entrance...")  # scope

    class Meta:
        model = Unit
        fields = {
            "rooms": ["exact", "in", "gte", "lte"],
            "floor": ["exact", "gte", "lte"],
            "building": ["exact"],
            "block": ["exact"],
        }
```
- `RangeFilter` → `?price_min=…&price_max=…` (ё `price__gte`/`__lte` — як конвенсияро дар endpoint-catalog интихоб кунед).
- `MultipleChoiceFilter` → такрори param (`?status=a&status=b`) ё `__in`.

### 6.3 Boolean, enum, date
- Boolean: `?is_active=true|false` (маҳз ин ду, на `1/0`). → Assumption A-PG-03.
- Enum/choice: танҳо арзиши валид; арзиши берун аз choice → `400 validation_error` (field `<name>`, code `invalid_choice`).
- Date/datetime: **ISO-8601 UTC** (`2026-07-24` ё `2026-07-24T15:30:00Z`). Timezone → UTC. Барои санаи маҳаллӣ ниг. [localization](../02-product/localization.md).

### 6.4 Қоидаҳо ва хатогиҳо
- Param-и **номаълум** → нодида гирифта мешавад (ignore), **на** хато. → Assumption A-PG-04 (сабук барои клиент; вале typo-и филтр ба «беэътиноӣ» оварда метавонад — Open Q).
- Арзиши нодуруст барои field-и маълум (масалан `price__gte=abc`) → `400 validation_error` бо `details[].field="price__gte"`, `code="invalid"` (ниг. [errors](errors.md) §7.1).
- Филтр танҳо аз рӯи field-и whitelist; reach-in ба relation-и домени дигар манъ (dependency rule, [DECISIONS](../DECISIONS.md)).
- Ҳама филтр **баъд аз** tenant scope ва permission scope татбиқ мешавад (`company_id`/branch/project аллакай маҳдуд).

---

## 7. Sorting (`ordering`)
- Param: `ordering` — рӯйхати field бо вергул; `-` = нузулӣ.
- Мисол: `?ordering=-created_at,price` (аввал created_at-и нав, баъд нарх-и боло).
- **Whitelist** ҳатмӣ (`ordering_fields`) — танҳо field-и индексшуда/иҷозатдодашуда; field-и берун аз whitelist → нодида ё `400` (интихоби endpoint; тавсия: нодида + default).
- Default ordering ҳар endpoint муайян дорад (одатан `-created_at,-id`) — барои cursor стабилият **ҳатмӣ** (tie-break бо `id`).

```
GET /api/v1/clients?ordering=full_name
GET /api/v1/payments?ordering=-paid_at&cursor=...
```

---

## 8. Search (`q`)
- Param: `q` (алиас `search`) — search term-и сода.
- Рафтор (MVP): `icontains` аз болои майдонҳои `search_fields`-и муайяншуда (масалан Client: `full_name`, `phone`; Unit: `code`, `building__name`).
- Мисол: `GET /api/v1/clients?q=алишер` → `full_name ILIKE %алишер%` OR `phone ILIKE %алишер%`.
- Ҳадди дарозӣ: `q` ≤ 128 char; кӯтоҳтар аз 2 char → нодида (ё натиҷаи холӣ). → Assumption A-PG-05.
- `q` бо filter/ordering/pagination **ҳамҷоя** кор мекунад (AND).

> **Ranked/full-text search** (Postgres FTS, trigram, relevance) = алоҳида ва берун аз ин ҳуҷҷат → [search](../04-architecture/search.md). MVP-и `q` = `icontains`-и сода.

---

## 9. Limits (Маҳдудиятҳо)

| Маҳдудият | Арзиш | Сабаб |
|---|---|---|
| `page_size` max (page-based) | **100** | ҳифзи response size/DB |
| `page_size` max (cursor) | **200** | feed-и калон, вале ҳанӯз маҳдуд |
| `page_size` default | page=25, cursor=50 | UX муқаррарӣ |
| `q` дарозӣ | ≤ 128 char | ILIKE-и вазнин |
| `__in` арзишҳо | ≤ 100 адад | IN-и калон |
| max page (offset guard) | Assumption A-PG-06 | OFFSET-и калон гарон |

- `page_size > max` → **clamp** ба max (на хато) — DX-и нарм.
- `page` берун аз ҳудуд (аз `total_pages` зиёд) → `404 not_found` (ё `results: []` — тавсия: `404` барои page-based, мутобиқи DRF). → Open Q.

---

## 10. API (Composition — тартиби татбиқ)
Тартиби backend аз queryset:
```
tenant scope (company_id)  →  permission scope (branch/project/own)
   →  django-filter (§6)  →  SearchFilter q (§8)  →  OrderingFilter (§7)  →  Paginator (§5)
```
Ҳамаи ин ба **як** queryset татбиқ (lazy), пеш аз evaluation. Response = envelope-и § 5.1 ё § 5.2.

---

## 11. Validation & errors
- Param-и нодуруст барои field-и маълум → `400 validation_error` (envelope-и [errors](errors.md) §5, `details` §7.1).
- `cursor`-и вайрон/pardaozed → `400 validation_error`, `field="cursor"`, `code="invalid"`.
- `page` ≤ 0 ё ғайрирақамӣ → `400 validation_error`, `field="page"`.
- Param-и номаълум → ignore (§6.4).

Мисоли хато:
```json
{
  "error": {
    "code": "validation_error",
    "message": "Маълумоти воридшуда нодуруст аст.",
    "details": [
      { "field": "price__gte", "code": "invalid", "message": "Арзиш бояд рақам бошад." },
      { "field": "ordering", "code": "invalid_choice", "message": "Майдони 'xyz' барои тартиб иҷозат дода намешавад." }
    ],
    "request_id": "b3f1c2a4-1e2d-4a5b-9c8d-7e6f5a4b3c2d"
  }
}
```

---

## 12. Edge cases
| Ҳолат | Рафтор |
|---|---|
| Натиҷаи холӣ | `200`, `results: []`, `count: 0`, `next/previous: null` |
| `page_size=0` ё манфӣ | `400 validation_error` |
| `page_size` > max | clamp ба max |
| Тағйири data байни саҳифаҳо (page) | эҳтимоли дубл/gap — барои коллексияи тағйирёбанда cursor истифода бар |
| `cursor` кӯҳна баъди delete | ҳанӯз кор мекунад (keyset), сатри нобуда партофта мешавад |
| Filter + search + sort якҷоя | AND, тартиби § 10 |

---

## 13. Performance
- Ҳар field-и филтр/sort/cursor бояд **index** дошта бошад (композит барои cursor: `(company_id, created_at, id)`).
- Cursor > offset дар масштаб (keyset, на `OFFSET`).
- `count`-и page-based метавонад гарон бошад дар коллексияи бузург → барои чунин коллексия cursor интихоб кун (бе count).
- `select_related`/`prefetch_related` барои relation-и намоишӣ (N+1-ро пешгирӣ). Ниг. [caching](../04-architecture/caching.md).

---

## 14. Security
- Filter/ordering/search **ҳамеша** баъд аз tenant + permission scope (§10) — клиент бо филтр наметавонад ба tenant-и дигар расад (`company_id` дар manager, на аз param).
- Whitelist-и field → ORM injection / reach-in ба relation-и ҳассос пешгирӣ.
- Cursor = opaque; ягон ID/санаи ботинии ҳассосро фош накунад (base64, вале на маҳрамона — танҳо keyset-и public field).
- `q`/`icontains` бо `params` binding (ORM) — SQL injection нест.

---

## 15. Testing
- Ҳар FilterSet: тест барои ҳар filter, range, `__in`, boolean, choice-и нодуруст → `400`.
- Cursor: стабилият ҳангоми insert/delete; tie-break бо `id`.
- `page_size` clamp; `page` берун аз ҳудуд.
- Tenant isolation: филтр наметавонад row-и tenant-и дигарро оварад.
- Default ordering мавҷуд (cursor-и стабил).

---

## 16. Risks
- Param-и номаълуми ignore-шуда → typo-и филтр «бехато» кор мекунад (натиҷаи васеътар). Mitigation: strict mode дар оянда (Open Q).
- `count`-и page-based дар коллексияи хеле калон → latency. Mitigation: cursor барои чунин endpoint.
- Filter-и range бе index → seq scan. Mitigation: index-и ҳатмӣ дар FilterSet review.

---

## 17. Open questions
- Param-и номаълум → ignore ё `400`? (ҳозира ignore) → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- `max_page` (offset guard) — арзиши мушаххас?
- `page` берун аз ҳудуд → `404` ё `results:[]`?
- Конвенсияи range: `price_min/max` vs `price__gte/lte` — дар [endpoint-catalog](endpoint-catalog.md) якхела кун.

---

## 18. Assumptions
- **A-PG-01:** page-based `page_size` default 25, max 100.
- **A-PG-02:** cursor `page_size` default 50, max 200.
- **A-PG-03:** boolean param = `true`/`false` (на `1/0`).
- **A-PG-04:** param-и номаълум ignore мешавад.
- **A-PG-05:** `q` ≥ 2 char, ≤ 128 char.
- **A-PG-06:** max page/offset guard — арзиш дар [ASSUMPTIONS](../ASSUMPTIONS.md) муайян мешавад.

---

## 19. Acceptance criteria
- [ ] Ҳар list endpoint page-based ё cursor-based (аз рӯи § 5 table).
- [ ] Envelope-и page (§5.1) ё cursor (§5.2) дуруст.
- [ ] Filter танҳо аз whitelist; арзиши нодуруст → `400 validation_error`.
- [ ] `ordering` whitelist + default (cursor-и стабил, tie-break `id`).
- [ ] `q` icontains аз `search_fields`.
- [ ] `page_size` clamp ба max; limit-ҳо риоя.
- [ ] Filter/sort/search баъд аз tenant + permission scope.

---

## 20. Definition mapping (SOURCE-OF-TRUTH)
| Мавзӯъ | Ин ҷо ё дигар ҷо |
|---|---|
| Pagination/filter/sort/search конвенсия | **ин файл (SOURCE)** |
| Error envelope/codes | [errors](errors.md) |
| Ranked/full-text search | [search](../04-architecture/search.md) |
| Endpoint-и мушаххас ва filter-и он | [endpoint-catalog](endpoint-catalog.md) |
| Caching-и response | [caching](../04-architecture/caching.md) |
