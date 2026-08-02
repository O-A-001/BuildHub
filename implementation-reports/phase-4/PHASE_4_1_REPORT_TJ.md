# Phase 4.1 — Public Website Foundation: Ҳисоботи ниҳоӣ

Сана: 2026-07-30. Шоха: `feat/phase-4-1-public-website-foundation`
(base: `main` @ `dfd5394`, Phase 3 CLOSED).
Қарордод: [PHASE_4_1_DISCOVERY_TJ.md](PHASE_4_1_DISCOVERY_TJ.md).

## 1. Статус

**ҲАМАИ ГЕЙТҲО САБЗ.** Backend (220 тести нав), frontend public-site (63
vitest), UI-и идоракунӣ дар dashboard (14 vitest), infra (compose/nginx/CI) ва
E2E smoke (15 тести нави Playwright бар зидди stack-и зиндаи docker) — ҳама
тасдиқшуда бо фармонҳои воқеӣ (§7).

## 2. Baseline

* `main` @ `dfd5394` (tag `phase-3-sales-crm-complete`), CI-и Phase 3 пурра
  blocking (6 job).
* Пеш аз 4.1: `frontend/apps/public-site` танҳо stub; модели Domain вуҷуд
  надошт; nginx як server block дошт.
* Stack-и корӣ: `http://localhost:8081` (docker compose, 10 сервис healthy —
  акнун бо `frontend-public`).

## 3. Хулосаи татбиқ

| Қабат | Мазмун |
|---|---|
| Модел (A1) | `apps/public_site`: `PublicSiteSettings` (OneToOne ба Company, lazy `ensure_site_settings`, ҲЕҶ ГОҲ худкор publish), `CompanyDomain` (token-и verification аз `secrets`, ҳеҷ гоҳ ба API), `PublicNavigationItem` (умқ ≤2, ROUTE_ALLOWLIST, external танҳо http/https) |
| Manage API (A1) | `/api/v1/public-site/` — settings GET/PATCH (`LockedVersionMixin`, `expected_version` ҳатмӣ), publish/unpublish transactional бо валидатсияи §25, domains CRUD+verify, navigation CRUD; 5 иҷозати нав `public_site.*`; audit барои publish/unpublish/domain |
| Public API (A2) | `/api/public/v1/` бе auth: bootstrap, company, site/settings, site/robots, site/sitemap; serializer-ҳои МАХСУСи allowlist; ҳар се сабаби радд 404-и ЯКХЕЛА; throttle `public_bootstrap` 120/min ба IP; cache-и Redis + ETag/304 + `Cache-Control: public, max-age=60` |
| Resolution | custom domain (verified+active) → subdomain (`PUBLIC_BASE_DOMAINS`) → `X-Public-Site-Slug` (танҳо аз frontend-и мо) → dev fallback (танҳо DEBUG); normalization: lowercase, бе порт, punycode; `X-Forwarded-Host` танҳо бо `TRUSTED_PROXY=true` |
| Frontend (B) | `apps/public-site` (Next 15, App Router): `/[locale]`, about, contact, not-found, error, unavailable; middleware (tenant slug + locale redirect + `/c/<slug>` rewrite); theme ҳамчун CSS variables дар `<html style>` (SSR, бе flash); robots.ts/sitemap.ts; i18n `public.*` бо parity |
| Dashboard (C) | Саҳифаи танзимоти вебсайт дар `(protected)/settings/` + feature `website-settings` (14 тест) |
| Infra (D) | Dockerfile-и ягона бо `ARG APP`; сервиси `frontend-public` (бе порти беруна); nginx: server block-и `~^([a-z0-9-]+)\.localhost$` + `location /c/` ва `/public-site-assets/` (дар 4.15 бо `location /_next/` + fallback-и `@public_site_assets` иваз шуд — ниг. `PHASE_4_15_AUDIT_TJ.md` §2.4.1); env-ҳои нав дар `.env.example`; CI: typecheck/test/build-и public-site + build-и image |
| E2E + ҳуҷҷат (E) | `e2e/support/public.ts` (фикстураи idempotent-и publish тавассути manage API), 15 spec-и smoke дар `e2e/public/`, қадами CI + ҳамин ҳисобот |

## 4. Файлҳо ва рақамҳо

* `git status --porcelain | wc -l` → **45** воҳиди тағйир/нав дар шоха
  (каталоги untracked як сатр ҳисоб мешавад): 21 файли тағйирёфта, боқимонда —
  каталогу файлҳои нав (`backend/apps/public_site/`, 5 файли тести backend,
  `frontend/apps/public-site/app/[locale]/`, `frontend/e2e/public/` бо 5 spec,
  `frontend/e2e/support/public.ts`, `implementation-reports/phase-4/` ва ғ.).
* Тестҳо: **220** pytest (public_site) + **63** vitest (public-site) + **14**
  vitest (website-settings) + **15** Playwright (e2e/public). Маҷмӯаи пурраи
  Playwright: **118** тест (буд 103).

## 5. API-ҳои нав

Public (бе auth, ҳамаи ҷавобҳо бо ETag + Cache-Control):

| Method | Path | Тавзеҳ |
|---|---|---|
| GET | `/api/public/v1/site/bootstrap/` | тамоми маълумоти оғози сайт (tenant, site, company+stats, theme, locales, navigation, features, seo, branding) |
| GET | `/api/public/v1/company/` | корти оммавии ширкат |
| GET | `/api/public/v1/site/settings/` | site/theme/locales/seo/branding бе блокҳои вазнин |
| GET | `/api/public/v1/site/robots/` | сиёсати robots (JSON `{index, follow}`) |
| GET | `/api/public/v1/site/sitemap/` | рӯйхати URL-ҳои фаъол + alternates (XML-ро frontend месозад) |

Manage (auth + permissions, `/api/v1/public-site/`):

| Method | Path | Иҷозат |
|---|---|---|
| GET / PATCH | `settings/` | `public_site.view` / `public_site.manage` (PATCH-и танҳо-SEO бо `public_site.manage_seo`) |
| POST | `settings/publish/`, `settings/unpublish/` | `public_site.publish` |
| GET/POST/PATCH/DELETE | `domains/` (+`domains/{id}/verify/`) | `public_site.view` / `public_site.manage_domain` |
| GET/POST/PATCH/DELETE | `navigation/` | `public_site.view` / `public_site.manage` |

Кодҳои хатои нав дар registry: `tenant_not_found`, `site_not_published`,
`company_suspended` (ҳар се 404-и якхела), `locale_not_supported` (400).

## 6. Тағйироти база

Migration-и ягона `public_site/0001_initial.py`, дар stack-и зинда татбиқшуда:

* `public_site_settings` — OneToOne ба company; subdomain unique (partial),
  path_slug unique (partial); FK-ҳои файлӣ logo/logo_dark/favicon/og_image.
* `public_site_company_domain` — domain unique; як primary ба ширкат (partial
  unique); `verification_token` танҳо дар база.
* `public_site_navigation_item` — FK settings/parent, order.

Ҳеҷ data migration сайтеро publish намекунад (`ensure_site_settings` — draft).

## 7. Далели амният

* **Изолятсияи tenant.** Cross-tenant дар manage API 404 (TenantScopedViewSetMixin);
  pytest `tests/test_public_tenant_isolation.py` (22 тест) инро сатр-ба-сатр бо
  ду company месанҷад. Дар сатҳи E2E (танҳо як company дар seed — ниг. §10):
  host-и номаълум ва tenant-и unpublished ҲЕҶ маълумот намедиҳанд (PASS, §9).
* **404-и якхела.** unpublished/suspended/номаълум ҳамааш `tenant_not_found`-
  шакл; E2E тасдиқ кард, ки ҷавоби 404 ягон майдони танзимот надорад.
* **Allowlist.** Serializer-ҳои public МАХСУСанд; `verification_token` дар ҳеҷ
  serializer нест; PATCH танҳо `UPDATABLE_FIELDS` (майдони номаълум → 400);
  файли private/бегона/нотайёр ҳамчун logo рад мешавад (як хатои якхела, то
  мавҷудияти файли бегона ошкор нашавад).
* **Host validation.** lowercase, бе порт, punycode; `X-Forwarded-Host` танҳо
  бо `TRUSTED_PROXY=true`; `ALLOWED_HOSTS` бо `.localhost` (тасдиқи infra);
  slug ҳеҷ гоҳ аз query parameter.
* **RESERVED_SUBDOMAINS воқеан кор мекунад:** кӯшиши E2E, ки subdomain-ро
  `demo` монад, бо 400 `reserved_subdomain` рад шуд (далели зинда, ниг. §10) —
  фикстура ба `demo-e2e` гузашт.
* **CSP/headers** дар ҳарду server block-и nginx (тасдиқи infra + production-smoke).

## 8. Далели тестҳо (ҳар фармон + натиҷа)

| Фармон | Натиҷа |
|---|---|
| `docker compose exec -T backend python -m pytest tests/test_public_site_api.py tests/test_public_site_manage_api.py tests/test_public_site_resolution.py tests/test_public_site_settings.py tests/test_public_tenant_isolation.py -q` | **220 pass** (72+72+72+4 нуқта, сифр F/E) дар контейнери зинда |
| `npm run --workspace=@buildhub/public-site test:components` | **63 passed (63)**, 10 файл |
| `npm run --workspace=@buildhub/dashboard test:components -- website-settings` | **14 passed (14)** |
| `npx playwright test e2e/public --reporter=list` | **15 passed** (7.3s) бар зидди stack-и зинда |
| `npx playwright test e2e/public e2e/auth-login.spec.ts e2e/crm/seed-contract.spec.ts` | **23 passed** — маҷмӯаи мавҷуда вайрон нашуд; иҷрои дуюм идемпотентии фикстураро исбот кард |
| `node scripts/check-playwright-results.mjs e2e/.artifacts/results-public.json --min-total 15 --min-crm 0 --max-flaky 0` | `total=15 failed=0 flaky=0 skipped=0` → **OK** |
| `python -c "yaml.safe_load(ci.yml)"` | **YAML OK** |
| `curl -H "Host: demo-e2e.localhost" http://127.0.0.1:8081/api/public/v1/site/bootstrap/` | **200** (пас аз publish-и фикстура) |
| `curl -H "Host: demo-e2e.localhost" .../robots.txt` | `Allow: /` + `Sitemap: http://demo-e2e.localhost/sitemap.xml` |
| `curl -H "Host: e2e-no-tenant.localhost" .../robots.txt` | `User-Agent: *` + `Disallow: /` (бе sitemap) |

CI (`frontend-e2e`) акнун: full suite (`--min-total 101 --min-crm 58`) →
қадами ҷудогонаи `npx playwright test e2e/public` бо санҷиши
`--min-total 15 --max-flaky 0`. Seed-и иловагӣ лозим нест — фикстура publish-ро
худаш мекунад.

## 9. Сенарияҳои smoke (E2E, ҳамааш бар зидди stack-и зинда)

| Сенария | Ҳолат |
|---|---|
| Tenant-и published тавассути `demo-e2e.localhost` кушода мешавад; branding-и воқеӣ: `--pub-color-primary:#7c3aed` дар `<html style>`, h1 = номи сайт, tagline, logo-и боршуда, менюи пешфарз танҳо аз route-ҳои фаъол | **PASS** |
| Роҳи бе locale → redirect ба `/tg`; about/contact бо контактҳои воқеӣ | **PASS** |
| Режими роҳ `/c/demo` → 307 `/c/demo/tg`; HTML-и published бо нигоҳдории префикс дар истинодҳо | **PASS** |
| Гузариши забон tg→ru→en: URL, `html[lang]`, `aria-current`, cookie `bh.public.locale` мемонад ва redirect-и оянда онро риоя мекунад; дар саҳифаи дохилӣ роҳ нигоҳ дошта мешавад | **PASS** |
| Менюи мобилӣ: aria-expanded/aria-controls, Esc мепӯшад ва фокус ба тугма бармегардад, клик ба истинод менюро мепӯшад | **PASS** |
| Host-и номаълум: экрани «Сайт ҳоло дастнорас аст», ҲЕҶ маълумоти tenant (на ном, на ранг, на контакт), театри пешфарз | **PASS** |
| robots.txt: published → allow + sitemap URL; номаълум → пурра disallow; sitemap-и номаълум холӣ | **PASS** |
| sitemap.xml: XML-и валид, МАҲЗ 9 `<loc>` (home/about/contact × tg/ru/en), hreflang alternates барои ҳар се locale, бе route-ҳои хомӯш | **PASS** |
| Tenant-и unpublished: bootstrap → 404-и якхела бе ягон майдони маълумот; пас аз republish фавран 200 бо theme-и дуруст | **PASS** |

## 10. Буҷети query-и bootstrap

Аз маҷмӯаи A2 (`backend/tests/test_public_tenant_isolation.py`):

* `test_query_count_flat_across_tenants_and_nav_size` — шумораи query-и
  bootstrap-и хунук бо 1 tenant/1 банди меню **баробар** ба 5 tenant/менюи
  калон аст (муқоиса, на ҳадди мутлақ — маҳз ҳамин N+1-ро мегирад).
* `test_repeat_request_uses_cache_fewer_queries` — дархости гарм аз хунук
  КАМТАР query мегирад (cache-и Redis воқеан кор мекунад).

## 11. Маҳдудиятҳо ва қарорҳои ҳуҷҷатшуда

1. **Subdomain-и E2E `demo-e2e` аст, на `demo`:** `demo` дар
   `RESERVED_SUBDOMAINS`-и backend аст ва PATCH онро дуруст рад мекунад
   (400 `reserved_subdomain`). Ин қоидаи амниятист, тест онро эҳтиром мекунад;
   режими роҳ `/c/demo` бо `path_slug`-и ширкат кор мекунад.
2. **Изолятсияи E2E бо як company:** seed танҳо як company месозад ва сохтани
   дуюмаш бе super-admin аз API имконнопазир аст. Дар сатҳи E2E изолятсия бо
   зерсоҳаи вуҷуднадошта + tenant-и unpublished санҷида шуд; санҷиши воқеии
   cross-tenant (ду company) дар 22 тести pytest-и isolation аст.
3. **Тести unpublished дар сатҳи API, на саҳифа:** SSR bootstrap-ро 60s кэш
   мекунад (`next.revalidate = 60`, қарордод §7) — интизории ду сикли
   revalidate тестро суст ва флакй мекард. Роҳи render-и «дастнорас» барои
   `bootstrap=null` бо тести host-и номаълум исбот шудааст (ҳамон код).
4. **URL-ҳои robots/sitemap бе порт:** nginx ба Next `Host: $host` (бе порт)
   медиҳад, пас origin `http://demo-e2e.localhost` мешавад. Барои браузер
   фарқе надорад (*.localhost → loopback, порти 80 дар prod); assert-ҳо ба
   host такя мекунанд, на ба порт.
5. **Node `*.localhost`-ро ҳал намекунад** (ENOTFOUND дар Windows) — дархостҳои
   ғайрибраузерии E2E бо сарлавҳаи `Host` ба `E2E_BASE_URL` мераванд; браузер
   бошад зерсоҳаро худаш ба loopback мебарад.
6. Верификатсияи DNS-и custom domain дастист (token) — DNS-и воқеӣ дар 4.x.

## 12. Ҳукм

**READY FOR PART 4.2.** Пойдевори сайти оммавӣ пурра кор мекунад: resolution-и
детерминистӣ, publish бо валидатсия, сарҳади оммавии бе-leak, frontend-и
бисёрзабона бо SEO ва E2E smoke-и сабз дар CI.
