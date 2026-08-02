# Phase 4 — ҳисоботи тестҳо (рақамҳои ВОҚЕӢ)

**Сана:** 2026-08-02 · **Муҳит:** stack-и dev (`docker compose`), backend дар
контейнер, frontend аз `frontend/` дар host.

> Ҳар рақами ин ҳуҷҷат бо фармони НАВИШТАШУДА гирифта шудааст. Ҳеҷ рақам
> тахмин нашудааст. Агар рақам пас аз иҷрои шумо фарқ кунад — маънои он, ки
> маҷмӯа тағйир ёфтааст, на он, ки ҳисобот нодуруст аст.

---

## 1. Backend — pytest

### 1.1 Маҷмӯаи пурра

```bash
docker compose exec -T backend python -m pytest --collect-only -q --no-header \
  | awk -F': ' '/^tests\/.*: [0-9]+$/ {s+=$2; f+=1} END {print "FILES="f" TESTS="s}'
```

| Нишондиҳанда | Қимат |
|---|---|
| Файлҳои тест | **100** |
| Тестҳои ҷамъшуда | **3394** |

### 1.2 Зермаҷмӯаи фазаи 4

```bash
docker compose exec -T backend python -m pytest --collect-only -q --no-header \
  tests/test_public_*.py tests/test_apartment_*.py tests/test_apartments_performance.py \
  tests/test_unit_public_*.py tests/test_landing_featured_apartments.py \
  | awk -F': ' '/^tests\/.*: [0-9]+$/ {s+=$2; f+=1} END {print "FILES="f" TESTS="s}'
```

| Гурӯҳ | Файлҳо | Тестҳо |
|---|---|---|
| `test_public_*` | 26 | 969 |
| `test_apartment_*` (+ `test_apartments_performance`) | 8 | 522 |
| `test_unit_public_*` | 3 | 174 |
| `test_landing_featured_apartments` | 1 | 12 |
| **Ҳамагӣ фазаи 4** | **38** | **1677** |
| Ҳиссаи фазаи 4 аз маҷмӯаи пурра | — | **49.4 %** |

### 1.3 Тақсимот аз рӯи файл

| Файл | Тестҳо | Зерфаза |
|---|---|---|
| `tests/test_public_site_resolution.py` | 60 | 4.1 |
| `tests/test_public_site_settings.py` | 77 | 4.1 |
| `tests/test_public_site_api.py` | 29 | 4.1 |
| `tests/test_public_site_manage_api.py` | 32 | 4.1 |
| `tests/test_public_tenant_isolation.py` | 22 | 4.1 |
| `tests/test_public_landing_page.py` | 16 | 4.2 |
| `tests/test_landing_featured_apartments.py` | 12 | 4.2 |
| `tests/test_public_projects.py` | 10 | 4.3 |
| `tests/test_public_buildings.py` | 9 | 4.4 |
| `tests/test_public_catalog_contract.py` | 29 | 4.4/4.5 |
| `tests/test_apartment_catalog_api.py` | 168 | 4.5 |
| `tests/test_apartment_catalog_isolation.py` | 15 | 4.5 |
| `tests/test_apartment_cache.py` | 29 | 4.5 |
| `tests/test_apartments_performance.py` | 58 | 4.5 |
| `tests/test_apartment_security_audit.py` | 172 | 4.5 |
| `tests/test_unit_public_profile.py` | 108 | 4.5 |
| `tests/test_unit_public_manage.py` | 35 | 4.5 |
| `tests/test_unit_public_bulk.py` | 31 | 4.5 |
| `tests/test_apartment_detail_api.py` | 47 | 4.6 |
| `tests/test_apartment_detail_similar.py` | 13 | 4.6 |
| `tests/test_apartment_detail_slug.py` | 20 | 4.6 |
| `tests/test_public_search_api.py` | 74 | 4.7 |
| `tests/test_public_search_isolation.py` | 8 | 4.7 |
| `tests/test_public_locations.py` | 48 | 4.8 |
| `tests/test_public_inquiry_api.py` | 41 | 4.9 |
| `tests/test_public_inquiry_antispam.py` | 57 | 4.9 |
| `tests/test_public_inquiry_crm.py` | 25 | 4.9 |
| `tests/test_public_reservation_request_api.py` | 37 | 4.9 |
| `tests/test_public_content_cms.py` | 50 | 4.12 |
| `tests/test_public_content_public_api.py` | 43 | 4.12 |
| `tests/test_public_content_sanitizer.py` | 156 | 4.12 |
| `tests/test_public_content_isolation.py` | 15 | 4.12 |
| `tests/test_public_offices_api.py` | 19 | 4.13 |
| `tests/test_public_offices_manage.py` | 37 | 4.13 |
| `tests/test_public_contact_page.py` | 9 | 4.13 |
| `tests/test_public_seo_hardening.py` | 47 | 4.14 |
| `tests/test_public_media_urls.py` | 12 | 4.14 |
| `tests/test_public_site_sitemap_apartments.py` | 7 | 4.14 |

---

## 2. Frontend — vitest

Фармонҳо аз феҳристи `frontend/`.

| Workspace | Фармон | Файлҳо | Тестҳо |
|---|---|---|---|
| `@buildhub/public-site` | `npm run --workspace=@buildhub/public-site test:components` | **69** | **1117** |
| `@buildhub/dashboard` | `npm run --workspace=@buildhub/dashboard test:components` | **79** | **1294** |
| `@buildhub/i18n` | `npm run --workspace=@buildhub/i18n test` | **10** | **145** |
| `@buildhub/api-client` | `npm run --workspace=@buildhub/api-client test` | **2** | **51** |
| **Ҳамагӣ** | | **160** | **2607** |

### 2.1 Зермаҷмӯаҳои ошкори фазаи 4 (маҳз онҳое, ки CI ҷудо медавонад)

| Фармон | Файлҳо | Тестҳо |
|---|---|---|
| `dashboard test:components -- app/features/building-public app/features/homepage-cms app/features/offices app/features/project-public app/features/public-content app/features/unit-public app/features/website-settings` | **11** | **140** |
| `i18n test -- src/public/__tests__` | **8** | **99** |
| `public-site test:components -- app/components/__tests__ app/features/{apartments,apartment-detail,compare,contact,content,favorites,inquiry,map,mortgage,search} lib/__tests__` | **69** | **1117** |

> Филтри `public-site` тамоми 69 файли workspace-ро мегирад — сайти оммавӣ
> тамоман маҳсули фазаи 4 аст, бинобар ин ҳеҷ файли берун аз рӯйхат нест.
> Ин ҳолати дуруст аст: ҳар файли нав ҳатман ба яке аз ин феҳристҳо меафтад.

---

## 3. E2E — Playwright

Фармонҳо аз `frontend/`; рақамҳо аз `--list` (яъне маҷмӯаи ВОҚЕАН ҷамъшуда).

| Маҷмӯа | Фармон | Файлҳо | Тестҳо |
|---|---|---|---|
| Пурра | `npx playwright test --list` | **41** | **186** |
| `e2e/apartments` (4.5) | `npx playwright test e2e/apartments --list` | **5** | **52** |
| `e2e/public` (4.1–4.4) | `npx playwright test e2e/public --list` | **7** | **31** |
| `e2e/crm` (фазаи 3) | `npx playwright test e2e/crm --list` | **17** | **75** |
| `@slow-ci` (CPU x20) | `npx playwright test --grep "@slow-ci" --list` | **11** | **16** (аз он 13 дар `e2e/crm`) |

Ҳамин рақамҳо ҳамчун `--min-total` / `--min-crm` дар
`.github/workflows/ci.yml` гузошта шудаанд — ниг.
[`PHASE_4_CI_REPORT_TJ.md`](PHASE_4_CI_REPORT_TJ.md).

---

## 4. Smoke-и фазаи 4 — `infrastructure/scripts/phase4-smoke.ps1`

30 қадам бар зидди stack-и ЗИНДА. Се иҷрои ҳатмӣ (гейт):

| # | Фармон | Натиҷа | Exit |
|---|---|---|---|
| 1 | `phase4-smoke.ps1` | **85 санҷиш PASS, 3 FAIL** · cleanup OK · 0 боқимонда | 1 |
| 2 | `phase4-smoke.ps1 -FailAfterStep 15` | **43 санҷиш PASS, 1 FAIL** (маҳз хатои ҚАСДОНА) · cleanup OK · 0 боқимонда | 1 |
| 3 | `phase4-smoke.ps1` | **85 санҷиш PASS, 3 FAIL** · cleanup OK · 0 боқимонда | 1 |

### 4.1 Се нокомии такроршаванда (ҳамааш камбудии МАҲСУЛ, на скрипт)

| Нокомӣ | Сабаб | Ҳуҷҷат |
|---|---|---|
| `HTML-и /contact -> 500` | `OfficesView.tsx:64` функсияҳои `t`/`mapT`-ро ба компоненти клиентии `OfficeMap.tsx` мегузаронад | Матритса, банди 13.5 |
| `HTML-и /offices -> 500` | ҳамон сабаб; танҳо ҳангоми `feature_map = true` пайдо мешавад | Матритса, банди 13.5 |
| `ҳадди суръат бо X-Forwarded-For гурехта мешавад` | `antispam.py:154` элементи АВВАЛИ XFF-ро мегирад, nginx бошад онро илова мекунад | Матритса, «Камбудиҳои амниятӣ», банди A |

### 4.2 Чиро иҷрои fault-injection исбот кард

```
FAIL  хатои қасдона пас аз қадами 15 (-FailAfterStep 15)
      cleanup: саҳифаи мазмун … нест карда шуд (HTTP 204)
      cleanup: офис … нест карда шуд (HTTP 204)
      cleanup: квартира … аз нашр гирифта шуд
      cleanup: квартира … бойгонӣ шуд
      cleanup: ошёна … аз нашр гирифта шуд
      cleanup: бино … аз нашр гирифта шуд
      cleanup: файли … нест карда шуд (HTTP 204)
      cleanup: танзимот барқарор шуд (8 майдон)
      cleanup: 0 объекти маркердор бо маркери SMOKE4-… монд
PHASE-4 SMOKE: FAIL (43 санҷиш гузашт; cleanup=OK; marker=SMOKE4-…)
```

Яъне: ҳатто ҳангоми қатъи ногаҳонӣ дар мобайни ҷараён `finally` ҳамаи
объектҳои маркердорро тоза мекунад, танзимоти сайтро ба snapshot бармегардонад
ва ошкоро тасдиқ мекунад, ки **0** объекти маркердор мондааст.

### 4.3 Он чи smoke мепӯшонад (30 қадам)

| # | Қадам | # | Қадам |
|---|---|---|---|
| 1 | саломатӣ + login | 16 | муқоиса |
| 2 | ҳалли tenant (subdomain, path-slug, host-и бегона) | 17 | блог/хабарҳо |
| 3 | саҳифаи асосӣ | 18 | FAQ |
| 4 | каталоги лоиҳаҳо | 19 | тамос |
| 5 | тафсилоти лоиҳа | 20 | офисҳо |
| 6 | бино | 21 | sitemap |
| 7 | ошёна | 22 | robots |
| 8 | каталоги квартираҳо + фасетҳо + филтр | 23 | пешнамоиш |
| 9 | тафсилоти квартира | 24 | publish/unpublish + 409 |
| 10 | ҷустуҷӯ | 25 | изолятсияи tenant |
| 11 | харита/locations | 26 | набудани майдонҳои хусусӣ |
| 12 | муроҷиат + honeypot | 27 | медиа |
| 13 | дархости банд + slug-и бегона | 28 | invalidation-и cache (ETag, 304) |
| 14 | ипотека | 29 | ҳадди суръат (429 + барқароршавӣ) |
| 15 | интихобшудаҳо | 30 | омодагии тозакунӣ |

### 4.4 Маҳдудияти маълуми иҷрои такрорӣ

Ҳар иҷро 4 дархости формаи оммавӣ мефиристад; antispam аз рӯи IP 10 дархост
дар СОАТ иҷозат медиҳад. Дар CI ин ҳеҷ гоҳ маҳдудият нест (ҳар job Redis-и
тоза мегирад). Дар stack-и dev пеш аз иҷрои такрорӣ:

```bash
docker compose exec redis sh -lc "redis-cli --scan --pattern '*public-inquiry*' | xargs -r redis-cli del"
```

---

## 5. Хулоса

| Қабат | Тестҳо | Ҳолат |
|---|---|---|
| Backend (фазаи 4) | 1677 | ҷамъ мешаванд ва дар CI ҳатмӣ гардонида шудаанд |
| Frontend component | 2607 (аз он ҷумла 1117-и сайти оммавӣ) | сабз |
| E2E | 186 (52 каталог + 31 сайти оммавӣ + 75 CRM + …) | ҳадҳо дар CI мувофиқи маҷмӯаи воқеӣ |
| Smoke-и зинда | 30 қадам / 88 санҷиш | 85 PASS, 3 FAIL — ҳар се камбудии ҳуҷҷатнокшудаи маҳсул |
