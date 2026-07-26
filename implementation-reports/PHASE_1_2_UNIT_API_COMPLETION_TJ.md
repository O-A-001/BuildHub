# Phase 1 + 2 — Пайвасти пурраи майдонҳои `Unit` ба API

> Ҳисоботи ёрирасон — маълумотнома аз рӯи майдонҳо. Ҳолати расмӣ:
> [`PHASE_1_2_FINAL_SUMMARY_TJ.md`](./PHASE_1_2_FINAL_SUMMARY_TJ.md)

Ин ҳуҷҷат барои **ҳар майдони модели `Unit`** қарори ошкоро сабт мекунад.
Ҳеҷ майдон бе қарор намемонад.

## Луғати қарорҳо

| Қарор | Маъно |
|-------|-------|
| `EXPOSED_READ_WRITE` | Дар detail бароварда мешавад ва аз `POST`/`PATCH`-и оддӣ навишта мешавад |
| `EXPOSED_READ_ONLY` | Бароварда мешавад, вале ҳеҷ гоҳ мустақим навишта намешавад |
| `INTERNAL_ONLY` | Ба API умуман намебарояд |
| `MUTATED_BY_SPECIAL_ACTION` | Танҳо аз endpoint-и махсус тағйир меёбад |

---

## 1. Матритсаи майдонҳо

### Шиносоӣ

| Майдон | Қарор | List | Detail | Write | Эзоҳ |
|--------|-------|:----:|:------:|:-----:|------|
| `number` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | Ягона дар доираи бино |
| `code` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | |
| `label` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | |
| `internal_code` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | Ягона дар доираи ширкат (агар холӣ набошад) |
| `cadastral_number` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | Ягона; матни дароз — дар list нест |
| `external_reference` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | Шиносаи системаи беруна |

### Иерархия

| Майдон | Қарор | List | Detail | Write |
|--------|-------|:----:|:------:|:-----:|
| `project` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `building` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `block` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `entrance` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `floor` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `unit_type` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `floor_number` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |

Иерархия ҳамчун ID мебарояд, на объекти лона — вагарна `UnitSerializer` дар ҳар
сатр `SELECT`-и иловагӣ мекард. Номҳо аз endpoint-ҳои худи Project/Building
гирифта мешаванд.

### Ҳолат

| Майдон | Қарор | List | Detail | Write | Эзоҳ |
|--------|-------|:----:|:------:|:-----:|------|
| `status` | `MUTATED_BY_SPECIAL_ACTION` | ✓ | ✓ | ✗ | Танҳо `POST /units/{id}/change-status/` |
| `blocked_reason` | `MUTATED_BY_SPECIAL_ACTION` | — | ✓ | ✗ | Аз `reason`-и гузариш ба `blocked` меояд |
| `archived_at` | `MUTATED_BY_SPECIAL_ACTION` | ✓ | ✓ | ✗ | `archive`/`restore` |

`status` дар `UnitWriteSerializer` **умуман нест** — на read-only, балки набуда.
Ин фарқ муҳим аст: майдони набуда ҳатто ҳангоми сохтан гузошта намешавад,
бинобар ин ҳолати ибтидоӣ ҳамеша `draft`-и модел мемонад.

### Ҳуҷраҳо

| Майдон | Қарор | List | Detail | Write | Validation |
|--------|-------|:----:|:------:|:-----:|-----------|
| `rooms` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | |
| `bedrooms` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | `bedrooms ≤ rooms` |
| `bathrooms` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | |
| `balconies_count` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | |

### Масоҳат

| Майдон | Қарор | List | Detail | Write | Validation |
|--------|-------|:----:|:------:|:-----:|-----------|
| `total_area` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | ≥ 0 |
| `living_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0, ≤ `total_area` |
| `kitchen_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0, ≤ `total_area` |
| `balcony_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0 |
| `terrace_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0 |
| `commercial_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0 |
| `weighted_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0; барои `pricing_area_type=weighted` |
| `land_area` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0 |
| `ceiling_height` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | ≥ 0 |

Инчунин: `living_area + kitchen_area ≤ total_area`.

Балкон ва терраса қасдан ба ин ҷамъ дохил намешаванд — дар амалияи сохтмон
онҳо аксаран берун аз масоҳати умумӣ ҳисоб мешаванд.

### Хусусиятҳо

| Майдон | Қарор | List | Detail | Write |
|--------|-------|:----:|:------:|:-----:|
| `orientation` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `view` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `finishing_type` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `condition` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `view_type` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `is_furnished` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `is_corner` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `is_duplex` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `is_accessible` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ |
| `is_featured` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `is_public` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |

`orientation` ва `view` майдонҳои матнии меросӣ мебошанд; `view_type` варианти
typed-и онҳост. Ҳарду нигоҳ дошта шуданд, то API нашиканад.

### Фурӯш ва дастрасӣ

| Майдон | Қарор | List | Detail | Write | Validation |
|--------|-------|:----:|:------:|:-----:|-----------|
| `availability_date` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | |
| `reservation_expires_at` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | Бояд дар оянда бошад |
| `sales_note` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | Матни дароз |
| `price_note` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | Матни дароз |

### Нархгузорӣ

| Майдон | Қарор | List | Detail | Write | Эзоҳ |
|--------|-------|:----:|:------:|:-----:|------|
| `currency` | `MUTATED_BY_SPECIAL_ACTION` | ✓ | ✓ | танҳо create | Дар update қулф |
| `pricing_area_type` | `EXPOSED_READ_WRITE` | — | ✓ | ✓ | Инчунин дар action-и нарх |
| `price_per_m2` | `MUTATED_BY_SPECIAL_ACTION` | ✓ | ✓ | танҳо create | `change-price` |
| `base_price` | `MUTATED_BY_SPECIAL_ACTION` | ✓ | ✓ | танҳо create | `change-price` |
| `discount_type` | `MUTATED_BY_SPECIAL_ACTION` | — | ✓ | танҳо create | `change-price` |
| `discount_value` | `MUTATED_BY_SPECIAL_ACTION` | — | ✓ | танҳо create | `change-price` |
| `discount_percent` | `MUTATED_BY_SPECIAL_ACTION` | — | ✓ | танҳо create | Меросӣ; = `type=percent` |
| `discount_amount` | `EXPOSED_READ_ONLY` | ✓ | ✓ | ✗ | **Дар server ҳисоб мешавад** |
| `final_price` | `EXPOSED_READ_ONLY` | ✓ | ✓ | ✗ | **Дар server ҳисоб мешавад** |
| `current_price` | `EXPOSED_READ_ONLY` | ✓ | ✓ | ✗ | **Дар server ҳисоб мешавад** |
| `price_locked_until` | `MUTATED_BY_SPECIAL_ACTION` | — | ✓ | ✗ | Иҷозати `unit.lock_price` |

**Қоидаи асосӣ:** frontend ҳеҷ гоҳ манбаи ҳақиқат барои нархи ниҳоӣ нест.
`discount_amount`, `final_price` ва `current_price` ҳам ҳангоми сохтан
(`UnitWriteSerializer.create`) ва ҳам ҳангоми `change-price` дар server ҳисоб
мешаванд.

### Медиа ва тартиб

| Майдон | Қарор | List | Detail | Write | Эзоҳ |
|--------|-------|:----:|:------:|:-----:|------|
| `cover_image` | `EXPOSED_READ_ONLY` | — | ✓ | ✗ | Аз endpoint-и медиа гузошта мешавад |
| `position` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | |
| `sort_order` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ | |

### Metadata

| Майдон | Қарор | List | Detail | Write |
|--------|-------|:----:|:------:|:-----:|
| `id` | `EXPOSED_READ_ONLY` | ✓ | ✓ | ✗ |
| `is_active` | `EXPOSED_READ_WRITE` | ✓ | ✓ | ✓ |
| `created_by` | `EXPOSED_READ_ONLY` | — | ✓ | ✗ |
| `updated_by` | `EXPOSED_READ_ONLY` | — | ✓ | ✗ |
| `created_at` | `EXPOSED_READ_ONLY` | — | ✓ | ✗ |
| `updated_at` | `EXPOSED_READ_ONLY` | — | ✓ | ✗ |
| `row_version` | `EXPOSED_READ_ONLY` | ✓ | ✓ | ✗ |
| `company` | `INTERNAL_ONLY` | ✗ | ✗ | ✗ |

`company` ҳеҷ гоҳ ба API намебарояд ва ҳеҷ гоҳ аз дархост қабул намешавад —
он аз контексти tenant меояд. Ин сарҳади асосии бехатарии multi-tenancy аст.

---

## 2. Ҷамъбаст

Рақамҳо аз худи код гирифта шудаанд, на аз ҳисоб:

```
model concrete fields:      68   (58 дар худи `Unit` + 10 меросӣ)
UnitSerializer (detail):    65   (14 read-only, 51 навишташаванда)
UnitListSerializer:         32   (ҳамааш read-only)
UnitWriteSerializer:        51   (6 майдони нарх ҳангоми update қулф мешаванд)
```

| Serializer | Майдон |
|-----------|--------|
| `UnitListSerializer` | 32 (сабук, бе матни дароз) |
| `UnitSerializer` (detail) | 65 (пурра) |
| `UnitWriteSerializer` | 51, аз онҳо 45 дар update низ навишташаванда |

Тақсимоти қарорҳо — ҷамъ бояд ба 68 барорад:

| Қарор | Шумора | Кадом майдонҳо |
|-------|--------|----------------|
| `EXPOSED_READ_WRITE` | 45 | домени озод: шиносоӣ, иерархия, ҳуҷраҳо, масоҳат, хусусиятҳо, фурӯш, қайдҳо, тартиб |
| `MUTATED_BY_SPECIAL_ACTION` | 10 | 6 майдони нарх (ҳангоми сохтан қабул, ҳангоми update қулф) + `status`, `blocked_reason`, `price_locked_until`, `archived_at` |
| `EXPOSED_READ_ONLY` | 10 | 3 ҳисобшуда (`discount_amount`, `final_price`, `current_price`) + 6 metadata (`id`, `created_by`, `updated_by`, `created_at`, `updated_at`, `row_version`) + `cover_image` |
| `INTERNAL_ONLY` | 3 | `company`, `deleted_at`, `deleted_by` |
| **Ҷамъ** | **68** | |

Фармони тасдиқ:

```powershell
cd backend
.venv\Scripts\python -c "import os,django; os.environ.setdefault('DJANGO_SETTINGS_MODULE','config.settings.test'); django.setup(); from apps.properties.serializers import UnitSerializer, UnitListSerializer, UnitWriteSerializer; from apps.properties.models import Unit; print(len(Unit._meta.concrete_fields), len(UnitSerializer.Meta.fields), len(UnitListSerializer.Meta.fields), len(UnitWriteSerializer.Meta.fields))"
```

---

## 3. Тағйироти иловагӣ

### `services.validate_unit_identifiers`

`internal_code` ва `cadastral_number` акнун дар доираи ширкат ягонаанд. Қимати
холӣ маҳдудият эҷод намекунад — вагарна ҳамаи объектҳои бе рақами кадастрӣ бо
ҳам ихтилоф мекарданд.

### `services.resolve_pricing_area`

Масоҳатеро бармегардонад, ки барои ҳисоби нарх истифода мешавад
(`total` / `living` / `weighted`). Агар масоҳати интихобшуда холӣ бошад, ба
`total_area` бармегардад — вагарна интихоби `weighted` дар объекти бе масоҳати
вазншуда нархро нест мекард.

### `services.change_unit_price` — васеъ шуд

Акнун `pricing_area_type` ва `price_locked_until` мегирад. Агар `price_per_m2` ё
`pricing_area_type` дода шавад, вале `base_price` не — server худаш
`base_price = price_per_m2 × pricing_area` ҳисоб мекунад.

Қулфи нарх: соҳиби иҷозати `unit.lock_price` метавонад қулфро гузорад ва
**бардорад**. Бе ин иҷозат кӯшиши гузоштани қулф `PermissionDenied` медиҳад.
Истиснои бардоштани қулф қасдан аст — вагарна қулфи хато гузошташуда абадӣ
мемонд.

### Иҷозати нав: `unit.lock_price`

Ба registry (`apps/permissions/constants.py`) илова шуд ва ба нақшҳои
`_INVENTORY_FINANCE` ва `_INVENTORY_FULL` дохил гардид.

### `UnitFilter` (`apps/properties/filters.py`)

Филтрҳои нав: `min_area`, `max_area`, `min_price`, `max_price`,
`availability_date_before`, `availability_date_after`, `reservation_expired`,
плюс ~20 майдони мустақим.

`min_price`/`max_price` аз рӯи `final_price` кор мекунанд — маҳз ҳамин рақамро
харидор мебинад.

`reservation_expired=false` объектҳои бе бронро низ дар бар мегирад, зеро
«мӯҳлати нагузашта» ҳолати муқаррарист.

### Ҷустуҷӯ ва тартиб

Ҷустуҷӯ: `number`, `code`, `label`, `internal_code`, `cadastral_number`,
`external_reference`.

Тартиб: `number`, `floor_number`, `position`, `total_area`, `price_per_m2`,
`base_price`, `final_price`, `availability_date`, `created_at`, `updated_at`.

### Serializer-ҳои таърих

`UnitStatusHistorySerializer` акнун `source`, `metadata`, `actor_role`,
`version_before`, `version_after` мебарорад.

`UnitPriceHistorySerializer` акнун **ҳамаи** ҷуфтҳои `old_`/`new_` мебарорад
(`price_per_m2`, `discount_type`, `discount_value`, `discount_amount`,
`final_price`, `current_price`) — бе онҳо UI-и таърих наметавонист нишон диҳад,
ки маҳз чӣ тағйир ёфт.

---

## 4. Қарори қасдан рад кардашуда

**Нархи манфӣ дар `ChangePriceSerializer` санҷида НАМЕШАВАД.** Дар аввал ин
санҷиш илова шуда буд, вале тести мавҷуда
(`test_change_price_rejects_negative`) онро дуруст рад кард: қабати service
хатои домении `InvalidPrice` (422) бо тафсилоти пурра бармегардонад, дар ҳоле ки
санҷиши serializer онро ба 400-и камтар маълумотнок табдил медод. Қарордоди
мавҷуда нигоҳ дошта шуд ва дар код бо шарҳ қайд гардид.
