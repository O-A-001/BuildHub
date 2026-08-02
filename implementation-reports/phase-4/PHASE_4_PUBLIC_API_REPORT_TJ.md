# Phase 4 — ҳисоботи Public API ва Manage API

**Сана:** 2026-08-02 · **Манбаъ:** табъи ВОҚЕИИ дарахти URL-и Django (на
рӯйхати дастӣ). Фармон (аз реша):

```bash
docker compose exec -T backend python - <<'PY'
import os, django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.local")
django.setup()
from django.urls import get_resolver
rows = []
def walk(ps, pre=""):
    for p in ps:
        if hasattr(p, "url_patterns"): walk(p.url_patterns, pre + str(p.pattern))
        else: rows.append((pre + str(p.pattern), p.name, p.callback))
walk(get_resolver().url_patterns)
for path, name, cb in sorted(rows, key=lambda r: r[0]):
    cls = getattr(cb, "cls", None) or getattr(cb, "view_class", None)
    if not cls: continue
    perms = ",".join(c.__name__ for c in cls.permission_classes)
    print(path, "|", name, "|", perms)
PY
```

**Ҷамъбаст:** сарҳади оммавӣ **24 endpoint**, сарҳади идоракунӣ **50 endpoint**
(бе варианти `.format`-и DRF ва бе `api-root`).

---

## 1. Сарҳади ОММАВӢ — `/api/public/v1/` (бе auth)

Ҳамаи 24 endpoint `permission_classes = [AllowAny]` доранд ва tenant-ро аз
`Host`/`X-Public-Site-Slug` ҳал мекунанд. Ҳеҷ яке аз онҳо токен қабул
намекунад ва ҳеҷ яке ба маълумоти ширкати дигар роҳ надорад.

### 1.1 Асос ва танзимот (4.1)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/site/bootstrap/` | — | Ҳамаи маълумоти оғози SSR дар ЯК дархост: `tenant`, `site`, `company`, `theme`, `locales`, `navigation`, `features`, `seo`, `analytics`, `branding` |
| `GET` | `/site/settings/` | — | Танзимоти намоиш: ном, шиор, ранг, шрифт, забонҳо, SEO, branding. **Parchamҳои feature ин ҷо НЕСТАНД** — онҳо танҳо дар `/site/bootstrap/` |
| `GET` | `/company/` | — | Кортаи кӯтоҳи ширкат барои footer/about |
| `GET` | `/homepage/` | — | Бахшҳои НАШРШУДАи саҳифаи асосӣ (4.2) |

### 1.2 Лоиҳа, бино, ошёна (4.3, 4.4)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/projects/` | — | Каталоги лоиҳаҳо: саҳифабандӣ, `applied_filters`, `filter_options` |
| `GET` | `/projects/<slug>/` | — | Тафсилоти лоиҳа; slug-и номаълум → 404 `PROJECT_NOT_FOUND` |
| `GET` | `/projects/<project_slug>/buildings/` | — | Биноҳои НАШРШУДАи лоиҳа |
| `GET` | `/projects/<project_slug>/buildings/<building_slug>/` | — | Тафсилоти бино |
| `GET` | `/projects/<project_slug>/buildings/<building_slug>/floors/` | — | Ошёнаҳои намоён |
| `GET` | `/projects/<project_slug>/buildings/<building_slug>/floors/<floor_identifier>/` | — | Тафсилоти ошёна |

### 1.3 Квартираҳо (4.5, 4.6)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/apartments/` | — | Каталог: `search`, `project`, `building`, `floor`, `rooms`, `bedrooms`, `min/max_area`, `min/max_price`, `currency`, `status`, `finishing`, `orientation`, `features`, `available_from`, `sort`, `view`, `page`, `page_size` |
| `GET` | `/apartments/filter-options/` | — | Фасетҳо бо шумора + рӯйхати иҷозатдодашудаи `sorts`/`page_sizes`/`views` |
| `GET` | `/apartments/<slug>/` | — | Тафсилот: галерея, нақша, брошюра, `breadcrumbs`, `seo`, `cta`, `similar` |

> **ТАРТИБИ ROUTE.** `apartments/filter-options/` ҳатман ПЕШ аз
> `apartments/<slug>/` эълон шудааст (`urls_public.py`) — вагарна
> `filter-options` худаш ҳамчун slug гирифта мешуд.

### 1.4 Ҷустуҷӯ ва харита (4.7, 4.8)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/search/` | — | Ҷустуҷӯи умумӣ бо гурӯҳҳо (`projects`, `buildings`, `apartments`, `content`), `counts`, `suggestions`. `q`-и кӯтоҳ → 400 `SEARCH_QUERY_TOO_SHORT` |
| `GET` | `/locations/` | — | Нуқтаҳои харита. Бо `feature_map=false` → 404 `MAP_FEATURE_DISABLED` |

### 1.5 Формаҳои оммавӣ (4.9)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `POST` | `/inquiries/` | — | Муроҷиати меҳмон → `{reference, status, message_key, next_steps}`. Ҷавоб ҳеҷ ID, ҳеҷ маълумоти CRM надорад |
| `POST` | `/reservation-requests/` | — | Дархости банди квартира; `apartment` ТАНҲО `public_slug` мегирад |

**Ҳимоя:** honeypot (`company_website`), идемпотентӣ (`idempotency_key` +
fingerprint-и 15-дақиқа), ҳадди суръат аз рӯи IP (10/соат) ва телефон
(5/соат) — `apps/public_site/antispam.py`.

### 1.6 CMS-и мазмун (4.12)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/content/banners/` | — | Баннерҳо аз рӯи `placement` (route ПЕШ аз навъи умумӣ) |
| `GET` | `/content/<content_type>/` | — | Рӯйхат: `news`, `blog`, `faq`, `promotion`, `banner`, `page`. Навъи хомӯшкардашуда → 404 |
| `GET` | `/content/<content_type>/<slug>/` | — | Тафсилот бо `body_html`-и санитизатсияшуда |

### 1.7 Офисҳо (4.13)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/offices/` | — | Офисҳои нашршуда: тарҷума, суроға, телефон, почта, соатҳои корӣ, `map_url`, `geo_uri` |

### 1.8 SEO (4.14)

| Method | Path | Auth | Мақсад |
|---|---|---|---|
| `GET` | `/site/robots/` | — | Мазмуни `robots.txt` барои tenant |
| `GET` | `/site/sitemap/` | — | Рӯйхати роҳҳои ИНДЕКСШАВАНДА (бе филтр, бе саҳифаи 2+, бе роҳи `noindex`) |
| `GET` | `/site/redirect/` | — | Ҳадафи 301 барои роҳи кӯҳна/ғайриканоникӣ; ҳадаф ҲАМЕША дохилист |

---

## 2. Сарҳади ИДОРАКУНӢ — `/api/v1/` (auth + permission)

Ҳамаи 50 endpoint `permission_classes = [HasPermission]` доранд ва tenant-ро
аз токени ҳудуддор + `X-Company-ID` мегиранд.

### 2.1 Профили оммавии лоиҳа (4.3)

| Method | Path | Permission |
|---|---|---|
| `GET`,`PATCH` | `/projects/<pk>/public-profile/` | `projects.public_view_config` |
| `POST` | `/projects/<pk>/public-profile/preview/` | `projects.public_preview` |
| `POST` | `/projects/<pk>/public-profile/publish/` | `projects.public_publish` |
| `POST` | `/projects/<pk>/public-profile/unpublish/` | `projects.public_publish` |

### 2.2 Профили оммавии бино ва ошёна (4.4)

| Method | Path | Permission |
|---|---|---|
| `GET`,`PATCH` | `/buildings/<pk>/public-profile/` | `buildings.public_view_config` |
| `POST` | `/buildings/<pk>/public-profile/preview/` | `buildings.public_preview` |
| `POST` | `/buildings/<pk>/public-profile/publish/` | `buildings.public_publish` |
| `POST` | `/buildings/<pk>/public-profile/unpublish/` | `buildings.public_publish` |
| `POST` | `/buildings/<pk>/public-floors/bulk/` | `floors.public_manage` |
| `POST` | `/buildings/<pk>/public-floors/reorder/` | `floors.public_manage` |
| `GET`,`PATCH` | `/floors/<pk>/public-profile/` | `buildings.public_view_config` |
| `POST` | `/floors/<pk>/public-profile/preview/` | `buildings.public_preview` |
| `POST` | `/floors/<pk>/public-profile/publish/` | `floors.public_publish` |
| `POST` | `/floors/<pk>/public-profile/unpublish/` | `floors.public_publish` |

### 2.3 Профили оммавии квартира (4.5, 4.6)

| Method | Path | Permission |
|---|---|---|
| `GET`,`PATCH` | `/units/<pk>/public/` | `units.public_view_config` |
| `POST` | `/units/<pk>/public/preview/` | `units.public_preview` |
| `POST` | `/units/<pk>/public/publish/` | `units.public_publish` |
| `POST` | `/units/<pk>/public/unpublish/` | `units.public_publish` |
| `POST` | `/units/public/bulk/` | `units.public_bulk_manage` |

**Оптимистӣ:** ҳар навиштан `expected_version` талаб мекунад; версияи кӯҳна →
409 `UNIT_STALE_VERSION` (санҷиши зинда: `phase4-smoke.ps1` қадами 24).

**Блокерҳои нашр** (`public_services.py:2365`, `unit_publish_blockers`):
ширкати ғайрифаъол, сайти нанашр, лоиҳа/бино/ошёнаи нанашр, ҳолати
хориҷшудаи объект, набудани нарх, набудани медиа, набудани сарлавҳаи локали
пешфарз.

### 2.4 Танзимоти сайт, домен, навигатсия (4.1)

| Method | Path | Permission |
|---|---|---|
| `GET`,`PATCH` | `/public-site/settings/` | `public_site.view` / `public_site.manage` |
| `POST` | `/public-site/settings/publish/` | `public_site.publish` |
| `POST` | `/public-site/settings/unpublish/` | `public_site.publish` |
| `GET`,`POST` | `/public-site/domains/` | `public_site.view` / `public_site.manage_domain` |
| `GET`,`PATCH`,`DELETE` | `/public-site/domains/<pk>/` | `public_site.view` / `public_site.manage_domain` |
| `POST` | `/public-site/domains/<pk>/verify/` | `public_site.manage_domain` |
| `GET`,`POST` | `/public-site/navigation/` | `public_site.view` / `public_site.manage` |
| `GET`,`PATCH`,`DELETE` | `/public-site/navigation/<pk>/` | `public_site.view` / `public_site.manage` |

### 2.5 Саҳифаи асосӣ ва бахшҳои он (4.2)

| Method | Path | Permission |
|---|---|---|
| `GET`,`PATCH` | `/public-site/homepage/` | `public_site.view` / `public_site.manage` |
| `POST` | `/public-site/homepage/reorder/` | `public_site.manage` |
| `POST` | `/public-site/homepage/preview/` | `public_site.preview` |
| `POST` | `/public-site/homepage/publish/` | `public_site.publish` |
| `POST` | `/public-site/homepage/unpublish/` | `public_site.publish` |
| `GET`,`POST` | `/public-site/homepage/sections/` | `public_site.view` / `public_site.manage` |
| `GET`,`PATCH`,`DELETE` | `/public-site/homepage/sections/<pk>/` | `public_site.view` / `public_site.manage` |
| `POST` | `/public-site/homepage/sections/<pk>/duplicate/` | `public_site.manage` |
| `GET` | `/public-site/homepage/featured-options/` | `public_site.view` |

### 2.6 CMS-и мазмун (4.12)

| Method | Path | Permission |
|---|---|---|
| `GET`,`POST` | `/public-site/content/pages/` | `public_site.view` / `public_site.manage` |
| `GET`,`PATCH`,`DELETE` | `/public-site/content/pages/<pk>/` | `public_site.view` / `public_site.manage` |
| `POST` | `/public-site/content/pages/reorder/` | `public_site.manage` |
| `POST` | `/public-site/content/pages/<pk>/preview/` | `public_site.preview` |
| `POST` | `/public-site/content/pages/<pk>/publish/` | `public_site.publish` |
| `POST` | `/public-site/content/pages/<pk>/unpublish/` | `public_site.publish` |
| `GET`,`POST` | `/public-site/content/categories/` | `public_site.view` / `public_site.manage` |
| `GET`,`PATCH`,`DELETE` | `/public-site/content/categories/<pk>/` | `public_site.view` / `public_site.manage` |

### 2.7 Офисҳо (4.13)

| Method | Path | Permission |
|---|---|---|
| `GET`,`POST` | `/public-site/offices/` | `public_site.view` / `public_site.manage` |
| `GET`,`PATCH`,`DELETE` | `/public-site/offices/<public_id>/` | `public_site.view` / `public_site.manage` |
| `POST` | `/public-site/offices/reorder/` | `public_site.manage` |
| `POST`,`PUT` | `/public-site/offices/<public_id>/translations/` | `public_site.manage` |
| `POST` | `/public-site/offices/<public_id>/publish/` | `public_site.publish` |
| `POST` | `/public-site/offices/<public_id>/unpublish/` | `public_site.publish` |

> **ЭЗОҲ оид ба формати `translations`.** Барои офис он **луғат** аст
> (`{"tg": {...}, "ru": {...}}`), на массив — фарқ аз лоиҳа/бино/квартира, ки
> массиви `[{locale, ...}]` мегиранд. Массив бо `not_a_dict` рад мешавад.

---

## 3. Қарордоди хатоҳо

Ҳамаи хатоҳо лифофаи ЯГОНА доранд:

```json
{"error": {"code": "...", "message": "...", "details": {"reason": "..."}, "request_id": "..."}}
```

Кодҳои асосии сарҳади оммавӣ:

| HTTP | `code` | `details.reason` | Кай |
|---|---|---|---|
| 404 | `tenant_not_found` | — | Host/slug ба ҳеҷ tenant мувофиқ нест |
| 404 | `site_not_published` | — | Сайт нашр нашудааст ё хомӯш аст |
| 404 | `not_found` | `PROJECT_NOT_FOUND` | Лоиҳаи нанашр/номаълум |
| 404 | `apartment_not_public` | `APARTMENT_NOT_PUBLIC` | Квартираи нанашр/номаълум |
| 404 | `not_found` | `MAP_FEATURE_DISABLED` | `feature_map` хомӯш |
| 404 | `not_found` | `PUBLIC_CONTACT_FORM_DISABLED` | `feature_contact_form` хомӯш |
| 400 | `public_search_invalid_query` | `SEARCH_QUERY_TOO_SHORT` | `q` кӯтоҳ аст |
| 400 | `apartment_catalog_invalid_filter` | `APARTMENT_CATALOG_PAGE_SIZE_NOT_ALLOWED` | `page_size`-и берун аз рӯйхат |
| 409 | `conflict` | `UNIT_STALE_VERSION` | `expected_version`-и кӯҳна (manage) |
| 429 | `rate_limited` | `scope: ip|phone` | Ҳадди antispam |

Ҳамаи ин кодҳо дар `phase4-smoke.ps1` ВОҚЕАН санҷида мешаванд.

---

## 4. Cache ва ETag

Ҷавобҳои `GET`-и каталог ва тафсилот меоянд бо:

```
ETag: "…"
Cache-Control: public, max-age=60
Vary: Accept, Cookie, origin
```

* `If-None-Match` → **304** (санҷиши зинда: smoke қадами 28).
* Ҳангоми `publish`/`unpublish` cache-и сервер ФАВРАН invalidate мешавад
  (`apps/properties/public_cache.py`, `invalidate_company`) — ETag дар ҳамон
  лаҳза иваз мешавад, на пас аз `max-age`.

---

## 5. Ҳадди суръат

| Scope | Рейт | Манбаъ |
|---|---|---|
| `public_bootstrap` | 600/дақ | `backend/config/settings/base.py:353` |
| `public_search` | 120/дақ | `backend/config/settings/base.py:355` |
| `public_inquiry` | 20/дақ | `backend/config/settings/base.py` (`THROTTLE_PUBLIC_INQUIRY`). Дар аудити 4.15 маълум шуд, ки калид тамоман набуд ва қабати HTTP хомӯш буд; ҳоло `check_throttle_scopes` ҳар scope-и бе rate-ро дар `manage.py check` хато мекунад. |
| antispam IP | 10/соат | `apps/public_site/antispam.py:66` |
| antispam телефон | 5/соат | `apps/public_site/antispam.py:67` |

> **КАМБУДИИ АМНИЯТӢ — БАСТА (`3f56fc1`).** Калиди сатили ҳарду қабат аз
> элементи **АВВАЛИ** `X-Forwarded-For` гирифта мешуд, дар ҳоле ки nginx онро
> ИЛОВА мекунад (`nginx.conf:57`) — яъне клиент калидро худаш интихоб карда,
> ҳар ҳадди суръатро бо ЯК сарлавҳа мегурехт (зинда исбот шуда буд: пас аз
> `429` дархости нав бо XFF-и ҷаълӣ боз `200` мегирифт).
> Ҳал: `apps/common/utils/net.py::client_ip` — элементи **ОХИРИН** →
> `X-Real-IP` → `REMOTE_ADDR`, танҳо ҳангоми `TRUSTED_PROXY`; се нусхаи
> алоҳидаи ҳамон камбудӣ ба ин модули ЯГОНА гузаштанд ва DRF
> `NUM_PROXIES = 1 if TRUSTED_PROXY else 0` гирифт.
