# PHASE 4.2 — Landing Page ва CMS Sections

## Мақсад ва ҳудуд

Phase 4.2 homepage-и tenant-ро ҳамчун `LandingPage` ва рӯйхати тартибдори
`LandingPageSection` месозад. Он foundation-и Phase 4.1 (tenant resolution,
branding, locale routing, public media, permissions ва Redis cache)-ро истифода
мебарад. Catalog/detail route-ҳои project ва apartment ҳоло сохта нашудаанд;
картаҳои homepage аз ин сабаб non-clickable мебошанд.

## Модел ва registry

Барои ҳар ширкат танҳо як homepage-и фаъол вуҷуд дорад. `LandingPage` ҳолати
draft/published, metadata-и TJ/RU/EN, OG image, publisher, вақти publish,
`row_version` ва snapshot-и нашршударо нигоҳ медорад. `LandingPageSection`
type, position, visibility, status, layout/background, anchor, image, settings
ва интихобҳои project/unit/testimonial/partner дорад. Матни тарҷумашаванда дар
translation table-ҳои ҷудо нигоҳ дошта мешавад.

Registry-и `landing_schemas.py` даҳ type-ро дастгирӣ мекунад:

- `hero`
- `company_intro`
- `featured_projects`
- `featured_apartments`
- `statistics`
- `advantages`
- `testimonials`
- `partners`
- `contact_preview`
- `cta`

Ҳар settings payload `schema_version: 1` дорад ва бо allowlist-и қатъии field,
layout, icon, sort mode ва CTA destination санҷида мешавад. HTML/CSS/JavaScript
ва URI scheme-и arbitrary қабул намешаванд.

Барои илова кардани type-и нав:

1. schema/version ва validator-ро ба registry илова кунед;
2. publish serializer/service-и public-safe-и онро илова кунед;
3. case-и exhaustive-и `LandingPageRenderer` ва dashboard editor-ро илова кунед;
4. backend, renderer, accessibility ва unknown-type tests-ро нав кунед;
5. version-и мавҷударо тағйир надиҳед; schema-и навро ҳамчун version-и нав
   қабул карда, migration/normalizer-и backward-compatible диҳед.

Unknown type дар API-и internal рад мешавад; renderer онро бо structured warning
мегузаронад ва configuration-и private-ро нишон намедиҳад.

## Draft, preview ва publish

Editing танҳо draft tables-ро тағйир медиҳад. Publish дар transaction саҳифа,
section-ҳо ва translation-ҳоро lock карда, tenant/media/entity ownership,
default-locale content, як Hero, ordering, anchor uniqueness, SEO fallback ва
CTA safety-ро месанҷад. Танҳо баъди гузаштани ҳамаи validation-ҳо snapshot
атомӣ иваз мешавад.

Snapshot матн ва CMS configuration-и нашршударо ях мекунад. Reference-ҳои
inventory ҳамчун `dynamic_sources`-и internal нигоҳ дошта мешаванд: public
payload project/unit/status/price/statistics/contact-ро аз маълумоти ҷории
public-safe аз нав месозад. Ин draft-и CMS-ро фош намекунад, вале unpublish ё
тағйири inventory-ро фавран инъикос мекунад.

Preview token бо Django signing, salt-и versioned ва TTL-и 15 дақиқа дода
мешавад. Token company, page, page version ва actor-ро мебандад. Ҳар edit-и
баъдӣ token-ро stale мекунад; permission ва membership дар ҳар preview аз нав
санҷида мешаванд. Ҷавоб `private, no-store` ва `noindex, nofollow` аст ва token
дар audit log сабт намешавад.

## API

Public:

- `GET /api/public/v1/homepage/?locale=tg|ru|en`
- `GET /api/public/v1/homepage/?locale=...&preview_token=...`

Internal (JWT + company context):

- `GET|PATCH /api/v1/public-site/homepage/`
- `POST /api/v1/public-site/homepage/reorder/`
- `POST /api/v1/public-site/homepage/preview/`
- `POST /api/v1/public-site/homepage/publish/`
- `POST /api/v1/public-site/homepage/unpublish/`
- CRUD ва `duplicate` барои `/api/v1/public-site/homepage/sections/`
- tenant-scoped selector-ҳо дар
  `/api/v1/public-site/homepage/featured-options/{projects|apartments|testimonials|partners}/`

Public ва internal serializers ҷудоанд. Public schema row version, database ID,
consent note, private file metadata, draft/status-и internal ва
`dynamic_sources`-ро намебарорад.

## CMS ва localization

Dashboard route: `/settings/website/homepage`.

Editor page-level SEO ва OG image, locale tabs/completeness, section CRUD,
enable/disable, duplicate/archive, keyboard reorder, layout/background/anchor,
secure image upload, CTA/settings JSON ва featured selectors-ро дастгирӣ
мекунад. `row_version` stale overwrite-ро бо 409 пешгирӣ мекунад. Navigation
warning барои unsaved state, loading/empty/error states ва permission-aware
actions мавҷуданд.

TJ, RU ва EN ҷудо сабт мешаванд. Publish default locale-ро ҳатмӣ мекунад.
Public request locale-и дастгиришавандаро мегирад ва fallback-и deterministic
ба default locale истифода мекунад. Metadata ва JSON-LD ҳамон localized public
payload-ро истифода мебаранд.

## Cache ва invalidation

Homepage key:

`pubsite:homepage:<company_id>:<locale>:<row_version>`

Аз ин рӯ tenant ва locale collision надоранд. Preview/draft ҳеҷ гоҳ ба public
cache намераванд. Publish/unpublish, page/section/translation, testimonial,
partner, project, unit, building ва unit media signal-ҳо cache-и ширкатро
invalid мекунанд. Redis failure ҳамчун cache miss кор мекунад; correctness аз
cache вобаста нест.

## Security, media ва permissions

Service layer ҳамаи relation-ҳоро бо company filter месанҷад. Featured entity
бояд tenant-owned, active ва public бошад; parent project/building низ public
мемонад. Image/logo/avatar танҳо аз uploader-и мавҷуда, бо ownership,
ready-state ва public visibility қабул мешавад. Public serializer private media
URL намедиҳад.

Permission-ҳо:

- `public_site.view` — хондани CMS;
- `public_site.manage` — page/section editing ва featured selection;
- `public_site.preview` — signed preview;
- `public_site.publish` — publish/unpublish.

Ҳамаи create/update/reorder/archive/duplicate/selection/preview/publish/
unpublish амалҳо audit event бо actor, tenant ва safe summary месозанд.

## Public renderer, SEO ва favicon

Homepage Server Component мемонад; section-ҳо hydration талаб намекунанд.
Renderer semantic section, як H1, accessible name, stable image dimensions,
locale-aware number/price, lazy below-the-fold images ва reduced-motion CSS
дорад. Testimonials static мебошанд ва autoplay/carousel dependency надоранд.

Page metadata аз SEO title/description/OG image-и published ё fallback-и
localized сохта мешавад. Organization ва WebSite JSON-LD танҳо public-safe
branding/contact-ро истифода мебаранд.

`/favicon.ico` dynamic route bootstrap-и tenant-ро тавассути header-ҳои
middleware мегирад. Он favicon-и public-ро бо 307 медиҳад ё SVG fallback-и
cacheable месозад. Ҳамин route барои subdomain, custom domain ва
`/c/<slug>/favicon.ico` кор мекунад.

## Local development

```powershell
docker compose up -d --build
docker compose exec backend python manage.py migrate
cd frontend
npm.cmd run typecheck
npm.cmd run test:components
npm.cmd run build --workspace=@buildhub/public-site
```

Public routes: `http://demo-e2e.localhost:8081/tg` ва
`http://localhost:8081/c/demo/tg`. CMS:
`http://localhost:8081/settings/website/homepage`.

Phase 4.3/4.5 ҳангоми фаъол шудани projects/apartments routes бояд route
allowlist, feature availability ва card CTA-ро якҷоя фаъол кунанд. То он вақт
renderer broken link намесозад.
