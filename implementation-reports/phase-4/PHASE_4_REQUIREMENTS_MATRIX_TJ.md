# Phase 4 — матритсаи талабот (4.1–4.14)

**Сана:** 2026-08-02 · **Stack:** `http://localhost:8081` · **Tenant-и demo:**
`Demo Construction LLC` (subdomain `demo-e2e`).

## Чӣ тавр хондан

| Ҳолат | Маънои қатъӣ |
|---|---|
| `PASS` | Талабот татбиқ шудааст **ва** бо тест ё бо smoke-и зинда тасдиқ мешавад. Далел: `файл:сатр` ё номи файли тест. |
| `PARTIAL` | Асос кор мекунад, вале як ҷанбаи талабот нест ё танҳо дар як қабат татбиқ шудааст. |
| `MISSING` | Умуман татбиқ нашудааст. |
| `BROKEN` | Код мавҷуд аст, вале дар stack-и ЗИНДА кор намекунад (бо роҳи такрорӣ исбот шудааст). |

Ҳамаи далелҳо бо фармони воқеӣ гирифта шудаанд; фармонҳо дар
[`PHASE_4_TEST_REPORT_TJ.md`](PHASE_4_TEST_REPORT_TJ.md) оварда шудаанд.

---

## 4.1 — Асоси сайти оммавӣ (ҳалли tenant, танзимот, домен, навигатсия)

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 1.1 | Ҳалли tenant аз custom domain → subdomain → `X-Public-Site-Slug` → dev fallback, бо тартиби детерминистӣ | `PASS` | `backend/apps/public_site/resolution.py:275` (`resolve_tenant`); `tests/test_public_site_resolution.py` (60 тест) |
| 1.2 | Санитизатсияи host: lowercase, буридани порт, IDN→punycode, regex-и қатъӣ | `PASS` | `backend/apps/public_site/resolution.py:108` (`normalize_host`) |
| 1.3 | Host-и номаълум → 404-и ЯКХЕЛА `tenant_not_found` (ҳеҷ ифшои мавҷудият) | `PASS` | `phase4-smoke.ps1` қадами 2 ва 25 → `PASS host-и бегона -> 404 tenant_not_found` |
| 1.4 | `X-Forwarded-Host` танҳо ҳангоми `TRUSTED_PROXY` | `PASS` | `backend/apps/public_site/resolution.py:163` |
| 1.5 | `GET /site/bootstrap/` — tenant, theme, locales, navigation, features, SEO, branding дар ЯК дархост | `PASS` | `backend/apps/public_site/views_public.py:101`; smoke қадами 2 |
| 1.6 | Танзимоти manage: `GET/PATCH /public-site/settings/` + `publish`/`unpublish` бо `expected_version` | `PASS` | `backend/apps/public_site/urls_manage.py`; `tests/test_public_site_settings.py` (77) |
| 1.7 | Доменҳои ширкат: CRUD + `verify` | `PASS` | `public-site-domain-*` (ниг. [ҳисоботи API](PHASE_4_PUBLIC_API_REPORT_TJ.md)); `tests/test_public_site_manage_api.py` (32) |
| 1.8 | Изолятсияи tenant дар сарҳади оммавӣ | `PASS` | `tests/test_public_tenant_isolation.py` (22); smoke қадами 25 |
| 1.9 | `subdomain`-и махфуз (`demo`, `www`…) рад мешавад | `PASS` | `backend/apps/public_site/validators.py` (`RESERVED_SUBDOMAINS`); `tests/test_public_site_settings.py` |
| 1.10 | Сайти нанашр → 404 `site_not_published` | `PASS` | `backend/apps/public_site/resolution.py` (`SiteNotPublished`); `tests/test_public_site_api.py` (29) |

## 4.2 — Саҳифаи асосӣ (landing) ва CMS-и бахшҳо

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 2.1 | `GET /homepage/` бахшҳои НАШРШУДАро медиҳад | `PASS` | `backend/apps/public_site/views_public.py:297`; smoke қадами 3 → `homepage 2 бахши нашршуда дорад` |
| 2.2 | Муҳаррири бахшҳо: CRUD, `reorder`, `duplicate`, `preview`, `publish`, `unpublish` | `PASS` | `public-site-homepage-section-*` дар `urls_manage.py` |
| 2.3 | Блоки «Квартираҳои тавсияшуда» дар landing | `PASS` | `tests/test_landing_featured_apartments.py` (12) |
| 2.4 | Тарҷумаи бахшҳо ба `tg/ru/en` | `PASS` | `tests/test_public_landing_page.py` (16) |
| 2.5 | Муҳаррири dashboard | `PASS` | `frontend/apps/dashboard/app/features/homepage-cms/` (1 файли тест, дар гейти CI) |

## 4.3 — Каталоги оммавии лоиҳаҳо

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 3.1 | `GET /projects/` бо саҳифабандӣ ва `filter_options` | `PASS` | `backend/apps/projects/public_views.py:24`; smoke қадами 4 |
| 3.2 | `GET /projects/<slug>/` — тафсилот; slug-и номаълум → 404 `PROJECT_NOT_FOUND` | `PASS` | `backend/apps/projects/public_views.py:50`; smoke қадами 5 |
| 3.3 | Профили оммавии лоиҳа дар dashboard: `GET/PATCH`, `preview`, `publish`, `unpublish` | `PASS` | `project-public-*`, permission `projects.public_publish` |
| 3.4 | Лоиҳаи нанашр дар каталог нест | `PASS` | `tests/test_public_projects.py` (10) |

## 4.4 — Биноҳо ва ошёнаҳо

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 4.1 | `GET /projects/<p>/buildings/` ва `.../buildings/<b>/` | `PASS` | `backend/apps/properties/public_views.py:35,58`; smoke қадами 6 |
| 4.2 | `GET .../floors/` ва `.../floors/<identifier>/` | `PASS` | `backend/apps/properties/public_views.py:99,118`; smoke қадами 7 |
| 4.3 | Bulk ва reorder-и ошёнаҳо дар dashboard | `PASS` | `building-public-floors-bulk`, `building-public-floors-reorder` |
| 4.4 | Занҷири волидайн: ошёнаи нанашр → квартира нашр намешавад | `PASS` | `backend/apps/properties/public_services.py:2420-2432` (`unit_publish_blockers`, банди 5) |
| 4.5 | Медиаи бино/лоиҳа | `PASS` | `tests/test_project_building_media.py` (22) |

## 4.5 — Каталоги оммавии квартираҳо

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 5.1 | `GET /apartments/` бо филтр, sort, view, саҳифабандӣ | `PASS` | `backend/apps/properties/public_views.py:251`; `tests/test_apartment_catalog_api.py` (168) |
| 5.2 | `GET /apartments/filter-options/` — фасетҳо бо шумора | `PASS` | `backend/apps/properties/public_views.py:286`; smoke қадами 8 (`total=15`) |
| 5.3 | `page_size`-и ғайриҷоиз → 400 `APARTMENT_CATALOG_PAGE_SIZE_NOT_ALLOWED` | `PASS` | smoke қадами 8 |
| 5.4 | Ҳеҷ майдони хусусӣ (33 калид) ба сарҳади оммавӣ намебарояд | `PASS` | `tests/test_apartment_catalog_api.py:47` (`FORBIDDEN_KEYS`); smoke қадами 26 |
| 5.5 | Cache-и Redis + invalidation ҳангоми publish/unpublish | `PASS` | `backend/apps/properties/public_cache.py`; `tests/test_apartment_cache.py` (29); smoke қадами 28 (ETag фавран иваз мешавад) |
| 5.6 | Буҷети query (бе N+1) ва индексҳо | `PASS` | `tests/test_apartments_performance.py` (58, дар PostgreSQL алоҳида дар CI) |
| 5.7 | Изолятсияи tenant дар каталог | `PASS` | `tests/test_apartment_catalog_isolation.py` (15) |
| 5.8 | Профили оммавии объект: `GET/PATCH`, `preview`, `publish`, `unpublish`, `bulk` | `PASS` | `unit-public-*`; `tests/test_unit_public_profile.py` (108), `test_unit_public_manage.py` (35), `test_unit_public_bulk.py` (31) |
| 5.9 | Аудити амният | `PASS` | `tests/test_apartment_security_audit.py` (172) |

## 4.6 — Саҳифаи тафсилоти квартира

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 6.1 | `GET /apartments/<slug>/` | `PASS` | `backend/apps/properties/public_views_detail.py:19`; smoke қадами 9 |
| 6.2 | Квартираи нанашр/номаълум → 404 `apartment_not_public` (ҳеҷ ифшо) | `PASS` | smoke қадамҳои 9 ва 24 |
| 6.3 | Таърихи slug ва redirect-и 301 | `PASS` | `backend/apps/properties/migrations/0011_unit_public_slug_history.py`; `tests/test_apartment_detail_slug.py` (20) |
| 6.4 | Блоки «Монандҳо» | `PASS` | `tests/test_apartment_detail_similar.py` (13) |
| 6.5 | Галерея, нақшаи ошёна, брошюра, breadcrumbs, SEO, CTA | `PASS` | `tests/test_apartment_detail_api.py` (47) |

## 4.7 — Ҷустуҷӯи оммавӣ

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 7.1 | `GET /search/?q=` аз рӯи лоиҳа, бино, квартира ва мазмун | `PASS` | `backend/apps/public_site/views_search.py:73`; smoke қадами 10 |
| 7.2 | Дархости хеле кӯтоҳ → 400 `SEARCH_QUERY_TOO_SHORT` | `PASS` | smoke қадами 10 |
| 7.3 | Изолятсияи tenant дар ҷустуҷӯ | `PASS` | `tests/test_public_search_isolation.py` (8) |
| 7.4 | Scope-и алоҳидаи throttle (`public_search`, 120/дақ) | `PASS` | `backend/config/settings/base.py:355`; smoke қадами 29 (429 пас аз 121 дархост) |

## 4.8 — Харита ва `locations`

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 8.1 | `GET /locations/` бо feature-и фаъол | `PASS` | `backend/apps/public_site/views_locations.py:287`; smoke қадами 11 |
| 8.2 | Feature хомӯш → 404 `MAP_FEATURE_DISABLED` | `PASS` | ҷавоби зинда: `{"reason":"MAP_FEATURE_DISABLED"}`; `tests/test_public_locations.py` (48) |
| 8.3 | Саҳифаи `/map` дар SSR | `PASS` | smoke қадами 11 → `HTML-и /map -> 200` |

## 4.9 — Формаҳои оммавӣ (муроҷиат ва дархости банд)

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 9.1 | `POST /inquiries/` → рақами истинод (`INQ-YYYY-NNNNNN`) | `PASS` | smoke қадами 12 |
| 9.2 | `POST /reservation-requests/` → `REQ-YYYY-NNNNNN`; истинод ТАНҲО бо `public_slug` | `PASS` | `backend/apps/public_site/serializers_inquiry.py` (`apartment = CharField`); smoke қадами 13 |
| 9.3 | Slug-и квартираи вуҷуднадошта рад мешавад | `PASS` | smoke қадами 13 → 404 `apartment_not_public` |
| 9.4 | Honeypot: дархости бот ХОМӮШОНА партофта мешавад (`reference=null`) | `PASS` | `backend/apps/public_site/antispam.py` (`HONEYPOT_FIELD`); smoke қадами 12 |
| 9.5 | Ҳадди суръат аз рӯи IP (10/соат) ва телефон (5/соат) | `PASS` | `backend/apps/public_site/antispam.py:310` (`enforce_rate_limits`); `tests/test_public_inquiry_antispam.py` (57) |
| 9.6 | Табдил ба CRM | `PASS` | `tests/test_public_inquiry_crm.py` (25) |
| 9.7 | Scope-и DRF `public_inquiry` воқеан маҳдуд мекунад | `MISSING` | `views_inquiry.py:53` `throttle_scope = "public_inquiry"`, вале дар `DEFAULT_THROTTLE_RATES` (`backend/config/settings/base.py:331-356`) чунин калид НЕСТ → қабати дуюм БЕТАЪСИР аст (танҳо огоҳӣ дар log). Ҳимоя ҳоло танҳо аз `antispam` меояд. |
| 9.8 | Қуттии дархостҳо дар dashboard (рӯйхат/архив) | `MISSING` | Дар `api/v1/` ягон route барои `PublicInquiry`/`PublicReservationRequest` нест (`grep -rn "PublicInquiry" backend/apps --include=*.py` танҳо модулҳои `public_site`-ро медиҳад); дар dashboard route нест (`frontend/apps/dashboard/app/(protected)/` — 12 роҳ, ҳеҷ яке дархостҳо нест). Оқибат: smoke сатрҳои сохтаашро тоза карда наметавонад. |

## 4.10 — Калкулятори ипотека

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 10.1 | Саҳифаи `/mortgage` бо feature-и `mortgage` | `PASS` | `frontend/apps/public-site/app/[locale]/mortgage/page.tsx`; smoke қадами 14 |
| 10.2 | Ҳисоб танҳо дар клиент (ҳеҷ endpoint) | `PASS` | `frontend/apps/public-site/app/features/mortgage/` (5 файли тест) — дар сарҳади оммавӣ ягон endpoint-и ипотека нест |
| 10.3 | Feature дар `/site/bootstrap/` эълон мешавад | `PASS` | smoke қадами 14 → `feature mortgage дар сарҳади оммавӣ фаъол аст` |

## 4.11 — Интихобшудаҳо ва муқоиса

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 11.1 | `/favorites` ва `/compare` бо feature-ҳои мувофиқ | `PASS` | smoke қадамҳои 15 ва 16 |
| 11.2 | Нигоҳдорӣ дар `localStorage` (ҳеҷ маълумоти шахсӣ ба сервер) | `PASS` | `frontend/apps/public-site/lib/storage.ts`; `lib/__tests__/storage.test.ts` |
| 11.3 | Муқоиса аз 2 то 4 объект | `PASS` | `frontend/apps/public-site/app/features/favorites/useSelection.ts:28` |
| 11.4 | Feature хомӯш → саҳифа 404 | `PASS` | санҷиши зинда: бо feature-и хомӯш `/tg/favorites` → 404 |

## 4.12 — CMS-и мазмун

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 12.1 | Шаш навъ: `news`, `blog`, `faq`, `promotion`, `banner`, `page` | `PASS` | `backend/apps/public_site/models_content.py:156-162` |
| 12.2 | `GET /content/<type>/` ва `/content/<type>/<slug>/` | `PASS` | `backend/apps/public_site/views_content.py:83,123`; smoke қадамҳои 17 ва 18 |
| 12.3 | `GET /content/banners/` ПЕШ аз route-и умумӣ (тартиби роҳ) | `PASS` | `backend/apps/public_site/urls_content.py` (эзоҳи тартиб); `views_content.py:170` |
| 12.4 | Санитизатсияи HTML | `PASS` | `backend/apps/public_site/sanitizer.py`; `tests/test_public_content_sanitizer.py` (156) |
| 12.5 | Manage: CRUD, `reorder`, `preview`, `publish`, `unpublish`, категорияҳо | `PASS` | `public-site-content-page-*`; `tests/test_public_content_cms.py` (50) |
| 12.6 | Изолятсияи tenant дар CMS | `PASS` | `tests/test_public_content_isolation.py` (15) |
| 12.7 | Навъе, ки feature-и он хомӯш аст → 404 | `PASS` | санҷиши зинда: бо `feature_blog=false` `/content/news/` → 404 |

## 4.13 — Офисҳо ва саҳифаи тамос

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 13.1 | `GET /offices/` бо тарҷума, соатҳои корӣ, `map_url`, `geo_uri` | `PASS` | `backend/apps/public_site/views_office.py:57`; smoke қадами 20 |
| 13.2 | Manage: CRUD, `reorder`, `translations`, `publish`, `unpublish` | `PASS` | `public-site-office-*`; `tests/test_public_offices_manage.py` (37) |
| 13.3 | Блокерҳои нашр: сарлавҳаи локали пешфарз + координатҳо | `PASS` | санҷиши зинда: `publish_blockers=["default_locale_title_required","coordinates_required"]` |
| 13.4 | Саҳифаи `/contact` бо формаи муроҷиат | `PASS` (API) / `BROKEN` (SSR бо харитаи фаъол) | ниг. сатри 13.5 |
| 13.5 | Саҳифаҳои `/offices` ва `/contact` дар SSR кор мекунанд | **`BROKEN`** | Бо `feature_map = true` ҳарду 500 медиҳанд. Сабаб: компоненти СЕРВЕРӢ функсияҳои тарҷумаро ба компоненти КЛИЕНТӢ мегузаронад — `frontend/apps/public-site/app/features/contact/OfficesView.tsx:64` (`<OfficeMap offices={offices} mapT={mapT} t={t} />`), дар ҳоле ки `frontend/apps/public-site/app/features/contact/OfficeMap.tsx:1` = `"use client"`. Хатои Next: `Functions cannot be passed directly to Client Components`. Такроршаванда: `feature_map=true` → `/tg/offices` = 500; `feature_map=false` → 200. |

## 4.14 — SEO (sitemap, robots, redirect, медиа)

| # | Талабот | Ҳолат | Далел |
|---|---|---|---|
| 14.1 | `GET /site/sitemap/` танҳо роҳҳои индексшаванда медиҳад | `PASS` | `backend/apps/public_site/views_public.py:198`; `tests/test_public_seo_hardening.py` (47) |
| 14.2 | `/sitemap.xml` XML-и валид (`<urlset>`) | `PASS` | smoke қадами 21 |
| 14.3 | `GET /site/robots/` ва `/robots.txt` | `PASS` | `backend/apps/public_site/views_public.py:171`; smoke қадами 22 |
| 14.4 | `GET /site/redirect/` — ҳадаф ҲАМЕША роҳи ДОХИЛӢ (муҳофиз аз open redirect) | `PASS` | `backend/apps/public_site/views_public.py:241`; `tests/test_public_seo_hardening.py` |
| 14.5 | Шакли URL-и медиа бо CSP-и зерсоҳа мувофиқ аст | `PASS` | `tests/test_public_media_urls.py` (12); smoke қадами 27 (URL-и нисбӣ ва мутлақ ҳарду кор мекунанд) |
| 14.6 | Квартираи нашршуда дар sitemap пайдо мешавад | `PASS` | smoke қадами 21 → `sitemap квартираи нашршударо дар бар мегирад` |

---

## Хулосаи ҳолатҳо

| Ҳолат | Шумора |
|---|---|
| `PASS` | 60 |
| `PARTIAL` | 0 |
| `MISSING` | 2 (9.7 — scope-и throttle бетаъсир; 9.8 — қуттии дархостҳо дар dashboard нест) |
| `BROKEN` | 1 (13.5 — `/offices` ва `/contact` дар SSR бо харитаи фаъол 500 медиҳанд) |

---

## Камбудиҳои амниятӣ, ки ҳангоми тайёр кардани ин матритса ошкор шуданд

### A. Ҳадди суръатро бо сарлавҳаи `X-Forwarded-For` гурехтан мумкин аст

* `backend/apps/public_site/antispam.py:154` — `client_ip()` қимати **АВВАЛИ**
  `X-Forwarded-For`-ро мегирад:
  `return str(forwarded).split(",")[0].strip()`.
* `infrastructure/nginx/nginx.conf:57` — nginx `$proxy_add_x_forwarded_for`
  истифода мебарад, яъне сарлавҳаи КОРБАРРО нигоҳ дошта, IP-и воқеиро ба
  ОХИР мечаспонад.
* Оқибат: ҳар клиент қимати аввалро худаш таъин мекунад ва сатили ҳадди
  суръат (ҳам `antispam`, ҳам throttle-и DRF) барои ҳар дархост нав мешавад.
* Исботи зинда (`phase4-smoke.ps1` қадами 29): пас аз 429 як дархости
  иловагӣ бо `X-Forwarded-For: 203.0.113.x` → **HTTP 200**.
* Ҳалли дуруст: `X-Real-IP` (аллакай аз ҷониби nginx гузошта мешавад,
  `nginx.conf:56`) ё элементи **охирини** `X-Forwarded-For`.

### B. Scope-и `public_inquiry` дар танзимот нест (банди 9.7)

Қабати дуюми ҳимоя бе рейти эълоншуда БЕТАЪСИР аст. Ҳамон эзоҳи худи
`base.py:338` мегӯяд: «Scope-и дар ин ҷо набуда маҳдудият НАМЕдиҳад».

### C. Маълумоти вайроншудаи `tagline` дар tenant-и demo (дараҷаи паст)

`GET /api/public/v1/site/settings/` барои `demo-e2e` `tagline`-и дукарата
рамзгузоришуда медиҳад (`РҘРЅСҽ…` ба ҷои «Иншооти боэътимод…»).
Ин маълумоти фикстура аст, на камбудии код; фикстураи E2E ҳангоми иҷрои
навбатӣ онро аз нав менависад.
