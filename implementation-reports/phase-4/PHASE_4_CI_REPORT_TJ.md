# Phase 4 — ҳисоботи CI

**Файл:** `.github/workflows/ci.yml` · **Сана:** 2026-08-02

**Тасдиқи синтаксис** (ҳатмӣ пас аз ҳар таҳрир):

```bash
python -c "import yaml, io; yaml.safe_load(io.open('.github/workflows/ci.yml', encoding='utf-8')); print('yaml.safe_load OK')"
```
→ `yaml.safe_load OK`

---

## 1. Job-ҳо

| Job | Мақсад | Гейтҳои фазаи 4 |
|---|---|---|
| `backend` | lint, mypy, migration, pytest+coverage, OpenAPI, pip-audit | **нав:** «Phase 4 — public website suite must exist» |
| `backend-tests-postgres` | маҷмӯаи пурра дар PostgreSQL (docker) | «Phase 4.5 — performance and DB-constraint gates» |
| `frontend` | script-guard, unit, component, typecheck, lint, build, npm-audit | **нав:** «Component tests (Phase 4 public website, explicit paths)» |
| `frontend-e2e` | stack-и зинда + Playwright | `e2e/public`, `e2e/apartments`, `@slow-ci`, маҷмӯаи пурра |
| `production-smoke` | stack-и ба production монанд (порти 8091) | **нав:** «Phase 4 smoke — public website against the prod-like stack» |
| `docker-build` | тасдиқи compose + build-и се image | `frontend-public` |

> **ЭЗОҲИ 4.15 оид ба `docker-build`.** Ин job то аудити ниҳоӣ СУРХ буд ва
> маҳаллӣ ноаён монд: `docker compose build` қабати `RUN npm run build`-ро аз
> КЭШ мегирифт (`#21 CACHED`), дар ҳоле ки дар CI кэш нест. Сабаб —
> `assetPrefix`-и шакли роҳ, ки Next 15/16 қабул намекунад. Тафсилот ва
> тасдиқи амалӣ дар [`PHASE_4_15_AUDIT_TJ.md`](PHASE_4_15_AUDIT_TJ.md) §2.4.1.
>
> **Қоидаи амалиётӣ, ки аз ин бармеояд:** барои тасдиқи маҳаллии ин job
> фармони ХУДИ CI лозим аст (`docker build …`), на `docker compose build`.

---

## 2. Гейти нави backend

**Қадам:** `Phase 4 — public website suite must exist (explicit files, 4.1–4.13)`
(`ci.yml:40`).

### Чаро он лозим аст

Қадами `pytest --cov=apps` ҳамаро медавонад, вале **нест шудани ЯК файли
тест ХОМӮШОНА мегузарад**: pytest файли набударо намебинад ва танҳо камтар
тест ҷамъ мекунад — гейт сабз мемонад, ҳол он ки сарҳади оммавӣ умуман
санҷида нашудааст.

### Чӣ тавр он кор мекунад

* **38 файл ОШКОРО номбар мешавад** — файли гумшуда фавран
  `ERROR: file or directory not found` медиҳад.
* `--collect-only` истифода мешавад, на иҷрои такрорӣ (тестҳо аллакай дар
  қадами боло давидаанд) — вақти CI дучанд намешавад.
* Ҳеҷ pipe нест: қадами оддии `run:` `pipefail` НАДОРАД, ва
  `pytest … | tee` хатои pytest-ро гум мекард.
* Ду ҳад санҷида мешавад:

| Ҳад | Қимат | Қимати воқеӣ (2026-08-02) |
|---|---|---|
| `collected` | ≥ **1600** | 1725 |
| `files` | ≥ **38** | 38 |

Ҳадҳо каме пасттар аз воқеӣ нестанд — `files` маҳз ба 38 баробар аст, то ҳар
нест шудани файл фавран сурх шавад; `collected` каме фосила дорад, то илова
кардани тест гейтро нашиканад.

### Рӯйхати файлҳо

`test_public_buildings`, `test_public_catalog_contract`, `test_public_contact_page`,
`test_public_content_cms`, `test_public_content_isolation`,
`test_public_content_public_api`, `test_public_content_sanitizer`,
`test_public_inquiry_antispam`, `test_public_inquiry_api`, `test_public_inquiry_crm`,
`test_public_landing_page`, `test_public_locations`, `test_public_media_urls`,
`test_public_offices_api`, `test_public_offices_manage`, `test_public_projects`,
`test_public_reservation_request_api`, `test_public_search_api`,
`test_public_search_isolation`, `test_public_seo_hardening`, `test_public_site_api`,
`test_public_site_manage_api`, `test_public_site_resolution`,
`test_public_site_settings`, `test_public_site_sitemap_apartments`,
`test_public_tenant_isolation`, `test_apartment_cache`, `test_apartment_catalog_api`,
`test_apartment_catalog_isolation`, `test_apartment_detail_api`,
`test_apartment_detail_similar`, `test_apartment_detail_slug`,
`test_apartment_security_audit`, `test_apartments_performance`,
`test_landing_featured_apartments`, `test_unit_public_bulk`,
`test_unit_public_manage`, `test_unit_public_profile`.

---

## 3. Гейти алоҳидаи PostgreSQL

**Қадам:** `Phase 4.5 — performance and DB-constraint gates (named, PostgreSQL)`
(`ci.yml:125`) — `tests/test_apartments_performance.py` ва
`tests/test_unit_public_profile.py` бо номи ОШКОР дар PostgreSQL.

Он маҳз он чизеро месанҷад, ки ТАНҲО дар PostgreSQL маъно дорад: нақшаи
`EXPLAIN (ANALYZE, BUFFERS)`, инвентари индексҳо (`pg_indexes`) ва
маҳдудиятҳои сатҳи база (`UniqueConstraint(Lower(...))`, `CheckConstraint`).

---

## 4. Гейти нави frontend

**Қадам:** `Component tests (Phase 4 public website, explicit paths)`
(`ci.yml:182`).

Се фармони ОШКОР бо роҳҳои мушаххас. `--passWithNoTests` дар ҳеҷ ҷо гузошта
нашудааст, бинобар ин филтре, ки ҳеҷ файл наёфт, vitest-ро бо хато мебарорад
— нест/номивазшавии феҳрист фавран сурх мешавад.

| Workspace | Роҳҳо | Файлҳо | Тестҳо |
|---|---|---|---|
| `@buildhub/public-site` | `app/components/__tests__`, `app/features/{apartments, apartment-detail, compare, contact, content, favorites, inquiry, map, mortgage, search}`, `lib/__tests__` | 78 | 1220 |
| `@buildhub/dashboard` | `app/features/{building-public, homepage-cms, offices, project-public, public-content, unit-public, website-settings}` | 11 | 140 |
| `@buildhub/i18n` | `src/public/__tests__` | 8 | 99 |

**Ҳеҷ `--if-present`, ҳеҷ warning-only.** Пеш аз ҳамаи гейтҳо қадами
`Guard — required scripts must exist` меравад:

```
node scripts/verify-required-scripts.mjs --self-test
node scripts/verify-required-scripts.mjs
```

Натиҷаи воқеӣ:

```
SELF-TEST OK: script-и набуда ошкор мешавад -> @buildhub/dashboard: script-и ҳатмии «script-that-must-not-exist» мавҷуд нест …
OK: ҳамаи script-ҳои ҳатмӣ мавҷуданд (@buildhub/api-client: test, typecheck; @buildhub/i18n: test; @buildhub/dashboard: test:components, typecheck, lint, build; @buildhub/public-site: test:components, typecheck, build)
```

---

## 5. Гейтҳои E2E

Ҳадҳо аз `npx playwright test --list`-и **ВОҚЕӢ** гирифта шудаанд
(2026-08-02, аз `frontend/`):

| Иҷро | Фармон | Ҳисобот | `--min-total` | `--min-crm` | `--max-flaky` | Воқеӣ |
|---|---|---|---|---|---|---|
| Пурра | `npx playwright test` | `results-full.json` | **191** | **75** | — | 191 тест / 42 файл, 75 дар `e2e/crm` |
| Сайти оммавӣ | `npx playwright test e2e/public` | `results-public.json` | **36** | 0 | **0** | 36 тест / 8 файл (2026-08-03) |
| Каталоги квартираҳо | `npx playwright test e2e/apartments` | `results-apartments.json` | **52** | 0 | — | 52 тест / 5 файл |
| `@slow-ci` (CPU x20) | `npx playwright test --grep "@slow-ci"` | `results-slow-ci.json` | **16** | **13** | **0** | 16 тест / 11 файл, 13 дар `e2e/crm` |

`check-playwright-results.mjs` танҳо ба `exit 0` бовар намекунад: он ҳам
хатоҳои глобалӣ, ҳам `stats.unexpected`, ҳам skip-и `e2e/crm`, ҳам кам шудани
шумора ва ҳам flaky-ро ба FAIL табдил медиҳад.

---

## 6. Гейти нави production-smoke

**Қадам:** `Phase 4 smoke — public website against the prod-like stack`
(`ci.yml:462`):

```yaml
run: pwsh -File infrastructure/scripts/phase4-smoke.ps1 -BaseUrl http://localhost:8091
```

Он маҳз пас аз `Phase 3 smoke` меравад ва ҳамон қарордодро истифода мебарад:
`-BaseUrl` сарчашмаи ҲАМАИ URL-ҳост, ҳеҷ `|| true` нест, худи скрипт дар FAIL
низ тозакуниро иҷро карда, exit-и ғайрисифр медиҳад.

### 6.1 Тағйири ҲАТМИИ `.env.prodtest`

`DJANGO_ALLOWED_HOSTS` бо `.localhost` пурра карда шуд (`ci.yml:398`):

```
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,nginx,backend,.localhost
```

Сабаб: сайти оммавӣ tenant-ро аз **зерсоҳа** ҳал мекунад
(`<subdomain>.localhost`). Бе ин элемент Django ҳар чунин дархостро бо
`400 Bad Request` рад мекунад ва smoke маҳз дар қадами ҳалли tenant меафтод.
`PUBLIC_BASE_DOMAINS` танзими иловагӣ намехоҳад: `docker-compose.yml`
пешфарзи `localhost`-ро медиҳад, ва nginx блоки
`server_name ~^(?<sub>[a-z0-9-]+)\.localhost$` (`nginx.conf:141`) аллакай ҳаст.

### 6.2 Antispam дар CI

Smoke 4 дархости формаи оммавӣ мефиристад, ҳадди IP бошад 10/соат. Дар CI ин
ҳеҷ гоҳ маҳдудият нест: ҳар job Redis-и ТОЗА мегирад.

---

## 7. Натиҷаҳои иҷрои маҳаллии smoke (гейти се иҷро)

| # | Фармон | PASS | FAIL | Cleanup | Боқимонда | Exit |
|---|---|---|---|---|---|---|
| 1 | `phase4-smoke.ps1` | 85 | 3 | OK | 0 | 1 |
| 2 | `phase4-smoke.ps1 -FailAfterStep 15` | 43 | 1 (қасдона) | OK | 0 | 1 |
| 3 | `phase4-smoke.ps1` | 85 | 3 | OK | 0 | 1 |

**Ҳар се нокомии такроршаванда камбудии МАҲСУЛанд, на камбудии скрипт:**

1. `HTML-и /contact -> 500` ва `HTML-и /offices -> 500` — регрессияи RSC
   (функсия аз компоненти серверӣ ба клиентӣ). **БАСТА** дар ҳамин шоха:
   `OfficesView.tsx` акнун ба сарҳади клиент танҳо қимати
   серияликунонидашаванда мегузаронад.
2. `ҳадди суръат бо X-Forwarded-For гурехта мешавад` — калиди сатил аз
   элементи АВВАЛИ XFF гирифта мешуд, дар ҳоле ки nginx онро ИЛОВА мекунад
   (`nginx.conf:57`). **БАСТА** дар `3f56fc1`: `apps/common/utils/net.py::client_ip`
   элементи ОХИРИН → `X-Real-IP` → `REMOTE_ADDR` мегирад, ва DRF
   `NUM_PROXIES=1` ҳангоми `TRUSTED_PROXY`.
3. Scope-и `public_inquiry` бе rate. **БАСТА** дар аудити 4.15, плюс system
   check-и Django, ки ҳар scope-и бе rate-ро дар `manage.py check` хато мекунад.

> **ИСЛОҲИ НАШРИ АВВАЛИ ИН БАХШ.** Он менавишт: «То ислоҳи онҳо job-и
> `production-smoke` дар CI СУРХ хоҳад буд — ва ин рафтори ДУРУСТ аст». Ин
> ҷумла хатарнок буд: тим ба сурх будани як job-и ҲАТМӢ одат мекард ва
> нокомии ВОҚЕИИ ояндаи ҳамон job ҳамчун «маълум ва интизорӣ» нодида
> мемонд. Ғайр аз ин банди 1 коди `mapT={mapT}`-ро иқтибос мекард, ки дар
> ТАМОМИ таърихи repo ҳеҷ гоҳ набудааст (`git log -S` → холӣ).
> Ҳолати ҳозира: ҳар се банд БАСТА ва `production-smoke` бояд САБЗ бошад.

---

## 8. Он чи қасдан ТАҒЙИР ДОДА НАШУД

* `concurrency` ва триггерҳо (`main`, `feat/**`, `fix/**`, `pull_request`) —
  ҳамон.
* `check-playwright-results.mjs` ва `verify-required-scripts.mjs` тағйир дода
  нашуданд: ҳарду аллакай ҳамаи талаботи фазаи 4-ро мепӯшонанд
  (`@buildhub/public-site` дар рӯйхати ҲАТМӢ аст).
* Job-и `docker-build` — `frontend-public` аллакай сохта мешавад.
