# Phase 4.14 — SEO, Performance ва Security Hardening (Agent Q)

Ҳисоботи аудит ва корҳои иҷрошуда барои сайти оммавии BuildHub.
Ҳамаи натиҷаҳо дар стеки ЗИНДА (`http://demo.localhost:8081`) пас аз
`docker compose build backend frontend-public` тафтиш шудаанд.

---

## 1. Аудити SEO — вазъи ҳар route

Ҷадвал натиҷаи `curl`-и воқеӣ пас аз rebuild аст (tenant: `demo`, локали `tg`;
феатураҳои `blog/promotions/compare/favorites/map/mortgage` дар ин tenant
ХОМӮШанд).

| Роҳ | HTTP | canonical | hreflang | robots | JSON-LD |
|---|---|---|---|---|---|
| `/tg` | 200 | ✅ худаш | ✅ 3 | `index, follow` | ✅ Organization+WebSite |
| `/tg/about` | 200 | ✅ худаш | ❌ **0** | `index, follow` | — |
| `/tg/contact` | 200 | ✅ худаш | ❌ **0** | `index, follow` | — |
| `/tg/projects` | 200 | ✅ худаш | ❌ **0** | пешфарз | — |
| `/tg/projects/{slug}` | 200 | ✅ худаш | ✅ 3 | пешфарз | ✅ |
| `/tg/apartments` | 200 | ✅ базавӣ | ❌ **0** | пешфарз/`noindex` дар филтр | ✅ ItemList |
| `/tg/apartments/{slug}` | 200 | ✅ каноникӣ | ✅ 3 | аз backend | ✅ Product |
| `/tg/search` | 200 | ✅ базавӣ | ❌ **0** | `noindex, follow` ✅ | — |
| `/tg/offices` | 200 | ✅ худаш | ❌ **0** | `index, follow` | — |
| `/tg/faq` | 200 | ✅ худаш | ❌ **0** | `index, follow` | — |
| `/tg/news`, `/tg/blog`, `/tg/promotions` | 404 ✅ | ⚠️ ба `/tg` | 3 | `noindex` | — |
| `/tg/map` | ⚠️ **200** | ✅ худаш | ❌ 0 | `noindex` | — |
| `/tg/mortgage` | ⚠️ **200** | ✅ худаш | ❌ 0 | `noindex` | — |
| `/tg/compare`, `/tg/favorites` | 404 ✅ | ⚠️ ба `/tg` | 3 | `noindex` | — |
| `/tg/{номаълум}` | 404 ✅ | ⚠️ ба `/tg` | 3 | `noindex` | — |
| `/robots.txt` | 200 ✅ | — | — | `Allow: /` + `Host:` + `Sitemap:` | — |
| `/sitemap.xml` | 200 ✅ | — | — | `<urlset>`, 69 URL | — |

---

## 2. Корҳои ИҶРОШУДА

### 2.1 Sitemap (`backend/apps/public_site/sitemap.py`)

Файл аз нав сохта шуд. Се инварианти дар код ва тест бастаи он:

1. **Танҳо роҳи индексшаванда.** `NEVER_INDEXED_SUFFIXES = ("/search",
   "/compare", "/favorites")` ва саҳифаи ошёна ҳеҷ гоҳ намеафтанд — саҳифаҳои
   онҳо худашон `noindex` эълон мекунанд ва фиристодани онҳо ба crawler
   сигнали ба худ зид мебуд.
2. **Ҳеҷ URL-и филтрдор/саҳифабандӣшуда.** Тест `?`, `&`, `#` ва `/page/2`-ро
   дар ҳар роҳ мебандад.
3. **Ҳеҷ роҳи хомӯш.** Ҳар блок парчами feature-ро месанҷад.

**Чизи НАВ дар sitemap:**

| Манбаъ | Ҳолати пештара | Ҳоло |
|---|---|---|
| CMS (4.12) — `news/blog/faq/promotions` + саҳифаҳои статикӣ | ❌ `services_content.sitemap_entries` вуҷуд дошт, вале **ҲЕҶ ГОҲ ДАЪВАТ НАМЕШУД** | ✅ васл шуд |
| Офисҳо (4.13) | ❌ нест | ✅ ҳаст, танҳо агар ақаллан як офиси НАШРШУДА бошад |
| `/map` (4.8), `/mortgage` (4.10) | ❌ нест | ✅ ҳаст, танҳо бо `feature_map`/`feature_mortgage` |

**Sitemap index.** `build_sitemap_entries(site, section)` ва `sitemap_sections(site)`
илова шуданд; endpoint параметри `?section=core|projects|apartments|content` ва
майдони `sections`-ро медиҳад. Тақсим аз рӯи МАНБАЪ рафт (на аз рӯи буриши
сунъии 50 000), чунки invalidation низ маҳз аз рӯи ҳамин манбаъҳо меравад.

**Қарор: `/sitemap.xml` ЯК `urlset` монд.** Ҳадди воқеии протокол 50 000 URL
аст; tenant-и ҷорӣ 69 URL дорад. Гузариш ба `sitemapindex` ҳозир URL-и
`/sitemap.xml`-ро мешикаст ва аз Search Console бақайдгирии нав мехост, бе ҳеҷ
фоида. Пуштибонии backend ТАЙЁР аст — гузариш як қадам аст (`generateSitemaps`
дар `app/sitemap.ts`, ҳар `id` = як бахш).

### 2.2 Redirect-и каноникӣ (`backend/apps/public_site/redirects.py` — НАВ)

Ду сарчашмаи дубликат ҳал шуд:

1. **Slug-и кӯҳна** — барои квартираҳо аз `UnitPublicSlugHistory` (4.6).
2. **Шакли ғайриканоникии slug** — ҷустуҷӯи оммавӣ ДАР ҲАМА ҶО `__iexact` аст
   (`projects.public_services`, `services_content`, `properties.public_catalog`),
   бинобар ин `/tg/projects/DEMO-RESIDENCE` ҲАМОН саҳифаро бо коди **200**
   медод. Тафтиши зинда:
   `GET /api/public/v1/site/redirect/?kind=project&slug=DEMO-RESIDENCE&locale=tg`
   → `{"path":"/tg/projects/demo-residence"}`.

**Амният — чаро ҷавоб танҳо РОҲ (path) аст.** Агар ҳадафи аз база омада ба
`Location:` рост мерафт, як slug-и вайрон ба **open redirect** табдил меёфт.
Ду қабати муҳофизат:

* `_SAFE_SEGMENT_RE = ^[a-z0-9][a-z0-9_-]{0,119}$` — `.`, `/`, `\`, `:`, `%`,
  фосила ғайриимкон;
* `_SAFE_PATH_RE = ^(?:/[a-z0-9][a-z0-9_-]{0,119}){2,5}$` — ҳеҷ `//evil.tld`,
  ҳеҷ `https://…`, ҳеҷ query/fragment.

12 варианти хатарнок дар тест баста шудаанд (`//evil.example.com`,
`https://evil.example.com`, `/\evil…`, `\\evil…`, `../../etc/passwd`,
`javascript:alert(1)`, `foo%2f%2fevil`, …) — ҳамаашон `None` медиҳанд.

**Изолятсияи tenant.** Ҳар ҷустуҷӯ бо `company`-и ҳалшуда маҳдуд аст; таърихи
slug-и ширкати Б ҳеҷ гоҳ дар сарҳади ширкати А кор намекунад (тест).

**Дигар кафолатҳо:** роҳи аллакай каноникӣ redirect НАМЕГИРАД (занҷири бепоён
нест); ҳадафи таърих бояд ҲОЛО ҳам оммавӣ бошад (занҷири «301 → 404» нест);
локали дастгиринашаванда ҳеҷ гоҳ ба ҳадаф намеафтад; феатураи хомӯш redirect-ро
мебандад.

### 2.3 Security — **заҳролудкунии canonical аз рӯи host** (АСОСӢ)

**Ёфт шуд ва ислоҳ шуд.** `infrastructure/nginx/nginx.conf` сарлавҳаи
`X-Forwarded-Host`-ро на мегузорад ва на пок мекунад, вале
`lib/bootstrap.ts::publicRequestContext` маҳз ҳаминро ҳамчун шахсияти сайт
мегирифт:

```
$ curl -H 'X-Forwarded-Host: evil.example.com' http://demo.localhost:8081/tg
<link rel="canonical" href="http://evil.example.com/tg">      # ПЕШ
```

Ҳамон қимат ба `hreflang`, `og:url`, `@id`-и JSON-LD, `Sitemap:`-и robots.txt
ва — тавассути `resolutionHeaders` — ба худи backend ҳамчун host-и tenant
мерафт. Дар омехта бо cache (Next Data Cache ё CDN) ин на ба як дархост, балки
ба ҲАМАИ меҳмонон мерасид.

**Ислоҳ** — `trustedHost()`: ягона манбаи эътимоднок сарлавҳаи `Host` аст (онро
nginx худаш мегузорад, `proxy_set_header Host $host`). `X-Forwarded-Host` танҳо
вақте қабул мешавад, ки бо ҳамон host мувофиқ ояд ё зерсоҳаи яке аз
`PUBLIC_BASE_DOMAINS` бошад. `x-forwarded-proto` низ ба allowlist-и `http|https`
гузашт.

```
$ curl -H 'X-Forwarded-Host: evil.example.com' http://demo.localhost:8081/tg
<link rel="canonical" href="http://demo.localhost/tg">        # ПАС
```

**Хатти дуюми мудофиа** дар `app/sitemap.ts`: ҳар роҳи аз backend омада пеш аз
ба XML афтодан аз `isSafeSitemapPath` мегузарад ва URL-ҳои такрорӣ партофта
мешаванд — ҳатто payload-и вайроншуда наметавонад URL-и бегонаро ба sitemap
нависад.

**`robots.txt`:** бе host-и эътимоднок ҳеҷ чиз эълон намешавад (пурра
`Disallow: /`); директиваи каноникии `Host:` илова шуд.

**Қарори қасдона: дар `robots.txt` ҳеҷ `Disallow`-и роҳи алоҳида нест.**
Саҳифаҳои `/search`, `/compare`, `/favorites`, ошёна ва вариантҳои филтрдор
аллакай `noindex` эълон мекунанд. Бастани ҳамон роҳ дар robots.txt натиҷаи
МУҚОБИЛ медиҳад: crawler саҳифаро умуман намекушояд, `noindex`-ро ҳеҷ гоҳ
намебинад ва URL метавонад дар натиҷаҳо бе тавсиф боқӣ монад.

### 2.4 Analytics (`frontend/apps/public-site/lib/analytics.ts`)

14 рӯйдоди модулҳои 4.7–4.13 ба ҚАБАТИ МАВҶУДА илова шуданд (модели нав сохта
НАШУД): `search_perform`, `search_result_click`, `map_open`, `map_marker_click`,
`mortgage_calculate`, `mortgage_request_click`, `favorite_add`,
`favorite_remove`, `compare_add`, `compare_remove`, `compare_open`,
`inquiry_open`, `inquiry_submit`, `reservation_request_submit`.

Ҳамон allowlist-и СЕҚАБАТА бетағйир монд — ном, калидҳои payload ва ҚИМАТҲО.
Ҳеҷ калиди нав илова нашуд, яъне ҳеҷ роҳи нави баромади PII пайдо нашуд:

* матни ҷустуҷӯ намеравад — танҳо `filters: ["search"]` ва `result_bucket`;
* маблағ/фоиз/мӯҳлати ипотека намеравад;
* ном/телефон/email-и форма намеравад;
* координати корбар намеравад.

Дари ягона `analytics.track(event, input)` аст ва он рӯйдоди КАТАЛОГро қабул
намекунад (он методи худро дорад). Пешфарз хомӯш: `production` + tracker-и
эълоншуда + розигии ошкоро — ҳар се шарт ҳамзамон.

### 2.5 Performance — буҷети query

* `sitemap`: шумораи query дар tenant-и 1 квартира ва 25 квартира БАРОБАР аст
  (тест `test_sitemap_query_count_does_not_grow_with_apartment_count`).
  `published_slugs` `values_list` истифода мебарад, бинобар ин квартираҳо як
  query мемонанд; офисҳо як `values_list("updated_at")[:1]`.
* `redirect`: ≤ 12 query дар tenant-и 25 квартира — ин роҳ ҳеҷ гоҳ ба
  сканкунии каталог табдил намеёбад.

---

## 3. Камбудиҳои ЁФТАШУДА, ки дар файли agent-и ДИГАР ҳастанд

Ҳар се бо `curl`-и зинда тасдиқ шудаанд. Ислоҳи онҳо файлҳои соҳаи man нест
(қоидаи 1 — agent-ҳо ҳамзамон кор мекунанд), бинобар ин бо роҳи дақиқи ислоҳ
супорида мешаванд.

### F1 (МУҲИМ) — hreflang дар 9 route ГУМ мешавад

**Ҳолат:** `/tg/about`, `/tg/contact`, `/tg/projects`, `/tg/apartments`,
`/tg/search`, `/tg/offices`, `/tg/faq`, `/tg/map`, `/tg/mortgage` ҳеҷ
`<link rel="alternate" hreflang>` надоранд.

**Сабаб:** дар Next App Router метадода **пастоҳанг (shallow)** якҷоя мешавад:
агар саҳифа `alternates` эълон кунад, объекти `alternates`-и layout ПУРРА иваз
мешавад. `app/[locale]/layout.tsx` ҳам `canonical` ва ҳам `languages` медиҳад,
вале саҳифаҳо танҳо `alternates: { canonical }` мегузоранд ва бо ҳамин
`languages`-ро нест мекунанд.

**Ислоҳ (як хат дар ҳар саҳифа):**

```ts
const languages = Object.fromEntries(
  (bootstrap?.locales.supported ?? []).map((alt) => [
    alt,
    `${context.origin}${context.prefix}/${alt}/<segment>`,
  ]),
);
return { …, alternates: { canonical, languages } };
```

Файлҳо: `app/[locale]/{about,contact,projects,apartments,search,offices,faq,map,mortgage}/page.tsx`
ва `app/features/content/section.tsx`.

### F2 (миёна) — саҳифаи 404 `canonical`-и саҳифаи ГЛАВИРО эълон мекунад

**Ҳолат:** `/tg/nope-xyz`, `/tg/blog`, `/tg/compare` → HTTP 404, вале
`<link rel="canonical" href="http://demo.localhost/tg">` ва hreflang-и
саҳифаи асосӣ. Ин `canonical`-и меросӣ аз `layout.tsx` аст.

`noindex`-ро худи Next ба not-found илова мекунад, пас хатари индекс кам аст,
вале «noindex + canonical ба URL-и дигар» ба crawler сигнали зиддунақиз медиҳад.

**Ислоҳ:** дар `app/[locale]/[...rest]/page.tsx` `generateMetadata` илова кунед,
ки `alternates: {}` ва `robots: { index: false, follow: false }` диҳад.

### F3 (МУҲИМ) — `/map` ва `/mortgage` бо feature-и хомӯш **soft 404** медиҳанд

**Ҳолат:**

```
$ curl -sI http://demo.localhost:8081/tg/map        # features.map = false
HTTP/1.1 200 OK        ← бояд 404 мебуд
<title>Харитаи объектҳо — Demo Construction LLC</title>
```

Ҳамон ҳолат барои `/tg/mortgage`. Барои муқоиса `/tg/blog` дуруст 404 медиҳад.

**Сабаб:** `generateMetadata` парчами feature-ро НАМЕСАНҶАД ва бомуваффақият
ҳал мешавад; то он даме, ки `notFound()`-и компонент кор мекунад, Next аллакай
сарлавҳаро ирсол кардааст ва коди ҳолатро иваз карда наметавонад.

**Ислоҳ:** дарвозаи feature-ро ба `generateMetadata` низ гузоред:

```ts
if (!bootstrap?.features.map) notFound();   // дар generateMetadata
```

Файлҳо: `app/[locale]/map/page.tsx`, `app/[locale]/mortgage/page.tsx`.

### F4 (паст, dev-only) — origin бе порт

`nginx` `proxy_set_header Host $host` мегузорад (`$host` порт надорад), бинобар
ин canonical/sitemap дар dev `http://demo.localhost/...` мешаванд, на `:8081`.
Дар истеҳсолот (80/443) ин масъала нест ва E2E-и мавҷуда маҳз ҳамин рафторро
интизор аст (`bareHost`). Тағйир ТАЛАБ НАМЕШАВАД; агар лозим шавад — nginx
бояд `$http_host` диҳад.

### F5 (иттилоотӣ) — таърихи slug барои projects/buildings/content

Ҷадвали таърих ТАНҲО барои квартираҳо ҳаст (`UnitPublicSlugHistory`, 4.6).
Барои лоиҳа/бино/мазмун `redirects.py` ҳоло **каноникикунонии шакл**-ро
(ҳарфи калон/хурд) иҷро мекунад — ин сарчашмаи воқеии дубликат аст. Таърихи
пурраи slug модели нав ва migration дар `apps/projects` / `apps/public_site`
мехоҳад, ки берун аз файлҳои ин agent аст. Намунаи омода:
`UnitPublicSlugHistory` (`backend/apps/properties/models.py:1244`) — маҳдудияти
`UniqueConstraint(Lower("slug"), "company")` ҳатмист.

---

## 4. Файлҳои тағйирёфта

| Файл | Ҳолат |
|---|---|
| `backend/apps/public_site/sitemap.py` | аз нав навишта шуд (бахшҳо + CMS + офисҳо + map/mortgage) |
| `backend/apps/public_site/redirects.py` | **НАВ** |
| `backend/apps/public_site/views_public.py` | `?section` + `PublicRedirectView` |
| `backend/apps/public_site/serializers_public.py` | `sections`, `PublicRedirectSerializer` |
| `backend/apps/public_site/urls_public.py` | `site/redirect/` |
| `backend/tests/test_public_seo_hardening.py` | **НАВ** — 47 тест |
| `frontend/apps/public-site/app/sitemap.ts` | муҳофизи роҳ + деduplication |
| `frontend/apps/public-site/app/robots.ts` | `Host:`, дарвозаи origin |
| `frontend/apps/public-site/lib/bootstrap.ts` | **`trustedHost`** — ислоҳи host spoofing |
| `frontend/apps/public-site/lib/analytics.ts` | 14 рӯйдод + 14 сарчашмаи модулҳо + `track()` |
| `frontend/apps/public-site/lib/__tests__/seoHardening.test.ts` | **НАВ** — 24 тест |

## 5. Гейт

| Санҷиш | Натиҷа |
|---|---|
| `pytest tests/test_public_seo_hardening.py` | **47 passed** |
| `pytest` (sitemap/robots/CMS/офис/каталог — 5 модул) | **266 passed** |
| `ruff check` + `ruff format --check` | **All checks passed** |
| `mypy` (4 модули тағйирёфта) | **Success: no issues** |
| `vitest` (public-site, пурра) | **1119 passed** (1095 → +24) |
| `tsc --noEmit` | тоза |
| `curl` — 19 роҳ + 2 файли SEO + 6 варианти endpoint | ниг. §1, §2.2, §2.3 |
