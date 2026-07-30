# Phase 4.4 — меъмории саҳифаҳои оммавии бино ва ошёна

## Ҳадаф ва сарҳад

Phase 4.4 саҳифаи оммавии бино, интихоби ошёна ва preview-и хонаҳоро ба
меъмории public-site-и Phase 4.1–4.3 илова мекунад. `Building`, `Floor` ва
`Unit` манбаи ҳақиқати амалиётӣ мемонанд; API-и оммавӣ онҳоро мустақим
serialize намекунад. Маълумоти харидор, брон, шартнома, арзиши сохтмон,
таъминкунанда, корманд, audit ва файлҳои хусусӣ ба payload роҳ надоранд.

Apartment detail, reservation, compare, favorites, BIM/3D ва харитаи SVG ба
Phase 4.4 дохил нестанд. Preview-и хона дар ошёна пайванди шикаста надорад.

## Меъмории publication

Қабати алоҳида аз моделҳои зерин иборат аст:

- `BuildingPublicProfile` — slug, visibility, progress, media, snapshot,
  optimistic version ва ҳолати publication;
- `BuildingPublicTranslation` — TJ/RU/EN барои матн, CTA ва SEO;
- `BuildingPublicGalleryItem`, `BuildingAmenity`,
  `BuildingPublicDocument` — танҳо asset ва metadata-и ошкоро нашршуда;
- `FloorPublicProfile` — identifier, order, visibility, plan policy ва
  snapshot;
- `FloorPublicTranslation` — label, plan alt ва SEO-и TJ/RU/EN.

Draft дар ҷадвалҳои боло тағйир меёбад. Publish дар transaction payload-и
оммавиро месозад ва ба `published_snapshot` менависад. Public selector танҳо
snapshot-и охирини `published`-ро мехонад. Аз ин рӯ тағйири draft маълумоти
аллакай нашршударо бесадо иваз намекунад. Ҳеҷ data migration бино ё ошёнаро
худкор нашр намекунад; profile lazily ҳангоми кушодани editor сохта мешавад.

## Slug ва identifier

`public_slug` normalized ва дар доираи `(company, project)` ба таври
case-insensitive ягона аст. Калимаҳои reserved рад мешаванд. Баъди publish
slug immutable аст; redirect history дар ин фаза сохта нашудааст.

Identifier-и ошёна дар доираи бино case-insensitive unique аст. Default-ҳо
`basement-N`, `ground` ва `floor-N` мебошанд. URL ҳеҷ raw database ID
намедиҳад:

```text
/{locale}/projects/{project_slug}/buildings/{building_slug}
/{locale}/projects/{project_slug}/buildings/{building_slug}/floors/{identifier}
```

Path-mode префикси `/c/{tenant_slug}`-ро аз request context-и Phase 4.1 мегирад.

## Тартиби ошёна

Тартиб аз `display_order`, баъд аз навъи ошёна, рақами ададӣ ва public ID
deterministic аст. Таҳхона, ошёнаи заминӣ, ошёнаҳои рақамӣ ва ошёнаҳои
техникӣ аз string-sort вобаста нестанд. Reorder ва bulk publish/hide ҳамаи
сатрҳоро дар як transaction, бо company/building scope ва
`expected_version` коркард мекунанд; як stale item тамоми амалро rollback
мекунад.

## Status mapping ва aggregate

Mapping танҳо дар `public_services.map_public_unit_status` мутамарказ аст:

| Ҳолати дохилӣ | Ҳолати оммавӣ |
| --- | --- |
| `available` | `available` |
| `reserved`, `booked` | `reserved` |
| `sold` | `sold` |
| `blocked`, `not_for_sale` ва дигар ҳолатҳои фаъол | `not_available` |
| `draft`, `cancelled`, `archived` ё сатри ғайрифаъол | аз payload хориҷ |

Customer identity, expiry ва сабаби block намебароянд. Aggregate-ҳо бо
company/project/building/floor scope ва filtered query сохта мешаванд. Price-и
нодуруст сарфи назар мешавад; preview то 120 хона bounded аст.

## Амнияти media, plan ва document

Ҳар file бояд ба tenant тааллуқ дошта, public бошад ва ҳолати
`READY`/`UPLOADED` дошта бошад. Барои тасвир танҳо AVIF, GIF, JPEG, PNG ва WebP
қабул мешаванд. SVG ва HTML пурра рад мешаванд; аз ин рӯ script, handler,
external reference ё inline markup ворид намешавад. Document танҳо аз MIME
allowlist-и brochure/plan/overview/permit/price-list/presentation мегузарад.
Private CAD/BIM, KYC ва contract қабул намешаванд. URL аз file service-и
public-safe сохта мешавад, на аз storage key.

Матнҳои title, caption, alt ва SEO marker-ҳои HTML/script-ро рад мекунанд.
JSON-LD бо `JSON.stringify` сохта шуда, аломати `<` ба `\u003c` табдил
мешавад. CTA танҳо phone/email-и танзимоти оммавии tenant-ро истифода мебарад.

## Preview

Механизми signed preview-и Phase 4.2/4.3 reuse шудааст. Token кӯтоҳумр,
tenant-, project-, building-, actor-, permission- ва version-bound аст.
Floor token илова бар ин ба floor ва version-и floor баста аст. Edit ё version
change token-и пешинаро бекор мекунад. Preview ба public cache намедарояд,
`Cache-Control: no-store` ва `noindex` дорад; audit танҳо issuance-ро бе
қимати token сабт мекунад. `?preview=true` дастгирӣ намешавад.

## Publish ва unpublish

Publish-и бино project-и published, company/site-и фаъол, slug, title-и
default locale, media/document ownership, progress 0–100 ва ҳамаи public
policy-ҳоро месанҷад. Publish-и ошёна parent building-и published, identifier,
order, translation ва plan-и бехатарро талаб мекунад.

Unpublish-и бино detail/floor-ҳоро 404 мекунад, card-ро аз project detail ва
URL-ро аз sitemap хориҷ мекунад. Unpublish-и ошёна selector ва route-и онро
хориҷ мекунад. Ҳар update/preview/publish/unpublish/reorder/bulk дар audit бо
actor, tenant, project, building/floor, action, correlation context ва safe
diff сабт мешавад.

## Cache ва invalidation

Cache key generation дар `properties.public_cache` tenant, locale, project
slug, building slug, floor identifier ва generation-и publication-ро дар бар
мегирад. Building list/detail, floor list/detail ва sitemap cache мешаванд.
Signal ва service mutation-ҳо generation-ҳои building/floor, project detail,
landing ва sitemap-ро зиёд мекунанд. Тағйири Unit status/price/area/layout,
file metadata, publish/unpublish ва site/domain state низ cache-и вобастаро
бекор мекунад. Tenant ID қисми ҳатмии key аст, бинобар ин cache-и A дар B
истифода намешавад.

Endpoint-ҳои public throttle-и муштараки `public_bootstrap` доранд. Ҳадди
пешфарз 600 дархост/дақиқа ба IP аст ва аз `THROTTLE_PUBLIC_BOOTSTRAP`
танзим мешавад. Ин ҳад SSR-и project/building/floor-ро аз IP-и ягонаи
frontend бе 429-и бардурӯғ мегузаронад, вале муҳофизати abuse-ро нигоҳ
медорад; санҷиши throttle бо rate-и пасти муваққатӣ иҷро мешавад.

## SEO ва sitemap

Building detail canonical, hreflang-и TJ/RU/EN, localized title/description,
OG image, breadcrumb ва JSON-LD-и `Organization`, `BreadcrumbList`,
`WebPage`/`Place` дорад. Draft/preview noindex аст.

Floor page метавонад thin ё такрорӣ бошад. Қарори Phase 4.4:
`noindex,follow` ва canonical ба URL-и худаш; floor URL ба sitemap дохил
намешавад. Ин navigation-ро нигоҳ медорад, вале thin content-ро index
намекунад. Sitemap танҳо tenant/site/project/building-и фаъол ва published-ро
бо се locale ва `lastmod` медиҳад.

## API ва permission

Public API read-only, tenant-aware, locale-aware ва published-only аст.
Internal API JWT ва tenant header талаб мекунад. Permission-ҳо:

- `buildings.public_view_config`;
- `buildings.public_manage`;
- `buildings.public_media_manage`;
- `buildings.public_document_manage`;
- `buildings.public_preview`;
- `buildings.public_publish`;
- `floors.public_manage`;
- `floors.public_publish`.

Edit аз publish ҷудо аст. Queryset-и internal API ҳамеша
`for_company(request.company)` ва relation-и project/building-ро месанҷад;
cross-tenant IDOR мувофиқи convention 404 медиҳад.

## Accessibility ва frontend

Building detail як H1, breadcrumb, progressbar, alt text, keyboard lightbox ва
focus return дорад. Floor selector рӯйхати семантикии `ul/li`, URL-sync,
`aria-current`, Arrow/Home/End, focus-visible ва scroll-и mobile дорад.
Availability бо text + icon/shape + color ва legend дода мешавад. Plan надошта
бошад, empty state ва list-и хонаҳо боқӣ мемонад; ҳар visual list fallback
дорад. Reduced motion ва 200% zoom layout-ро намешикананд.

Analytics marker-ҳо танҳо public ID/identifier ва номи event доранд:
`building_view`, `building_gallery_open`, `floor_select`, `floor_view`,
`unit_preview_click`, `building_document_download`, `building_phone_click` ва
`related_building_click`. Phone/email/token ба payload-и analytics намеравад.

## Санҷиш ва performance

Model/service/API test-ҳо slug, snapshot, status mapping, allowlist, preview,
stale version, transaction rollback, cache, sitemap, payload allowlist,
query budget ва ду tenant-ро мепӯшонанд. Component test-ҳо keyboard, ARIA,
Axe, editor permissions ва versioned mutations-ро месанҷанд. Playwright
public routes, locale, gallery, floor navigation, fallback, dashboard,
preview/publish/unpublish, sitemap, mobile overflow ва Axe-ро месанҷад.

Query budget ва response-size assertion дар test собит аст; serializers
`select_related`/`prefetch_related` ва aggregate-и bounded истифода мекунанд.
Тасвирҳо lazy load мешаванд, ба ғайр аз hero; canvas/BIM dependency ва
hydration-и вазнин илова нашудааст.

## Extension point барои Phase 4.5 ва 4.6

Phase 4.5 метавонад CTA/contact lead-ро ба public ID-и бино ва identifier-и
ошёна пайвандад, бе додани raw ID. Phase 4.6 метавонад `PublicUnitPreview`-ро
бо feature-flag ба apartment detail route пайвандад. Барои interactive plan
schema-и оянда бояд normalized coordinate/hotspot, server-side validation,
unit binding ва ҳамеша list fallback дошта бошад; arbitrary SVG markup ё
mouse-only interaction иҷозат дода намешавад.
