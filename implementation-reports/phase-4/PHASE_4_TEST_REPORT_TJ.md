# Phase 4 — ҳисоботи тестҳо (рақамҳои ВОҚЕӢ)

**Сана:** 2026-08-03 (пас аз аудити 4.15 ва ислоҳҳо) · **Муҳит:** backend дар
`backend/.venv` ва дар контейнер, frontend аз `frontend/` дар host.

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
| Файлҳои тест | **102** |
| Тестҳои ҷамъшуда | **3442** |

### 1.2 Зермаҷмӯаи фазаи 4

```bash
docker compose exec -T backend python -m pytest --collect-only -q --no-header \
  tests/test_public_*.py tests/test_apartment_*.py tests/test_apartments_performance.py \
  tests/test_unit_public_*.py tests/test_landing_featured_apartments.py \
  | awk -F': ' '/^tests\/.*: [0-9]+$/ {s+=$2; f+=1} END {print "FILES="f" TESTS="s}'
```

| Гурӯҳ | Файлҳо | Тестҳо |
|---|---|---|
| `test_public_*` | 28 | 1017 |
| `test_apartment_*` (+ `test_apartments_performance`) | 8 | 522 |
| `test_unit_public_*` | 3 | 174 |
| `test_landing_featured_apartments` | 1 | 12 |
| **Ҳамагӣ фазаи 4** | **40** | **1725** |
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
| `@buildhub/public-site` | `npm run --workspace=@buildhub/public-site test:components` | **78** | **1220** |
| `@buildhub/dashboard` | `npm run --workspace=@buildhub/dashboard test:components` | **80** | **1311** |
| `@buildhub/i18n` | `npm run --workspace=@buildhub/i18n test` | **10** | **148** |
| `@buildhub/api-client` | `npm run --workspace=@buildhub/api-client test` | **2** | **53** |
| **Ҳамагӣ** | | **170** | **2732** |

### 2.1 Зермаҷмӯаҳои ошкори фазаи 4 (маҳз онҳое, ки CI ҷудо медавонад)

| Фармон | Файлҳо | Тестҳо |
|---|---|---|
| `dashboard test:components -- app/features/building-public app/features/homepage-cms app/features/offices app/features/project-public app/features/public-content app/features/unit-public app/features/website-settings` | **12** | **157** |
| `i18n test -- src/public/__tests__` | **8** | **100** |
| `public-site test:components -- app/components/__tests__ app/features/{apartments,apartment-detail,compare,contact,content,favorites,inquiry,map,mortgage,search} lib/__tests__` | **78** | **1220** |

> Филтри `public-site` тамоми 78 файли workspace-ро мегирад — сайти оммавӣ
> тамоман маҳсули фазаи 4 аст, бинобар ин ҳеҷ файли берун аз рӯйхат нест.
> Ин ҳолати дуруст аст: ҳар файли нав ҳатман ба яке аз ин феҳристҳо меафтад.

---

## 3. E2E — Playwright

Фармонҳо аз `frontend/`; рақамҳо аз `--list` (яъне маҷмӯаи ВОҚЕАН ҷамъшуда).

| Маҷмӯа | Фармон | Файлҳо | Тестҳо |
|---|---|---|---|
| Пурра | `npx playwright test --list` | **42** | **191** |
| `e2e/apartments` (4.5) | `npx playwright test e2e/apartments --list` | **5** | **52** |
| `e2e/public` (4.1–4.14) | `npx playwright test e2e/public --list` | **8** | **36** |
| `e2e/crm` (фазаи 3) | `npx playwright test e2e/crm --list` | **17** | **75** |
| `@slow-ci` (CPU x20) | `npx playwright test --grep "@slow-ci" --list` | **11** | **16** (аз он 13 дар `e2e/crm`) |

Ҳамин рақамҳо ҳамчун `--min-total` / `--min-crm` дар
`.github/workflows/ci.yml` гузошта шудаанд — ниг.
[`PHASE_4_CI_REPORT_TJ.md`](PHASE_4_CI_REPORT_TJ.md).

---

## 4. Smoke-и фазаи 4 — `infrastructure/scripts/phase4-smoke.ps1`

30 қадам бар зидди stack-и ЗИНДА (`docker compose`, порти 8081, image-ҳо аз
коди ҷорӣ АЗ НАВ СОХТА шудаанд — код дар image *baked* аст, бинобар ин бе
`docker compose build` санҷиш коди кӯҳнаро месанҷид).

| # | Фармон | Натиҷа | Exit |
|---|---|---|---|
| 1 | `phase4-smoke.ps1 -BaseUrl http://localhost:8081` | **PASS — 92 санҷиш**, 30 қадам · cleanup OK · **0 боқимонда** | 0 |
| 2 | `phase4-smoke.ps1 -FailAfterStep 15` | **FAIL** — 47 санҷиш то хатои ҚАСДОНА · cleanup OK · **0 боқимонда** | 1 |
| 3 | `phase4-smoke.ps1 -SelfTest` | **PASS** — ҳар 8 тасдиқ бо додаи дидаю дониста нодуруст FAIL дод | 0 |

### 4.0 Иҷро дар stack-и ба production монанд (пойгоҳи ТОЗА)

Ин муҳит job-и `production-smoke`-и CI-ро айнан такрор мекунад:
`docker-compose.yml + prod.yml + prod.test.yml`, порти 8091, база аз СИФР
(`migrate` + `seed_foundation/property_inventory/sales_crm --demo`).

| # | Фармон | Натиҷа | Exit |
|---|---|---|---|
| 1 | `phase4-smoke.ps1 -BaseUrl http://localhost:8091` | **PASS — 92 санҷиш**, cleanup OK, 0 боқимонда | 0 |
| 2 | ҳамон фармон дубора | **PASS — 92 санҷиш** (идемпотентӣ) | 0 |
| 3 | `-FailAfterStep 15` | **FAIL** — 44 санҷиш, cleanup OK, 0 боқимонда | 1 |

> Маҳз ҳамин муҳит камбудиеро ошкор кард, ки stack-и dev пинҳон мекард:
> скрипт се шарти publish-ро ФАРЗ мекард. Ниг.
> [`PHASE_4_15_AUDIT_TJ.md`](PHASE_4_15_AUDIT_TJ.md) §2.4.2.

### 4.1 Ислоҳи нашри аввали ин бахш

Нашри аввал «85 санҷиш PASS, 3 FAIL» менавишт ва се нокомиро ҳамчун
«камбудии маҳсули ҳуҷҷатнокшуда» шарҳ медод. Ин рақамҳо ва ду аз он се банд
НОДУРУСТ буданд:

* `HTML-и /contact -> 500` ва `HTML-и /offices -> 500` — иқтибоси
  `OfficesView.tsx:64` бо `mapT={mapT}` дар ТАМОМИ таърихи repo ҳеҷ гоҳ
  набудааст (`git log -S "mapT={mapT}"` → холӣ). Регрессияи RSC воқеан вуҷуд
  дошт, вале ҳамон вақт аллакай ислоҳ шуда буд.
* `ҳадди суръат бо X-Forwarded-For гурехта мешавад` — ислоҳ дар `3f56fc1`.

Иҷрои ҲОЗИРА бар зидди stack-и аз нав сохташуда 92 санҷишро ПУРРА мегузарад,
аз ҷумла маҳз ҳамон қадамҳои `/contact`, `/offices` ва ҳадди суръат.

### 4.1.1 Чаро шумораи санҷишҳо аз 88 ба 92 расид

Аудити 4.15 дар худи скрипт ду тасдиқи КӮР ёфт ва онҳо иваз шуданд:

* қадами 2 — шарти `-or`, ки дар PowerShell ҳамеша `$true` мешуд, яъне
  «bootstrap ширкати дурустро дод» ҲЕҶ ГОҲ намегазашт;
* қадами 11 — `locations/` танҳо HTTP 200-ро месанҷид ва «сохтори ҷавобро
  дод» мегуфт; ҳоло маҳз офиси ҳамин run ва маркази харита талаб мешаванд.

Илова бар ин реҷаи `-SelfTest` пайдо шуд: он ҳар тасдиқро бо додаи дидаю
дониста нодуруст мегузаронад ва талаб мекунад, ки FAIL диҳад. Ҳарду гейт дар
CI ҳатмӣ шуданд (`production-smoke`).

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
| Backend (ҳама) | **3442** дар 102 файл | сабз (SQLite ва PostgreSQL) |
| Backend (фазаи 4) | **1725** дар 40 файл | ҷамъ мешаванд ва дар CI ҳатмӣ гардонида шудаанд |
| Frontend component | **2732** = dashboard 1311 + public-site 1220 + api-client 53 + i18n 148 | сабз |
| E2E | **191** дар 42 файл (52 каталог + 36 сайти оммавӣ + 75 CRM + …) | ҳадҳои `ci.yml` айнан ба маҷмӯаи воқеӣ баробаранд ва акнун ДУТАРАФА санҷида мешаванд |
| Smoke-и зинда | 30 қадам / **92 санҷиш** | **PASS**, exit 0, 0 боқимонда |
| Smoke — fault injection | `-FailAfterStep 15` | **FAIL** бо exit 1, cleanup OK, 0 боқимонда |
| Smoke — self-test | `-SelfTest` | **PASS** — ҳар 8 тасдиқ бо додаи нодуруст FAIL дод |

Ҳамаи рақамҳои боло дар як дарахти корӣ (`feat/phase-4-final-integration`)
пас аз ислоҳҳои аудити 4.15 гирифта шудаанд. Ҳар як бо фармони навишташуда
такроршаванда аст.
