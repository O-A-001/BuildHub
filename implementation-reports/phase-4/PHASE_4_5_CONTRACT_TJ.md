# Phase 4.5 — Қарордоди ягонаи иҷро (Public Apartment Catalog)

Ин ҳуҷҷат **қарордоди ҳатмии ҳамаи agent-ҳо**-и Phase 4.5 аст. Ҳар зиддият бо
он — дар `issues` гузориш шавад, худсарона тағйир не.

## 0. Baseline (тасдиқшуда, на тахмин)

| | |
|---|---|
| Phase 4.3 final SHA | `abbd5b6c4e0aeb1045296f81bbd5c120a4ad5898` |
| **Phase 4.4 final SHA** | **`9e5b7471eaf3e619078cb1382a494b6bca011525`** |
| Шохаи нав | `feat/phase-4-5-public-apartment-catalog` (аз tip-и 4.4) |
| Working tree дар оғоз | тоза (0 файл) |

## 1. Аудити домен (аз код тасдиқшуда)

### `Unit` (`apps/properties/models.py:317`, `InventoryModel`)
Майдонҳои муҳим: `project`, `building`, `block`, `entrance`, `floor` (FK),
`unit_type` (FK `UnitType` бо `category`), `number`, `code`, `label`,
`internal_code`, `cadastral_number`, `external_reference`, `status`,
`rooms`, `bedrooms`, `bathrooms`, `balconies_count`, `floor_number`,
`total_area`, `living_area`, `kitchen_area`, `balcony_area`, `terrace_area`,
`commercial_area`, `weighted_area`, `land_area`, `ceiling_height`,
`orientation` (CharField-и озод), `view`, `finishing_type` (`FinishingType`),
`condition`, `view_type` (`ViewType`), `is_furnished`, `is_corner`,
`is_duplex`, `is_accessible`, **`is_featured`**, **`is_public`** (аллакай ҳаст!),
`availability_date`, `reservation_expires_at`, `sales_note`, `blocked_reason`,
`price_locked_until`, `price_note`, `currency`, `price_per_m2`, `base_price`,
`discount_*`, **`final_price`**, `current_price`, `pricing_area_type`,
`position`, `sort_order`, `cover_image` (FK FileObject), `row_version`.

### Феатураҳо
`UnitFeatureDefinition` (`company`, `code`, `name`, `value_type`
BOOLEAN/NUMBER/TEXT/CHOICE, `choices` JSON, **`is_filterable`**, `is_active`,
`sort_order`) + `UnitFeatureValue` (TenantOwned).

### Намунаи publication-и 4.3/4.4 (ТАКРОР МЕШАВАД)
`BuildingPublicProfile(TenantOwnedModel, VersionedModel)`:
`public_id` (UUID unique), `public_slug`, `publication_status` (Status
TextChoices), `is_public`, `is_featured`, `display_order`, FK-ҳои медиа,
`show_*` bool-ҳо, `published_snapshot` (JSON), `published_at`, `published_by`.
Ҳамроҳ: `*PublicTranslation` (locale-ҳо), `*GalleryItem`, `*Document`.
`FloorPublicProfile` — ҳамон намуна.

### Инфрасохтори такроршаванда
* `apps/properties/public_services.py` — `ensure_profile`, `update_profile`,
  `_validate_*_publish`, `_snapshot`, `internal_payload`, `_resolve_file`.
* `apps/properties/public_cache.py` — `get_generation(company_id)`,
  `invalidate_company`, `get_payload`/`set_payload`, signal-ҳо. TTL 600s.
* `apps/properties/public_views.py` — намунаи `_preview_context` +
  `preview_token` (signed, аз 4.2).
* `apps/public_site/urls_public.py` — ҳамаи роҳҳои `/api/public/v1/`.
* Frontend: `frontend/apps/public-site/app/[locale]/projects/…` — намунаи
  route, SSR, metadata, i18n `public.*`.

## 2. Қарори меъморӣ

**Hybrid**: `Unit` аллакай `is_public`/`is_featured` дорад, вале онҳо
майдонҳои ДОХИЛИИ инвентарӣ мебошанд. Барои сарҳади тоза модели нав:

`UnitPublicProfile(TenantOwnedModel, VersionedModel)` дар
`apps/properties/models.py` — ДАҚИҚАН намунаи `BuildingPublicProfile`:

```
unit (OneToOne, related_name="public_profile")
public_id (UUID, unique)            public_slug (SlugField, барои 4.6)
publication_status (Status: draft|published|unpublished)
is_public  is_featured  display_order
public_title (CharField, blank)
cover_image / floor_plan_image (FK FileObject, null)
show_unit_number  show_price  show_price_per_m2  show_status
show_area  show_floor  show_project  show_building  show_features (bool)
published_snapshot (JSON)  published_at  published_by
```
+ `UnitPublicTranslation(profile, locale, public_title, short_description)`
  — unique (`profile`, `locale`), locale ∈ {tg,ru,en}.

`public_status_override` **сохта НАМЕШАВАД** — хатари ба муштарӣ дурӯғ
нишон додани дастрасӣ аз фоидааш зиёд аст; сабаб ҳуҷҷат мешавад.

## 3. Public status mapping (ягона, `public_services`)

```
Unit.Status.AVAILABLE                      -> "available"
RESERVED | BOOKED | банди фаъол дорад      -> "reserved"
SOLD                                       -> "sold"
BLOCKED | NOT_FOR_SALE | MAINTENANCE       -> "not_available"
DRAFT | CANCELLED | ARCHIVED | deleted     -> аз каталог ХОРИҶ
```
Функсияи ягона `public_status_of(unit)`; тест барои ҲАР қимати воқеии
`Unit.Status` (ҳеҷ кадом фаромӯш нашавад — тест аз `Status.choices` меояд).
Ҳеҷ гоҳ public: муштарӣ, мӯҳлати банд, агенти таъиншуда, сабаби дохилӣ.

## 4. Price policy

* Манбаи ҳақиқат: `final_price` (fallback `current_price` → `base_price`).
* **Decimal string** дар API, ҳеҷ гоҳ float.
* `show_price=False` → `price: null`, `price_display: <калиди i18n>`
  (frontend матнро мегузорад — backend калид ё null медиҳад, на матни сахт).
* `price_per_m2` алоҳида бо `show_price_per_m2`.
* Валютаҳои гуногун: ҲЕҶ табдил; филтри нарх ҳатман `currency` мехоҳад, агар
  tenant >1 валюта дошта бошад (аз metadata маълум).
* Нархи манфӣ/нодуруст → аз каталог хориҷ + хатои publish.

## 5. Parent publication rules (ҳатмӣ, як функсия)

Unit дар каталог танҳо агар: Company active · PublicSiteSettings
enabled+published · Project published · Building published · Floor published
ва visible · Unit archived/cancelled/draft не · `UnitPublicProfile.published`
ва `is_public` · нарх ва медиа валид.
Volidayn unpublish → фавран аз каталог, featured ва cache хориҷ.

## 6. Public API

```
GET /api/public/v1/apartments/                 (каталог, филтрҳо, sort, page)
GET /api/public/v1/apartments/filter-options/  (метадодаи филтрҳо)
```
`preview_token` — ҳамон намунаи 4.2/4.4 (signed, actor+tenant+row_version
bound, noindex, no-store, дар log нест).

**Query params** (танҳо инҳо; номаълум — хомӯшона нодида, вале `sort`/`page`-и
нодуруст → хатои устувор):
`locale, search, project, building, floor, unit_type, rooms, bedrooms,
min_area, max_area, min_price, max_price, currency, status, finishing,
orientation, features, available_from, sort, page, page_size, view`

**Sort allowlist**: `featured, newest, price_asc, price_desc, area_asc,
area_desc, floor_asc, floor_desc, rooms_asc, rooms_desc, availability`.
Tie-breaker ҳамеша: `display_order, published_at, public_id`.
Нархи NULL — ҳамеша ОХИР (ҳам asc, ҳам desc).

**Pagination**: default 24, иҷозат `[12,24,36,48]`, max 48; берун аз ҳудуд →
`APARTMENT_CATALOG_PAGE_OUT_OF_RANGE`.

**Шакли ҷавоб**: `count, page, page_size, total_pages, next, previous,
results, filters, sort, view`. Ҳар натиҷа мувофиқи §46-и супориш.

**Кодҳои хато** (ба `apps/common/api/errors.py`, snake_case мувофиқи
конвенсия): `apartment_catalog_invalid_filter`, `..._invalid_sort`,
`..._page_out_of_range`, `apartment_not_public`, `apartment_wrong_tenant`,
`apartment_parent_not_public`, `apartment_price_invalid`,
`apartment_media_not_public`, `apartment_preview_invalid`,
`apartment_preview_expired`, `apartment_publish_validation_failed`,
`apartment_stale_version`, `apartment_bulk_validation_failed`.

## 7. Manage API (dashboard)

`/api/v1/units/{id}/public/` GET|PATCH (бо `expected_version`),
`POST publish/`, `POST unpublish/`, `POST preview/`;
`/api/v1/units/public/bulk/` — `publish|unpublish|set_visibility|
set_features|clear_featured` бо `unit_ids` (макс 500), preview-и шумора,
гузориши хатогии сатрӣ, tenant-scope, tranзаксия ба batch.

Иҷозатҳо (ба `apps/permissions/constants.py`): `units.public_view_config`,
`units.public_manage`, `units.public_media_manage`, `units.public_preview`,
`units.public_publish`, `units.public_bulk_manage`.

## 8. Cache

`apps/properties/public_cache.py`-и мавҷударо ТАКРОР НАСОЗ — ҳамонро васеъ
кун. Калид: `apt:<company>:<generation>:<locale>:<sha1(normalized query)>`.
Invalidation: статус/нарх/масоҳат/навъ/феатура/профил/медиа/publish/
unpublish/банд (create/expire/cancel)/publication-и Project|Building|Floor/
ҳолати tenant. Preview ҲЕҶ ГОҲ ба cache-и public.

## 9. Frontend

`frontend/apps/public-site/app/[locale]/apartments/page.tsx` (SSR) +
`app/features/apartments/**`. Filter state дар URL (сериализатсияи
детерминистӣ, тартиби устувор); `useApartmentCatalog` бо abort + sequence
guard (муҳофизи Phase 3 — ҳатмӣ). Grid/list, mobile drawer (focus trap, Esc,
scroll lock, focus return), active chips, clear all, скелет, empty/error.
i18n: namespace-и нави `public.apartments.*` (tg/ru/en, parity).

SEO: base catalog indexable; ҳар филтр/ҷустуҷӯ → `noindex,follow`;
canonical → base catalog; sitemap танҳо route-и base.

## 10. Тақсими файлҳо (ҳеҷ бархӯрд)

| Agent | Файлҳо |
|---|---|
| **A1** | `properties/models.py` (иловаи 2 модел), `migrations/00XX_*`, `properties/public_services.py` (иловаи функсияҳои unit — БЕ тағйири мавҷуда), `permissions/constants.py`, tests `test_unit_public_profile.py` |
| **A2** | `properties/public_catalog.py` (НАВ: selector+filters+sort), `properties/public_serializers.py` (иловаи класс), `properties/public_views.py` (иловаи view), `public_site/urls_public.py` (2 сатр), `common/api/errors.py` (кодҳо), tests `test_apartment_catalog_api.py`, `test_apartment_catalog_isolation.py` |
| **A3** | `properties/public_cache.py` (васеъ), `properties/views.py`+`serializers.py`+`urls.py`-и manage (иловаи action-ҳо), `properties/public_bulk.py` (НАВ), tests `test_unit_public_manage.py`, `test_unit_public_bulk.py`, `perf_apartments.py` |
| **B1** | `public-site/app/[locale]/apartments/**`, `public-site/app/features/apartments/**` + тестҳо |
| **B2** | `packages/i18n/src/public/apartments.ts` (+index), `packages/types/src/public-apartments.ts` (+index), `public-site/lib/apartmentQuery.ts`, тестҳо |
| **C** | `dashboard/app/(protected)/units/[unitId]/public/**`, `dashboard/app/features/unit-public/**`, `packages/api-client/src/unit-public.ts` (+index), `packages/i18n/src/unitPublic.ts` (+index), тестҳо |
| **D** | `e2e/public/apartments*.spec.ts`, `e2e/support/apartments.ts`, `ci.yml`, ҳуҷҷат |

Файли муштарак (`urls_public.py`, `index.ts`-ҳо, `errors.py`,
`constants.py`) — танҳо ИЛОВАИ сатр, ҳеҷ сатри мавҷуда тағйир наёбад.
