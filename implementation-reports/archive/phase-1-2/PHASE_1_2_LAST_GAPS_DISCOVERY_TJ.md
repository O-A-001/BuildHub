# Phase 1 + 2 — Ду камбудии охирин (Discovery)

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

Нуқтаи оғоз: `af1a88d` дар `feat/phase-2-property-inventory`, CI run
`30157188114` — 6/6 сабз. Working tree тоза, шоха аз `main` behind нест.

Ин ҳуҷҷат ду камбудии техникии боқимондаро бо далели воқеӣ сабт мекунад.

---

## GAP 1 — Майдонҳои `Unit` ба API пайваст нашудаанд

### Далел

`Unit` дар `backend/apps/properties/models.py` **58 майдон** дорад (бидуни
майдонҳои меросии `InventoryModel`). Serializer-ҳо танҳо як қисми онҳоро
мебароранд:

| Serializer | Майдон | Норасоӣ |
|-----------|--------|---------|
| `UnitSerializer` (detail) | 35 | **29 майдон намебарояд** |
| `UnitListSerializer` | 20 | 9 майдони барои ҷадвал зарурӣ нест |
| `UnitWriteSerializer` | 22 | **21 майдони mutable қабул намешавад** |

Майдонҳое, ки дар модел ҳастанд, вале дар `UnitSerializer` нестанд:

```
internal_code  cadastral_number  external_reference
bedrooms  balconies_count  terrace_area  commercial_area
weighted_area  land_area
finishing_type  condition  view_type
is_furnished  is_corner  is_duplex  is_accessible  is_featured  is_public
availability_date  reservation_expires_at  sales_note  blocked_reason
price_locked_until  price_note
discount_type  discount_value  discount_amount  final_price
pricing_area_type
```

`UnitPriceHistorySerializer` низ танҳо 8 майдон аз 24-и модел мебарорад —
ҷуфтҳои `old_/new_` барои `price_per_m2`, `discount_type`, `discount_value`,
`discount_amount`, `final_price` намебароянд, бинобар ин UI-и таърих
наметавонад тағйироти воқеиро нишон диҳад.

`UnitStatusHistorySerializer` майдонҳои `source`, `metadata`, `actor_role`,
`version_before`, `version_after`-ро намебарорад.

### Сабаби решагӣ

Дар кори қаблӣ модел, migration ва қабати service ба ҳолати ниҳоӣ расонида
шуданд, вале serializer-ҳо ҳамон шакли Phase 2-и аввалро нигоҳ доштанд. Ин
қасдан буд: типҳои frontend майдонҳои навро **ихтиёрӣ (`?`)** эълон карданд, то
имрӯз рост бошанд. Ҳоло вақти пӯшидани ин фарқият аст.

### Файлҳои дахлдор

```
backend/apps/properties/serializers.py   — detail/list/write/history/price
backend/apps/properties/views.py         — filterset_fields, search_fields, ordering_fields
backend/apps/properties/services.py      — change_unit_price (pricing_area_type, price_locked_until)
backend/apps/properties/filters.py       — сохта мешавад (FilterSet-и махсус)
frontend/packages/types/src/index.ts     — UnitListItem / UnitDetail / input types
frontend/packages/api-client/src/index.ts
frontend/apps/dashboard/app/units/**     — form, detail, list, pricing
frontend/packages/i18n/src/**            — калидҳои нав дар tg/ru/en
```

### Нақшаи ислоҳ

1. Барои ҳар 58 майдони модел қарори ошкоро қабул карда, дар матритса сабт
   кардан: `EXPOSED_READ_WRITE` / `EXPOSED_READ_ONLY` / `INTERNAL_ONLY` /
   `MUTATED_BY_SPECIAL_ACTION`.
2. `UnitSerializer` — пурра барои саҳифаи detail, бидуни N+1.
3. `UnitListSerializer` — сабук, танҳо майдонҳои ҷадвал ва филтр.
4. `UnitWriteSerializer` — майдонҳои mutable + validation; нарх ва ҳолат
   аз ин ҷо тағйир намеёбанд.
5. `change_unit_price` — дастгирии `pricing_area_type` ва `price_locked_until`;
   `base_price` аз `price_per_m2 × pricing_area` ҳисоб мешавад.
6. `UnitFilter` — ~20 филтри нав, search ва ordering.
7. Типҳои TypeScript ва API client бо API-и воқеӣ sync мешаванд.
8. UI: form (7 бахш), detail, list, pricing.
9. Тестҳои регрессия — backend, component ва Playwright.

### Acceptance criteria

- Ҳеҷ майдони модел бе қарори сабтшуда намемонад.
- `UnitSerializer` ҳамаи майдонҳои `EXPOSED_*`-ро мебарорад.
- Нарх ва ҳолат дар `PATCH`-и оддӣ тағйир намеёбанд (тести регрессия).
- Майдонҳои ҳисобшуда (`discount_amount`, `final_price`, `current_price`)
  read-only мебошанд.
- Query count-и `unit list` аз ҳадди мавҷуда зиёд намешавад.
- `spectacular --validate` exit 0, «unable to guess» = 0.
- Типҳои TypeScript майдони ҳамеша баргардондашавандаро ихтиёрӣ намегӯянд.

---

## GAP 2 — `mypy` дар CI blocking нест

### Далел

Дар `.github/workflows/ci.yml`:

```yaml
run: mypy apps || echo "::warning::..."
```

Яъне хатогиҳои типҳо job-ро намеафтонанд. Иҷрои воқеӣ:

```
$ backend/.venv/Scripts/mypy apps
Found 81 errors in 25 files (checked 164 source files)
exit 1
```

Тақсимот аз рӯи коди хато:

| Код | Шумора |
|-----|--------|
| `attr-defined` | 33 |
| `misc` | 13 |
| `assignment` | 13 |
| `union-attr` | 8 |
| `arg-type` | 8 |
| `return-value` | 3 |
| `var-annotated` | 1 |
| `index` | 1 |
| `call-overload` | 1 |

Тақсимот аз рӯи файл (сарҳо):

```
14  apps/common/inventory_views.py
10  apps/common/models.py
 8  apps/properties/views.py
 6  apps/common/mixins.py
 5  apps/properties/models.py
 5  apps/properties/feature_views.py
 5  apps/common/versioning.py
 4  apps/properties/serializers.py
 4  apps/common/api/exception_handler.py
 4  apps/authentication/services.py
```

### Сабаби решагӣ

Се сабаби ҷудогона:

1. **Mixin-ҳои бе protocol.** `InventoryViewSetMixin`, `UnitFeaturesMixin` ва
   `LockedVersionMixin` ба `self.request`, `self.get_object()`,
   `self.get_serializer()` муроҷиат мекунанд, вале ин атрибутҳо дар худи
   mixin эълон нашудаанд — онҳо аз `ViewSet` меоянд. Ин камбудии воқеии
   тарҳрезист, на маҳдудияти Django.
2. **`detail_serializer_class = None` дар base.** Ҳар зерсинф онро бо синфи
   serializer иваз мекунад → `assignment`-и номувофиқ. Ин низ хатои эълон аст.
3. **`arg-type` дар се ҷои воқеан хатарнок:** `expected_version` ҳамчун
   `int | None` ба функсияҳое дода мешавад, ки `int` талаб мекунанд —
   `mypy` дуруст мегӯяд, ки `None` метавонад ба қулф расад.

Гурӯҳи чорум — `THIRD_PARTY_MISSING_STUB` (`simplejwt`, `Throttled.wait`) —
маҳдудияти воқеии stub-ҳост.

### Файлҳои дахлдор

Ҳамаи 25 файли дар боло; `backend/pyproject.toml` (`[tool.mypy]`);
`.github/workflows/ci.yml`.

### Нақшаи ислоҳ

1. Ҳар 81 хаторо ба чор гурӯҳ тақсим кардан:
   `REAL_TYPE_ERROR` / `DJANGO_FRAMEWORK_LIMITATION` /
   `THIRD_PARTY_MISSING_STUB` / `FALSE_POSITIVE`.
2. Барои mixin-ҳо `Protocol`-и typed эълон кардан — ин хатоҳои `attr-defined`-ро
   на бо хомӯшкунӣ, балки бо эълони дуруст мебандад.
3. `detail_serializer_class`-ро ҳамчун `type[Serializer] | None` эълон кардан.
4. `expected_version`-ро дар ҷои даъват narrow кардан (`int` кафолат дода
   шавад), на бо `# type: ignore`.
5. `# type: ignore[code]` танҳо маҳаллӣ ва танҳо барои stub-и нокифояи
   тарафи сеюм, бо шарҳи тоҷикӣ.
6. `ignore_errors = true` ва module-level ignore истифода нашавад.
7. CI: `run: mypy apps` бидуни `|| echo`.

### Acceptance criteria

- `backend/.venv/Scripts/mypy apps` → **exit 0**.
- Дар `pyproject.toml` ҳеҷ `ignore_errors` нест.
- Шумораи `# type: ignore` ҳадди ақал ва ҳар яке шарҳ дорад.
- CI step воқеан бо хатои mypy меафтад (санҷида мешавад).
- Ҳеҷ тест ва ҳеҷ мантиқи business танҳо барои type checker шикаста
  намешавад.
