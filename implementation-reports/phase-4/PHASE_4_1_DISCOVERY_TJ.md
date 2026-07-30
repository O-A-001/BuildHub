# Phase 4.1 — Public Website Foundation: Аудити пеш аз татбиқ ва қарордод

Санаи таҳлил: 2026-07-30. Шоха: `feat/phase-4-1-public-website-foundation`
(base: `main` @ `dfd5394`, Phase 3 CLOSED, tag `phase-3-sales-crm-complete`).

## 1. Аудити repository (§4)

| Савол | Ҷавоб (тасдиқшуда аз код) |
|---|---|
| Monorepo | Ҳа: `backend/` (Django 5.1/DRF) + `frontend/` (npm workspaces: apps/{dashboard,public-site,customer-portal,super-admin}, packages/{types,api-client,i18n,auth,permissions,ui}) |
| Database / cache / queue | PostgreSQL 16 / Redis / Celery (4 навбат) + Beat |
| Reverse proxy | nginx (`infrastructure/nginx/nginx.conf`) — як server, `server_name _`, роҳҳо: `/api/`, `/ws/`, `/storage/`, `/static/`, `/admin/`, `/` → dashboard |
| Тестҳо | pytest (1717), vitest (1153 component + 95 пакет), Playwright (103) |
| CI | 6 job, ҳама blocking (Phase 3 hardening) |
| API versioning | `/api/v1/` дар `apps/common/api/urls_v1.py`; envelope-и хато `{error:{code,message,details,request_id}}`, кодҳо snake_case дар `apps/common/api/errors.py` |
| i18n | `packages/i18n` — TS-модулҳо, калидҳои ҳамвор, se забон tg/ru/en, тести parity |
| Multi-tenancy | Shared DB, `company_id` дар ҳар сатр, `TenantOwnedModel` + `TenantManager.for_company()`, cross-tenant → 404. Tenant-и dashboard аз JWT (`company_id` дар токен) |
| Company model | `apps/companies/models.py`: `Company(UUIDModel, TimeStampedModel, SoftDeleteModel)` — `slug` (unique, ≤63), `status` (ACTIVE/SUSPENDED/...), `is_active` property |
| Domain model | ВУҶУД НАДОРАД — сохта мешавад |
| Public site | `frontend/apps/public-site` — танҳо stub (layout+page, бе тест) |
| Media | MinIO presigned тавассути `apps/files` (FileStorage presign-only); nginx `/storage/` same-origin |
| Permissions | `apps/permissions/constants.py` — реестри марказӣ, `HasPermission` + `required_permissions` |
| Audit | `apps/audit` — AuditEvent, ҳодисаҳо тавассути service |

## 2. Қарорҳои меъморӣ (ҳатмӣ барои ҳамаи agent-ҳо)

* Backend app-и нав: `apps.public_site` (скелет аллакай сохта ва mount шудааст:
  `/api/public/v1/` → `urls_public.py`, `/api/v1/public-site/` → `urls_manage.py`).
* Се қабат: models → services → API. Ҳеҷ мантиқ дар serializer/view.
* Public API **бе auth**, serializer-ҳои МАХСУСи public (allowlist) — ҳеҷ гоҳ
  serializer-и дохилиро дубора истифода набарем.
* Identifier-ҳои public: `company.slug` + UUID-ҳои мавҷуда (лоиҳа аллакай UUIDModel дорад).
* Frontend: `frontend/apps/public-site` (Next 15 App Router) — аз dashboard пурра ҷудо;
  бе auth; тамоми маълумот аз `GET /api/public/v1/site/bootstrap/`.
* nginx: server block-и дуюм барои subdomain-ҳо (`~^(?<sub>[a-z0-9-]+)\.` + базавӣ)
  ва `location /c/` дар server-и асосӣ → сервиси нави `frontend-public`.
* Compose: сервиси нави `frontend-public` (build-и ҳамон Dockerfile бо APP=public-site
  ё Dockerfile-и нав — ба Dockerfile-и мавҷуда мутобиқ шавед).

## 3. Қарордоди tenant resolution (deterministic)

Тартиб (дар `apps/public_site/resolution.py`):
1. **Custom domain-и verified+active** (`CompanyDomain.status=active`, `domain_type=custom`);
2. **Platform subdomain**: host = `<sub>.<base>` ки `<base>` ∈ `PUBLIC_BASE_DOMAINS`
   (env, CSV; dev: `localhost`); `<sub>` ба `PublicSiteSettings.subdomain` мувофиқ;
3. **Path slug**: сарлавҳаи `X-Public-Site-Slug` (онро ТАНҲО frontend-и мо аз route-и
   `/c/<slug>` мегузорад; аз query parameter ҲЕҶ ГОҲ);
4. **Dev fallback**: env `PUBLIC_SITE_DEV_TENANT` — танҳо вақте `DEBUG=True`.

Host normalization: lowercase, порт бурида, IDN → punycode, `X-Forwarded-Host` танҳо
вақте `TRUSTED_PROXY=true` (env). Натиҷа: `ResolvedTenant | None` + cache (Redis,
калид `pubsite:resolve:<host-or-slug>`, TTL `PUBLIC_SITE_CACHE_TTL` пешфарз 300s,
invalidation ҳангоми тағйири settings/domain/publish).

## 4. Қарордоди модел (A1)

`PublicSiteSettings` — OneToOne ба Company; ҳамаи майдонҳои §6-и супориш; лифофаҳо:
* `status`: `draft|ready|published|unpublished|disabled` (TextChoices);
* `is_enabled` (bool, ғайрифаъол = 404); `published_at`;
* logo/favicon/og_image — FK ба `files.FileObject` (санҷиши visibility: танҳо
  объекти ба ин company тааллуқдошта; медиаи private тасодуфан public нашавад —
  serializer-и public танҳо URL-и тавассути `/storage/` ё presigned-и кӯтоҳмуддат);
* рангҳо: regex `^#[0-9a-fA-F]{6}$`; фонтҳо аз allowlist (`FONT_ALLOWLIST` дар validators);
* `supported_locales` ⊆ {tg,ru,en}; `default_locale` ∈ supported;
* subdomain: normalized slug, ≤63, RESERVED_SUBDOMAINS (www, api, admin, app, mail,
  ftp, static, storage, cdn, dashboard, portal, docs, status, dev, staging, test...);
* collision: subdomain unique; path_slug пешфарз = company.slug (unique аз Company).

`CompanyDomain` — FK company; `domain` (normalized, punycode, unique);
`domain_type`: `subdomain|path|custom`; `status`: `pending|verified|active|failed|disabled`;
`verification_token` (secrets, ҳеҷ гоҳ дар API/log); `is_primary` (як primary ба company —
partial unique); verification-и воқеии DNS ҲОЛО талаб нест — token + қадами дастии
тасдиқ тавассути manage API (бе fake auto-verify).

`PublicNavigationItem` — FK settings; `label_tg/label_ru/label_en`; `destination_type`:
`route|external`; `route` аз ROUTE_ALLOWLIST (`home|projects|apartments|about|contact`);
`external_url` (танҳо http/https, `javascript:`/`data:` рад); parent (умқ ≤2, cycle рад);
`order`, `is_visible`, `open_in_new_tab`, `required_feature`.

Lazy defaults: signal/service `ensure_site_settings(company)` — ҳангоми аввалин
дархости manage/public; data migration ҲЕҶ сайтро publish намекунад.

## 5. Қарордоди Public API (A2) — шакли bootstrap

`GET /api/public/v1/site/bootstrap/` (200, танҳо published+enabled+active company):
```json
{
  "tenant": {"slug": "...", "public_id": "<uuid>"},
  "site": {"name": "...", "tagline": "...", "status": "published"},
  "company": {"name": "...", "description": "...", "logo_url": "...",
               "contacts": {"phone": "...", "email": "...", "whatsapp": null,
                            "telegram": null, "instagram": null, "facebook": null,
                            "youtube": null},
               "address": "...", "map": {"lat": null, "lng": null},
               "stats": {"completed_projects": 0, "active_projects": 0,
                          "delivered_units": 0}},
  "theme": {"colors": {"primary": "#...", "secondary": "#...", "accent": "#...",
             "background": "#...", "surface": "#...", "text": "#..."},
            "fonts": {"heading": "...", "body": "..."},
            "header_style": "...", "footer_style": "..."},
  "locales": {"default": "tg", "supported": ["tg", "ru", "en"]},
  "navigation": [{"key": "home", "labels": {"tg": "...", "ru": "...", "en": "..."},
                   "type": "route", "route": "home", "url": null,
                   "new_tab": false, "children": []}],
  "features": {"projects": false, "apartments": false, "favorites": false,
                "compare": false, "reservations": false, "mortgage": false,
                "map": false, "blog": false, "promotions": false,
                "contact_form": false},
  "seo": {"title": "...", "description": "...", "keywords": "...",
           "robots_index": true, "robots_follow": true},
  "analytics": null,
  "branding": {"logo": "...", "logo_dark": null, "favicon": null, "og_image": null}
}
```
Дигар endpoint-ҳо: `GET /api/public/v1/company/`, `GET /api/public/v1/site/settings/`,
`GET /api/public/v1/site/robots/` (матн/JSON барои frontend), `GET /api/public/v1/site/sitemap/`
(рӯйхати URL-ҳои фаъол + alternates — XML-ро frontend месозад).
Кодҳои хато (snake_case, ба ErrorCode registry илова): `tenant_not_found` (404),
`site_not_published` (404), `company_suspended` (404), `locale_not_supported` (400).
Stats аз маълумоти ҶОРИИ tenant (Project/Unit) бо cache; unpublished/private ҳисоб намешавад.
Throttle scope-и нав: `public_bootstrap` (пешфарз 120/min ба IP).
Cache: bootstrap ба калиди `pubsite:bootstrap:<company_id>:<locale>`; invalidation дар
save-и settings/domain/nav ва publish/unpublish.

## 6. Қарордоди manage API (A1) — `/api/v1/public-site/`

`GET|PATCH settings/` (бо `expected_version`? — Settings versioned НЕСТ дар оғоз:
TimeStamped кофист, вале мувофиқи конвенсия `row_version`-ро илова кунед ва
`LockedVersionMixin`-ро истифода баред), `POST settings/publish/`, `POST settings/unpublish/`,
`GET|POST|PATCH|DELETE domains/`, `POST domains/{id}/verify/` (қадами дастӣ:
тасдиқи token — қабати verification-и воқеӣ, вале бе DNS-и беруна),
`GET|POST|PATCH|DELETE navigation/`.
Permissions (ба constants.py илова): `public_site.view`, `public_site.manage`,
`public_site.publish`, `public_site.manage_domain`, `public_site.manage_seo` —
дар гурӯҳи мувофиқ. Audit event барои publish/unpublish/domain changes.
Publish — transactional бо валидатсияи §25.

## 7. Қарордоди frontend (B)

* `frontend/apps/public-site`: App Router бо segment-и locale: `app/[locale]/...`
  (tg|ru|en); `middleware.ts` — host/slug → сарлавҳаи `x-public-site-slug` ба
  дархостҳои API, redirect-и locale (cookie `bh.public.locale` → tenant default);
* `lib/publicApi.ts` — fetch-и оддии типдор (бе auth, бе api-client-и дохилӣ);
  `lib/bootstrap.ts` — server-side fetch бо `cache: "no-store"`? НЕ: `next.revalidate`
  = 60s + tag-invalidation имконнопазир аз backend → оддӣ: revalidate 60;
* Театр: CSS variables аз bootstrap дар `<html style>` (SSR — бе flash);
* Саҳифаҳо: `/[locale]` (home shell), `/[locale]/about`, `/[locale]/contact`,
  `not-found.tsx`, `unavailable.tsx` (сайт хомӯш/unpublished), error boundary;
* Header/Footer/MobileNav мувофиқи §13–15 (accessibility пурра);
* SEO: `generateMetadata` аз bootstrap; `app/robots.ts` ва `app/sitemap.ts` аз
  public API; hreflang alternates;
* i18n-и худӣ: `packages/i18n/src/public/*.ts` (namespace `public.*`, ҳамон намунаи
  CrmNamespace, parity-тест) — танҳо матнҳои системавии қабат (менюи пешфарз,
  хатоҳо, «сайт дастнорас», switcher);
* Тестҳо: vitest (config-и худӣ дар app, услуби dashboard) — layout, header,
  footer, mobile nav, theme vars, locale switch, unavailable, 404, external link
  attrs, бе компоненти dashboard.

## 8. Қарордоди инфраструктура (D, мавҷи 2)

Compose: сервиси `frontend-public` (порти дохилии 3000, БЕ порти беруна — танҳо
тавассути nginx); nginx: server block-и `~^(?<sub>...)\.(localhost|$PUBLIC_BASE)`
→ frontend-public + `location /c/` дар server-и асосӣ → frontend-public (бо rewrite);
env-ҳои нав дар `.env.example`: `PUBLIC_BASE_DOMAINS=localhost`,
`PUBLIC_SITE_CACHE_TTL=300`, `TRUSTED_PROXY=true` (танзими nginx-и мо),
`PUBLIC_SITE_DEV_TENANT=` (холӣ). CI: public-site typecheck/test/build ба job-и
frontend; smoke-и 4.1 ба frontend-e2e (subdomain тавассути Host header ё
`company-a.localhost`).

## 9. Ҷадвали gap-ҳо / DoD (§40) — ҳолати ниҳоӣ (2026-07-30)

Далелҳои ҳар банд бо фармонҳо дар [PHASE_4_1_REPORT_TJ.md](PHASE_4_1_REPORT_TJ.md) §8–§9.

| Банди DoD (§40) | Ҳолат |
|---|---|
| Моделҳо: PublicSiteSettings / CompanyDomain / PublicNavigationItem + migration | ✅ `public_site/0001_initial.py`, 3 ҷадвал, дар stack-и зинда татбиқшуда |
| Lazy defaults, ҳеҷ publish-и худкор | ✅ `ensure_site_settings` — draft; тасдиқ дар stack-и зинда (GET-и аввал сатри draft сохт) |
| Manage API: settings GET/PATCH + publish/unpublish + domains + navigation | ✅ `/api/v1/public-site/` бо `LockedVersionMixin`, audit, 5 иҷозати нав |
| Publish бо валидатсияи §25 (transactional) | ✅ `_publish_blockers` (site_name, identifier, locale, logo, contact, company active); E2E аз ҳамин роҳ мегузарад |
| Public API: bootstrap/company/settings/robots/sitemap, бе auth, allowlist | ✅ 5 endpoint, serializer-ҳои махсус, ETag/304, throttle 120/min |
| Resolution-и детерминистӣ (custom → subdomain → slug-header → dev) | ✅ `resolution.py` + cache-и Redis; slug ҳеҷ гоҳ аз query |
| 404-и якхела барои unpublished/suspended/номаълум | ✅ pytest + E2E (ҷавоби 404 бе ягон майдони маълумот) |
| Frontend public-site: [locale], about, contact, unavailable, 404, error | ✅ 63 vitest; build standalone муваффақ |
| Middleware: tenant + locale redirect + /c/<slug> | ✅ E2E: redirect /tg, cookie риоя мешавад, префикс нигоҳ дошта мешавад |
| Theme CSS variables SSR (бе flash) | ✅ E2E: `--pub-color-primary:#7c3aed` дар `<html style>`-и ҷавоби SSR |
| Header/Footer/MobileNav бо accessibility | ✅ E2E: aria-expanded/controls, Esc + бозгашти фокус |
| SEO: metadata, hreflang, robots.txt, sitemap.xml | ✅ E2E: robots allow/disallow, sitemap 9 URL бо alternates |
| i18n `public.*` бо parity | ✅ тестҳои parity дар packages/i18n мегузаранд (маҷмӯаи i18n дар CI) |
| Dashboard UI-и идоракунӣ | ✅ feature `website-settings`, 14 тест |
| Infra: frontend-public, nginx subdomain + /c/, env-ҳо | ✅ 10 сервис healthy; далелҳо дар ҳисоботи infra (verified) |
| CI: typecheck/test/build public-site + E2E smoke | ✅ job-и frontend васеъ шуд; frontend-e2e: full (`--min-total 101`) + `e2e/public` (`--min-total 15 --max-flaky 0`) |
| E2E smoke бар зидди stack-и зинда | ✅ 15/15 PASS; иҷрои дуюм идемпотентӣ; auth-login + seed-contract вайрон нашуданд |
| Query budget-и bootstrap (N+1) | ✅ `test_query_count_flat_across_tenants_and_nav_size` + cache-тест |
| Ҳисоботи ниҳоӣ | ✅ PHASE_4_1_REPORT_TJ.md — ҳукм: READY FOR PART 4.2 |

Қарорҳои ҳуҷҷатшуда: subdomain-и E2E `demo-e2e` (зеро `demo` ∈
RESERVED_SUBDOMAINS — қоидаи дуруст), изолятсияи E2E бо як company тавассути
host-и номаълум + unpublished (cross-tenant дар pytest), тести unpublished дар
сатҳи API (revalidate-и 60s-и SSR). Тафсилот: ҳисобот §11.
