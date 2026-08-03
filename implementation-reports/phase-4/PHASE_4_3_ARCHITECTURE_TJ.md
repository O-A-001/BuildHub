# Phase 4.3 — меъмории каталоги оммавӣ ва саҳифаи лоиҳа

## Қарори меъморӣ

Phase 4.3 меъмории hybrid-ро истифода мебарад. `Project`, `Building` ва `Unit`
манбаи маълумоти амалиётӣ мемонанд, аммо мазмун ва идоракунии нашри оммавӣ дар
моделҳои алоҳида нигоҳ дошта мешаванд:

- `ProjectPublicProfile`;
- `ProjectPublicTranslation`;
- `ProjectPublicGalleryItem`;
- `ProjectAmenity`;
- `ProjectPublicDocument`.

Ин ҷудокунӣ API-и оммавиро аз CRM, хароҷот, шартномаҳо, қайдҳои дохилӣ ва
ҳуҷҷатҳои хусусӣ муҳофизат мекунад. Ҳамаи объектҳо бо `company` маҳдуд буда,
пайвандҳои media/document ҳам аз рӯи tenant ва ҳам аз рӯи public visibility
санҷида мешаванд.

## Publication ва snapshot

`ProjectPublicProfile` ҳолатҳои `draft` ва `published` дорад. Publish дар як
transaction чунин корҳоро иҷро мекунад:

1. `row_version`-ро барои optimistic locking месанҷад;
2. ҳолати ширкат ва website, slug, тарҷумаи пешфарз, progress, сана, media,
   document ва amenity-ҳоро месанҷад;
3. мазмуни public-ро ба `published_snapshot` нусха мегирад;
4. `is_public`, `published_at` ва `published_by`-ро сабт мекунад;
5. audit event менависад ва cache-и tenant-ро invalidation мекунад.

Матни баъд аз publish таҳриршуда draft мемонад ва то publish-и нав ба public
намебарояд. Aggregate-ҳои бехатари inventory — шумораи воҳидҳои дастрас, нархи
пасттарин ва preview-и биноҳо — аз ҳолати ҷории `Unit` ва `Building` ҳисоб
мешаванд. Unpublish фавран catalog, detail, landing ва sitemap-ро нав мекунад.

## Slug ва тарҷума

`public_slug` дар ҳудуди tenant case-insensitive unique, normalized ва аз
reserved word-ҳо муҳофизат шудааст. Барои пешгирии broken link он баъд аз
publish immutable аст. URL дар ҳар се забон slug-и ягона дорад:

```text
/{locale}/projects/{public_slug}
```

Тарҷумаҳои `tg`, `ru`, `en` title, short/full description, location/status,
CTA, SEO ва image alt-ро фаро мегиранд. Gallery caption/alt, amenity
title/description ва document title низ се забон доранд. Қоидаи fallback:
locale-и дархостшуда → locale-и пешфарзи site → аввалин тарҷумаи пур.

## Catalog

Endpoint:

```http
GET /api/public/v1/projects/
```

Selector танҳо profile-и `published + is_public`, project-и фаъол ва tenant-и
ҳалшударо мегирад. Search танҳо дар title, short description, public location
ва city кор мекунад. Филтрҳо: `status`, `city`, `completion`, `featured`.
Sort-ҳои allowlist: `featured`, `newest`, `oldest`, `completion`, `progress`,
`price_asc`, `price_desc`. Pagination server-side аст, `page_size` аз 24 зиёд
намешавад ва tie-breaker-и охирин `pk` мебошад.

Card raw project ID надорад. Он танҳо slug/public ID, мазмуни localized,
тасвири public, ҳолат, progress, сана, нарх, шумораи воҳидҳои public ва шумораи
биноҳои фаъолро медиҳад.

## Project detail

Endpoint:

```http
GET /api/public/v1/projects/{slug}/
```

Payload-и allowlist hero, description, location, progress, statistics,
building preview, apartment summary, gallery, amenities, public documents,
related projects, CTA ва SEO-ро медиҳад. Apartment summary танҳо unit-ҳои
`is_public + is_active`-и биноҳои фаъолро ба гурӯҳҳои public-safe-и total,
available, reserved ва sold ҷамъ мекунад; draft, blocked, not-for-sale,
cancelled ва archived хориҷ мешаванд. Нархи ибтидоӣ ва available count танҳо
аз unit-и воқеан available ҳисоб мешавад. Ҳуҷҷат танҳо бо `is_public`, MIME-и
иҷозатшуда ва `FileObject.is_private=False` бармегардад.

Public web бо Next.js server rendering сохта шудааст. Metadata canonical ва
hreflang-и TJ/RU/EN, Open Graph ва JSON-LD graph-и `Organization`,
`BreadcrumbList` ва `WebPage` дорад. JSON-LD пеш аз render аз аломати `<`
escape мешавад. Preview `noindex, no-store` аст.

Барои пайвасти analytics-и бе PII marker-ҳои allowlist-и `project_view`,
`project_gallery_open`, `project_document_download`, `project_phone_click`,
`project_social_click` ва `project_related_click` ҳамчун
`data-analytics-event` дода мешаванд; raw search, token ё маълумоти шахсӣ
фиристода намешавад.

## Preview ва permissions

Preview token кӯтоҳмуддат, signed, tenant-bound, project-bound, actor-bound,
permission-bound ва version-bound аст. Тағйири `row_version` token-и пешинаро
бекор мекунад. API-и дохилӣ permission-ҳои зеринро ҷудо месанҷад:

- `projects.public_view_config`;
- `projects.public_manage`;
- `projects.public_media_manage`;
- `projects.public_document_manage`;
- `projects.public_preview`;
- `projects.public_publish`.

Publish аз edit ҷудо аст. Lookup-и profile ҳамеша project ва company-и request
-ро якҷоя истифода мебарад, бинобар ин cross-tenant IDOR бо 404 анҷом меёбад.

## Cache ва invalidation

Catalog ва detail бо cache key-и tenant, locale, generation, slug ва ҳамаи
query-параметрҳои allowlist нигоҳ дошта мешаванд. TTL даҳ дақиқа аст.
`post_save/post_delete` барои profile, translation, gallery, amenity, document,
Project, Building, Unit, PublicSiteSettings ва FileObject generation-и tenant-ро
зиёд мекунад ва cache-и homepage-и Phase 4.2-ро низ пок мекунад. Next SSR барои
homepage/catalog/detail/sitemap fetch-и `no-store` истифода мебарад, то
publish/unpublish фавран намоён шавад; cache-и асосии payload дар backend
мемонад. Preview ба cache-и public ворид намешавад.

## SEO ва sitemap

Sitemap route-и catalog ва ҳар project-и published-ро бо `lastmod` ва
hreflang-и `tg/ru/en` месозад. Draft, preview, project-и unpublish ва tenant-и
ғайрифаъол дохил намешаванд. Metadata-и catalog барои filter/search/page
`noindex,follow` мегирад, то duplicate index пайдо нашавад.

## Accessibility ва performance

Catalog semantic list, label-и ҳамаи filter-ҳо, count-и `aria-live` ва
pagination-и semantic дорад. Detail як `h1`, breadcrumb, progressbar ва
document label дорад. Gallery бо keyboard кушода мешавад, Arrow/Escape ва focus
return/trap-ро дастгирӣ мекунад; autoplay надорад. CSS `prefers-reduced-motion`
ва mobile overflow-ро фаро мегирад.

Query-budget бо `CaptureQueriesContext` ва response-size бо byte length санҷида
мешавад. Selector-ҳо `select_related`, `prefetch_related`, aggregate ва
pagination-ро истифода мебаранд.

## Test fixture ва нуқтаҳои васеъшавӣ

Fixture-и backend site-и published, се тарҷума, як amenity, building ва ду unit
месозад; танҳо як unit public аст. Fixture-и E2E profile-и project-и demo-ро
idempotent нав карда, gallery image, brochure, amenity, як unit-и public ва
related project месозад, publish/unpublish/preview ва dashboard editor-ро аз
stack-и воқеӣ месанҷад.

Phase 4.4 метавонад navigation ва section-ҳои иловагии public-ро ба ҳамин
tenant resolver/cache generation пайваст кунад. Phase 4.5 метавонад CTA-и
project detail-ро ба apartment catalog барад; то он вақт CTA танҳо phone/email
мебошад ва broken route намесозад.
