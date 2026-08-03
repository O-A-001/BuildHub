# Phase 4.5 — меъмории каталоги оммавии квартираҳо

Ин ҳуҷҷат ҳолати **воқеан амалишудаи** Phase 4.5-ро тавсиф мекунад. Ҳар рақами
performance дар он аз иҷрои ҳақиқии `tests/test_apartments_performance.py` дар
PostgreSQL 16 гирифта шудааст (ниг. бахши «Индексҳо ва EXPLAIN»).

Қарордоди меъморӣ: `PHASE_4_5_CONTRACT_TJ.md`. Дар ҳолати зиддият қарордод
болотар аст; ин ҳуҷҷат натиҷаро шарҳ медиҳад ва фарқҳои маълумро ошкоро номбар
мекунад.

## Ҳадаф ва сарҳад

Phase 4.5 як чизи нав меорад: **рӯйхати оммавии квартираҳо бо филтр, тартиб ва
саҳифабандӣ**, ҷамъи идоракунии он аз dashboard.

Дар ин фаза НЕСТ: саҳифаи тафсилоти алоҳидаи квартира (Phase 4.6), муқоиса,
дилхоҳ, банди онлайн, калкулятори ипотека, харитаи интерактивии ошёна.

Маълумоти дохилӣ ба сарҳади оммавӣ ҳеҷ гоҳ намебарояд: муштарӣ, мӯҳлат ва
шартҳои банд, агенти таъиншуда, `internal_code`, `sales_note`,
`blocked_reason`, таърихи нарх, ҳуҷҷатҳои хусусӣ ва ҳар ID-и дохилӣ.

## Меъмории нашр

`Unit` аллакай `is_public` ва `is_featured` дошт, вале онҳо майдонҳои
**инвентарӣ** мебошанд (филтри chessboard, ҳисоботи фурӯш). Сарҳади оммавӣ
бояд тоза бошад, бинобар ин ҳамон намунаи `BuildingPublicProfile` (Phase 4.3)
ва `FloorPublicProfile` (4.4) такрор шуд:

| Модел | Вазифа |
|---|---|
| `UnitPublicProfile` | `public_id`, `public_slug`, `publication_status`, `is_public`, `is_featured`, `display_order`, медиа, нӯҳ парчами `show_*`, `published_snapshot`, `published_at`, `published_by` |
| `UnitPublicTranslation` | `(profile, locale)` — `public_title`, `short_description`; локал бо `CheckConstraint` ба `tg\|ru\|en` маҳдуд аст |

`publication_status` се ҳолат дорад: `draft` (ҳанӯз ҳеҷ гоҳ нашр нашудааст),
`published`, `unpublished` (нашр шуда буд ва гирифта шуд). Фарқи `draft` ва
`unpublished` барои аудит ва барои интерфейси dashboard муҳим аст.

Профил **lazy** сохта мешавад (`ensure_unit_profile`) ва ҳамеша ҳамчун `draft`
таваллуд мешавад — ҳеҷ migration ва ҳеҷ функсияи дигар квартираро худкор нашр
намекунад.

`published_snapshot` ТАНҲО мазмуни таҳриршаванда ва парчамҳои намоишро нигоҳ
медорад. **Нарх ва ҳолат қасдан дар snapshot НЕСТАНД** — агар онҳо ях мекарданд,
квартираи фурӯхташуда то нашри дубора «дастрас» менамуд ва нархи кӯҳна ба
муштарӣ нишон дода мешуд. Онҳо ҳамеша аз `Unit`-и зинда хонда мешаванд.

Баръакс, **матн ҳамеша аз snapshot** меояд (ҳам корт, ҳам ҷустуҷӯ). Агар
ҷустуҷӯ ба ҷадвали зиндаи `translations` мерафт, меҳмон метавонист бо ҷустуҷӯи
дуӣ ҳарф ба ҳарф матни ҳанӯз нанашршудаи таҳриргарро барқарор кунад.

### `public_status_override` сохта НАШУД

Қарордод (§2) онро рад кард ва иҷро ҳамин тавр мондааст. Сабаб: имконияти
дастӣ гузоштани ҳолати оммавӣ маънои онро дорад, ки ба муштарӣ дар бораи
дастрасии воқеӣ дурӯғ гуфтан мумкин мешавад — хатари ҳуқуқӣ ва обрӯӣ аз фоидаи
маркетингии он зиёд аст. Ба ҷои он `show_status=False` вуҷуд дорад: ҳолатро
тамоман нишон надодан мумкин аст, вале иваз кардан — не.

## Қоидаҳои волидайн (як функсия)

`unit_publish_blockers(profile)` ЯГОНА ҷоест, ки қоидаҳои волидайнро медонад.
Ҳам `publish`, ҳам bulk ва ҳам селектори каталог аз ҳамин мантиқ истифода
мебаранд. Квартира танҳо он вақт ба каталог медарояд, ки:

1. ширкат фаъол бошад;
2. `PublicSiteSettings` мавҷуд, `is_enabled` ва `published` бошад;
3. лоиҳа нашршуда, фаъол, нест-нашуда ва дар ҳолати archived/cancelled набошад;
4. бино ҳамон тавр;
5. ошёна нашршуда ва `is_visible` бошад — **агар ошёна дошта бошад**. Ошёна дар
   домен ихтиёрист (гараж, анбор), ва бе ин истисно чунин объектҳо ҳеҷ гоҳ нашр
   намешуданд;
6. худи объект дар ҳолати `draft/cancelled/archived` набошад ва нест нашуда бошад;
7. нарх ва медиа валид бошанд, ва локали пешфарз сарлавҳа дошта бошад.

Ҳар unpublish-и волидайн квартираро ФАВРАН аз каталог мебарорад: селектор ҳар
бор ҳолати ҷориро месанҷад, ҳеҷ парчами «денормализатсияшуда» нигоҳ дошта
намешавад.

## Mapping-и ҳолат

Манбаи ягона — `public_status_of(unit)` дар `public_services.py`.

| Ҳолати дохилии `Unit.Status` | Ҳолати оммавӣ |
|---|---|
| `available` (бе банди фаъол) | `available` |
| `available` + банди фаъол дорад | `reserved` |
| `reserved`, `booked` | `reserved` |
| `sold` | `sold` |
| `blocked`, `not_for_sale` | `not_available` |
| `draft`, `cancelled`, `archived` | **аз каталог ХОРИҶ** |
| `deleted_at` ё `is_active=False` | **аз каталог ХОРИҶ** |

Луғати `UNIT_PUBLIC_STATUS_MAP` бе fallback истифода мешавад: агар ба
`Unit.Status` ҳолати нав илова шавад ва ин ҷо фаромӯш гардад, функсия ошкоро
хато медиҳад, на ин ки объектро хомӯшона «дастнорас» кунад. Тест рӯйхатро аз
худи `Status.choices` мегирад, бинобар ин ҳеҷ ҳолат фаромӯш намешавад.

Дар selector ҳамон mapping ҳамчун annotation такрор мешавад
(`catalog_status_rank`, `_status_q`), то филтри `?status=` ва facet-и `statuses`
ҳамеша ҳамон рақамро диҳанд, ки худи рӯйхат медиҳад.

## Сиёсати нарх

* Манбаи ҳақиқат: `final_price` → `current_price` → `base_price`.
* Дар JSON **ҳамеша сатри Decimal**, ҳеҷ гоҳ float.
* Нархи `<= 0` нарх нест: объектро аз каталог мебарорад ва publish-ро мебандад.
* `show_price=False` → `price: null`, `price_per_m2: null`, `currency: null` ва
  `price_display: "public.apartments.price.hidden"`.
* Нарх нест, вале намоиш иҷозат дода шудааст →
  `price_display: "public.apartments.price.on_request"`.
* Backend ҲЕҶ ГОҲ матни тайёр намедиҳад — танҳо калиди i18n ё `null`.
* `price_per_m2` ба `show_price` низ вобаста аст: вагарна нархи «пинҳон» аз
  `price_per_m2 × total_area` барқарор мешуд ва пинҳонкунӣ бемаънӣ мебуд.
* `currency` танҳо вақте ба корт мебарояд, ки ягон қимати пулӣ воқеан нишон
  дода шавад. Бе ин, филтри `?currency=USD` канали ошкоршавӣ мешуд: меҳмон
  бозори мақсаднок ва тахминан категорияи нархи объекти нархпинҳонро муайян
  карда метавонист.
* **Табдили валюта ҳеҷ гоҳ иҷро намешавад.** Агар дар каталоги tenant зиёда аз
  як валюта бошад, филтри нарх бе `currency` рад мешавад
  (`apartment_catalog_invalid_filter`, `reason=APARTMENT_CATALOG_CURRENCY_REQUIRED`).
  Пурсиши иловагӣ ТАНҲО ҳангоми мавҷуд будани филтри нарх иҷро мешавад.

## Меъмории филтрҳо

### Инварианти марказӣ: filter-what-you-show

Ҳар facet ТАНҲО он чизеро филтр ва тартиб медиҳад, ки худи ҳамон профил нишон
доданашро иҷозат медиҳад. Ин на ороиш, балки **сарҳади бехатарӣ** аст:

* бе он меҳмон бо ҷустуҷӯи дуӣ дар `min_price`/`max_price` нархи «пинҳон»-ро то
  як сомонӣ дақиқ карда метавонист;
* `sort=price_asc` тартиби нархҳои пинҳонро ошкор мекард;
* `?building=` рабти квартираи «бе бино нишондодашуда»-ро медод.

Аз ин рӯ филтрҳо на ба `unit__final_price`, балки ба annotation-ҳои
`catalog_price`, `catalog_price_per_m2`, `catalog_area`, `catalog_floor`,
`catalog_currency`, `catalog_status_rank` такя мекунанд, ки худашон `show_*`-ро
дар бар мегиранд. Филтрҳои `project/building/floor/status/features` низ бо
`show_*`-и мувофиқ ҷуфт шудаанд.

### Параметрҳо

`locale, search, project, building, floor, unit_type, rooms, bedrooms,
min_area, max_area, min_price, max_price, currency, status, finishing,
orientation, features, available_from, sort, page, page_size, view`

Ҳар калиди дигар (utm ва ғайра) **хомӯшона нодида** гирифта мешавад ва ба
калиди cache намеафтад. Вале `sort`, `page_size` ва `view`-и нодуруст хатои
устувор медиҳанд — вагарна корбар «натиҷаи дигар»-ро бе ягон шарҳ мегирифт.

Ҷузъиёти коркарди вуруд:

* `rooms=1,2,4+` — `4+` маънои «чор ва зиёда»; дар каталоги воқеӣ миқдори
  ҳуҷраҳо думи дароз дорад ва checkbox барои 7, 8, 9 бемаъно аст.
* Рӯйхатҳо **sorted ва бетакрор** мешаванд: `rooms=1,2` ва `rooms=2,1` як
  дархостанд ва бояд як калиди cache гиранд.
* Матн: фазоҳо ба як норма меоянд ва **ҳамаи рамзҳои ғайричопӣ партофта
  мешаванд**. Ин ҳатмист: байти `NUL` (`?search=%00`) ба драйвери PostgreSQL
  мерасид ва тамоми каталогро ба 500 мебурд.
* `features` ТАНҲО кодҳои `is_filterable` ва `is_active`-ро қабул мекунад;
  чандто код семантикаи AND медиҳанд ва ҳар кадом `EXISTS`-и алоҳида мешавад
  (бе `JOIN`-и такрорӣ ва бе дубликати сатр).
* «Хусусияти мавҷуд» барои `boolean` танҳо `True` аст — вагарна объекти «лифт =
  не» дар филтри «лифт» пайдо мешуд.

### Филтрҳои вобаста

`GET /apartments/filter-options/` ҳамаи вариантҳоро аз ҲАМОН selector-и каталог
мегирад, бинобар ин **филтре, ки натиҷаи оммавӣ надорад, дар рӯйхат намеояд**.

Занҷир: `projects` (доираи пурра) → `buildings` (маҳдуд бо `?project=`) →
`floors` (маҳдуд бо `?building=`). Рӯйхати лоиҳаҳо ҳамеша аз доираи пурра
меояд — вагарна корбар пас аз интихоби лоиҳа дигар онро иваз карда наметавонист.

Facet-ҳо бо `values()+annotate()` дар queryset-и **тоза** ҳисоб мешаванд
(`_plain`): annotation-ҳои `catalog_*` метавонанд ба `GROUP BY` афтанд ва
ҳисобро вайрон кунанд. Маҳдудкунӣ бо subquery меравад, на бо рӯйхати ID —
даҳҳо ҳазор UUID ҳам трафикро ва ҳам ҳадди параметрҳои драйверро мешикаст.

`statuses` бо чор `count()`-и ошкоро ҳисоб мешавад (на бо `values()`), то рақами
facet ва шумораи натиҷаи худи филтр ҲАМЕША як хел бошанд.

`public_identifier`-и ошёна дар доираи **бино** ягона аст, на ширкат, бинобар ин
калиди snapshot ҷуфти `(бино, идентификатор)` аст — вагарна номи ошёнаи як бино
ба корти бинои дигар мерафт.

## Тартиб ва саҳифабандӣ

Allowlist: `featured, newest, price_asc, price_desc, area_asc, area_desc,
floor_asc, floor_desc, rooms_asc, rooms_desc, availability`.

Tie-breaker-и **ҳатмии** ҳамаи тартибҳо: `display_order ASC`,
`published_at DESC NULLS LAST`, `public_id ASC`. Бе он тартиби саҳифаҳо ноустувор
мешуд ва як объект метавонист дар ду саҳифа пайдо шавад.

Нарх/масоҳат/ошёнаи `NULL` **ҳамеша охир** (ҳам `asc`, ҳам `desc`).

Саҳифа: пешфарз 24, иҷозат `[12, 24, 36, 48]`. Саҳифаи берун аз ҳудуд →
404 `apartment_catalog_page_out_of_range` (на рӯйхати холӣ: рӯйхати холӣ
crawler-ро водор мекунад ҳазорон саҳифаи нестро индекс кунад).

## Сериализатсияи URL

Манбаи ҳақиқати ҳолати филтрҳо — **URL**. `lib/apartmentQuery.ts` ва
`app/features/apartments/query.ts` онро детерминистӣ мехонанд ва менависанд:

1. калидҳо бо тартиби **алифбоӣ**;
2. массивҳо бетакрор ва бо тартиби устувор (ададҳо — ададӣ, сатрҳо — бо коди
   рамз), бо вергул пайваст;
3. қимати **пешфарз дар URL нест** (`sort=featured`, `page=1`, `page_size=24`,
   `view=grid`);
4. қимати нодуруст **хомӯшона тоза** мешавад, на ин ки хато партояд — URL-и
   дастӣ, ҳаволаи кӯҳна ва бот набояд саҳифаро шикананд.

Аз ин ду кафолат мебарояд, ки тестҳо онҳоро месанҷанд: `serialize(parse(x))`
идемпотент аст, ва худи `serialize` низ нормализатсия мекунад.

`apps/public-site` бо тести `noDashboardImport` аз `@buildhub/types` ҷудо аст,
бинобар ин allowlist-ҳо дар ду ҷо такрор мешаванд. Дурустии такрор бо
`lib/__tests__/apartmentQueryContract.test.ts` дар CI санҷида мешавад: он
`packages/types/src/public-apartments.ts`-ро мехонад ва рӯйхатҳоро муқоиса
мекунад.

`useApartmentCatalog` ду қабати муҳофизат дорад (камбудии воқеии Phase 3):
`AbortController` дархости кӯҳнаро бекор мекунад, ва рақами пайдарпайӣ ҷавоби
дертар расидаи дархости кӯҳнаро ба ҳолат ГУЗАРОНДА НАМЕДИҲАД.

## Cache ва invalidation

Калид (қарордоди §8):

```
apt:<prefix>:<company>:<generation>:<locale>:<sha1(normalized query)>
```

`prefix` — `catalog` ё `filter-options`. TTL 600s.

`generation` аз **ду** ҳисобкунак иборат аст ва бо дефис пайваст мешавад
(на ҷамъ — вагарна `2+3` ва `3+2` як token медоданд ва cache-и кӯҳна барқарор
мешуд):

* `get_generation(company)` — ҳисобкунаки лоиҳа/бино/ошёна (аз 4.3–4.4);
* `get_apartments_generation(company)` — ҳисобкунаки маҳз каталоги квартираҳо,
  ҷамъи ҳисобкунаки **глобалӣ** барои ҳодисаҳои ғайри-tenant (масалан таърифи
  феатураи `company=NULL`).

Ҳарду ҳатмист. Дар як марҳилаи иҷро танҳо якум истифода мешуд ва тамоми
зерсохтори бекоркунӣ КОРНОКАРДА монда буд: сохтани `Reservation` ҷавоби cache-ро
тағйир намедод ва каталог то 10 дақиқа объекти БАНДШУДАРО «дастрас» нишон медод.

Бекоркунӣ ҳеҷ калидро нест намекунад — generation зиёд мешавад, ҷавобҳои кӯҳна
дигар ёфт намешаванд ва бо TTL худ мемиранд.

### Рӯйхати ҳодисаҳои invalidation

| Ҳодиса | Sender |
|---|---|
| ҳолат/нарх/масоҳат/навъи объект | `properties.Unit` |
| профили оммавӣ ва медиаи он | `properties.UnitPublicProfile` |
| матни оммавии объект | `properties.UnitPublicTranslation` |
| феатураи объект | `properties.UnitFeatureValue` |
| таърифи феатура (глобалӣ → generation-и глобалӣ) | `properties.UnitFeatureDefinition` |
| банд: create / expire / cancel / release | `reservations.Reservation` |
| publication-и лоиҳа | `projects.Project`, `projects.ProjectPublicProfile` |
| publication-и бино | `properties.Building`, `properties.BuildingPublicProfile` |
| publication-и ошёна | `properties.Floor`, `properties.FloorPublicProfile` |
| медиаи объект | `properties.UnitMedia` |
| метадодаи файли оммавӣ | `files.FileObject` |
| ҳолати сайти оммавӣ | `public_site.PublicSiteSettings` |
| ҳолати худи tenant | `companies.Company` |

Cache-и квартираҳо ва cache-и бино/ошёна **generation-и алоҳида** доранд ва ба
ҳамдигар занг намезананд. Сабаб: маҷмӯаи ҳодисаҳо фарқ мекунад — каталог ба ҳар
тағйири ҳолат/нарх/банди ЯК объект ҳассос аст, дар ҳоле ки саҳифаи бино асосан
ба profile ва media вобаста. Як generation-и муштарак маънои онро дошт, ки ҳар
таҳрири квартира тамоми cache-и биноро низ мепартояд.

**Preview ҲЕҶ ГОҲ ба cache намеафтад ва аз он хонда намешавад.**

### Он чи cache намебандад

HIT-и cache **2 query** мехӯрад, на 0: `PublicSiteSettings` (барои
`default_locale`, ки ба матни ҷавоб таъсир мерасонад) ва рӯйхати феатураҳои
`is_filterable` (барои тасдиқи `?features=…`) ПЕШ аз санҷиши cache хонда
мешаванд. Ҳарду ба ҳар ДАРХОСТ вобастаанд, на ба шумораи сатр; рақам собит аст
ва тест онро БАРОБАР месанҷад.

## Индексҳо ва EXPLAIN

`UnitPublicProfile.Meta` маҳз **се** индекс эълон мекунад:

| Индекс (migration `0010`) | Сутунҳо | Барои чӣ |
|---|---|---|
| `properties__company_90cb1e_idx` | `company_id, publication_status, display_order` | саҳифаи аввали каталог бо тартиби пешфарз |
| `properties__company_687403_idx` | `company_id, is_featured, publication_status` | блоки «Тавсияшуда» ва `sort=featured` |
| `properties__company_1a7be3_idx` | `company_id, publication_status, published_at` | `sort=newest` ва tie-breaker |

Индекси алоҳида барои `unit` лозим нест: `OneToOneField` аллакай индекси unique
месозад, ва `public_id` низ `unique=True` аст.

### Натиҷаи воқеии `EXPLAIN (ANALYZE, BUFFERS)`

Dataset: **10 лоиҳа / 30 бино / 300 ошёна / 10 000 квартира** (8 364 нашршуда,
30 600 сатри тарҷума), PostgreSQL 16, пас аз `ANALYZE`.

| Query-и §49 | Нақшаи ҷадвали `properties_unit_public_profile` | Вақти иҷро |
|---|---|---|
| `base_page` | `Index Scan using properties__company_90cb1e_idx` | **1.4 ms** |
| `featured` | `Index Scan Backward using properties__company_687403_idx` | **3.7 ms** |
| `price_sorted` | `Seq Scan` (дуруст — ниг. поён) | 22.4 ms |
| `area_sorted` | `Seq Scan` | 25.5 ms |
| `rooms_facet` | `Seq Scan` | 12.8 ms |
| `building_floor` | `Index Scan using …_unit_id_key` (аз индекси бино дар `properties_unit`) | **0.8 ms** |
| `search` | `Seq Scan` + `Seq Scan` дар 30 600 сатри тарҷума | 151.8 ms |

**Чаро `Seq Scan` дар чор ҳолат ДУРУСТ аст.** `price_sorted`, `area_sorted`,
`rooms_facet` ва `search` амалан ҳамаи сатрҳои нашршударо (8 364 аз 10 200)
мегиранд ва пурра тартиб/ҷамъбаст мекунанд. Барои чунин интихоб хондани
пайдарпай аз хондани тасодуфии ҳар сатр тавассути индекс ТЕЗТАР аст; маҷбур
кардани индекс он ҷо базаро суст мекард. Талаби «ҳеҷ гоҳ `Seq Scan`» кафолати
сохта мебуд: он planner-и дурустро сурх мекард ва ҳеҷ регрессияи воқеиро
намегирифт. Бинобар ин тест маҳз ду query-и «гарм»-ро мебандад ва талаб мекунад,
ки PostgreSQL **маҳз индекси эълоншударо** гирад — агар индекс аз
`Meta.indexes` бароварда шавад ё сутунҳояш ҷой иваз кунанд, planner ба
`Seq Scan + Sort` мегузарад ва тест фавран сурх мешавад.

### Индекси зиёдатӣ

Инвентари пурраи ҷадвал (**16 индекс**) дар тест ошкоро номбар шудааст ва
БАРОБАР санҷида мешавад: се эълоншуда ва 13 худкори Django (PK, `public_id`,
`unit_id`, `uq_unit_public_slug_company_ci`, панҷ FK, `created_at`,
`deleted_at`, ва ду индекси `public_slug`).

**Нуқтаи беҳбудӣ:** `public_slug` як `SlugField` аст ва Django ба он
`db_index=True`-и пешфарз мегузорад — аз ин ду индекси иловагӣ
(`…_public_slug_ba995230` ва `…_like`). Каталог онҳоро истифода намебарад:
ҷустуҷӯи slug ҳамеша дар доираи ширкат ва `__iexact` меравад, ва барои он
`uq_unit_public_slug_company_ci` хизмат мекунад. Ин ду индекс ба ҳар
`INSERT`/`UPDATE`-и профил хароҷот меоранд. Бартараф кардани онҳо
(`SlugField(db_index=False)`) ба Phase 4.6 гузошта шуд, зеро он migration-и нав
мехоҳад ва саҳифаи тафсилот метавонад ҷустуҷӯи slug-ро тағйир диҳад.

## Performance: рақамҳои воқеӣ

`docker compose -f docker-compose.test.yml run --rm backend-test
python -m pytest tests/test_apartments_performance.py` — **58 тест сабз**,
129 сония (PostgreSQL); ҳамон файл дар SQLite 30 сония.

### Шумораи query

| Ченак | Натиҷа |
|---|---|
| Ҳар query-и §49 (саҳифа/facet) | **1** — новобаста аз 200 ё 10 000 хона |
| `catalog_payload` бе cache | **5** (сайт, феатураҳо, `COUNT(*)`, саҳифа, prefetch-и хусусият) |
| `catalog_payload` бо cache | **2** (танҳо метадода) |
| Саҳифаи 12-сатра ва 48-сатра | **баробар** — ҳеҷ query ба ҳар сатр |
| Саҳифаи 1-сатра ва 12-сатра | **баробар** |
| Филтри омехта (7 оила + sort) | **баробар** барои 12 ва 48 сатр |
| `GET /units/{id}/public/` | дар tenant-и 10 000- ва 200-хонагӣ баробар |
| Preview-и bulk (25 сатр) | дар ҳар ду tenant баробар; `set_visibility` барои 10 ва 50 сатр низ баробар |
| Preview-и `publish` | `O(сатр)`, ҳадди `≤ 8` query ба сатр |

`publish` барои ҲАР объект қоидаҳои волидайнро месанҷад, зеро қарордод гузориши
САТРӢ талаб мекунад — ҷавоби «як хона нашр нашуд, вале намегӯям кадомаш» қобили
қабул нест. Пас `O(сатр)` ин ҷо интихоби бошуурона аст; тест ҳадди ҳар сатрро
мебандад, то касе беэҳтиёт query-и НАВ илова накунад.

### Вақти ҷавоб (10 000 хона, бе cache)

| Дархост | Вақт |
|---|---|
| `catalog_payload` пешфарз | **152 ms** (8 364 натиҷа) |
| `catalog_payload` бо филтри омехта | **100 ms** (309 натиҷа) |
| `catalog_payload` `sort=price_desc&page_size=48` | **145 ms** |
| `catalog_payload` ҷустуҷӯ (1 натиҷа) | **77 ms** |
| `filter_options_payload` | **421 ms** |

### Масъалаи кушода: N+1 дар `filter-options`

Арзиши `filter-options` аз шумораи САТРҲО вобаста нест, вале аз шумораи **лоиҳа
ва бино** вобаста аст: ба ҳар яке аз онҳо як query-и иловагӣ меафтад.

```
LARGE:  64 query = 24 + 10 лоиҳа + 30 бино
SMALL:  30 query = 24 +  2 лоиҳа +  4 бино
scoped: 37 query = 24 + 10 лоиҳа +  3 бино
```

**Сабаб.** `_project_options`/`_building_options` дар `public_catalog.py`
`.only("public_slug", "published_snapshot")` истифода мебаранд ва `company`-ро
дар бар намегиранд. Вале `TenantOwnedModel.from_db`
(`apps/common/models.py:213`) барои ҳар сатр `instance.company_id`-ро мехонад —
ин майдони DEFERRED аст, ва Django барои он як `refresh_from_db`-и алоҳида
(`SELECT id, company_id … WHERE id = %s`) иҷро мекунад.

**Ислоҳ (як калима):** ба ҳар ду `.only(...)` калиди `"company"` илова кардан.

Файл ба Agent A2 тааллуқ дорад, бинобар ин дар Phase 4.5 танҳо ЧЕН ва САБТ шуд.
Тест бо БАРОБАРИИ дақиқ навишта шудааст, на бо «ҳадди боло»: ҳар query-и НАВ
фавран сурх мешавад, ва пас аз ислоҳи `.only(...)` худи ҳамин тест сурх мешавад
ва маҷбур мекунад, ки формула ба ҳадди СОБИТ иваз шавад — камбудӣ фаромӯш
намешавад.

### `ANALYZE` — талаботи ҳатмии фикстура

Dataset дар дохили transaction-и тест сохта мешавад ва бо rollback нест
мегардад, бинобар ин autovacuum-и PostgreSQL онро ҲЕҶ ГОҲ намебинад. Бе
`ANALYZE` planner бо омори «ҷадвали холӣ» кор мекунад ва nested-loop-и
фалокатбор мегирад. Дар Phase 3 маҳз ҳамин камбудӣ тести latency-ро аз 0.08s ба
>11s кашола карда буд. Фикстура `ANALYZE`-ро пас аз сохтани ҳарду ширкат иҷро
мекунад.

Ҳамчунин фикстура `scope="module"` аст: сохтани 10 000 хона ~13 сония мегирад ва
фикстураи функсионалӣ онро барои ҳар яке аз ~30 тест такрор месохт (≈40 дақиқа).
Ин бехатар аст, зеро ҳамаи тестҳое, ки онро мегиранд, танҳо МЕХОНАНД.

## Нашри bulk

`POST /api/v1/units/public/bulk/` — панҷ амал:
`publish`, `unpublish`, `set_visibility`, `set_features`, `clear_featured`.

* Ҳадди `unit_ids`: **500**; такрор манъ; ID-и бегона хатои сатрӣ медиҳад.
* `clear_featured` ягона амалест, ки рӯйхати холиро иҷозат медиҳад — маънои
  «тамоми блоки тавсияшударо тоза кун».
* `commit=false` (**preview**) ҳеҷ чиз наменависад: ҳамон тафтишро мегузаронад
  ва мегӯяд, чандто воқеан тағйир меёбад, чандто аллакай чунин аст, ва
  кадомаш чаро намешавад.
* `commit=true` танҳо вақте менависад, ки ҲАМАИ сатрҳо тоза бошанд — як хатои
  сатрӣ тамоми batch-ро rollback мекунад (`apartment_bulk_validation_failed`).
* Ҳама чиз дар доираи tenant; `publish`/`unpublish` иҷозати ҷудогонаи
  `units.public_publish`-ро низ талаб мекунанд.
* Дар сатри audit рӯйхати ID то 50-то бурида мешавад (шумораҳо ҳамеша дақиқ);
  500 UUID сатри audit-ро беҳуда варам мекард.

## Preview

Ҳамон намунаи 4.2/4.4: токени `signing.dumps` бо salt-и
`buildhub.public-apartments.preview.v1`, ба **tenant ва actor** баста.

Худи токен ҳеҷ маълумоти домен надорад. Ҳангоми истифода ҳам узвияти ФАЪОЛ ва
ҳам иҷозати `units.public_preview` аз нав санҷида мешаванд — гирифтани иҷозат
токенро ФАВРАН мекушад. Ҳар нокомии ғайримӯҳлатӣ 401-и ЯКХЕЛА медиҳад
(`apartment_preview_invalid`); мӯҳлат — `apartment_preview_expired`.

Ҷавоби preview: `Cache-Control: private, no-store, max-age=0`,
`X-Robots-Tag: noindex, nofollow`, ҳеҷ гоҳ дар cache. Токен дар log намеафтад.

Дар preview дарвозаи нашри **худи профил** суст мешавад (то таҳриргар draft-и
худро бубинад), вале қоидаҳои волидайн пурра амал мекунанд: корти квартира
сарлавҳаи бино ва лоиҳаро аз snapshot-и НАШРШУДАИ онҳо мегирад, бинобар ин бе
нашри волидайн он корт холӣ мебуд, на «пешнамоиш». Дар preview матн аз ҷадвали
ЗИНДА хонда мешавад — маънои худи пешнамоиш ҳамин аст.

## API ва иҷозатҳо

### Оммавӣ (беном)

```
GET /api/public/v1/apartments/
GET /api/public/v1/apartments/filter-options/
```

Ҳарду ба `PublicSiteSettings.feature_apartments` вобастаанд; хомӯш → 404-и
локализатсияшуда.

### Manage (dashboard)

```
GET|PATCH /api/v1/units/{id}/public/          (PATCH бо expected_version)
POST      /api/v1/units/{id}/public/preview/
POST      /api/v1/units/{id}/public/publish/
POST      /api/v1/units/{id}/public/unpublish/
POST      /api/v1/units/public/bulk/
```

### Иҷозатҳо

| Код | Маъно |
|---|---|
| `units.public_view_config` | дидани танзимоти оммавӣ |
| `units.public_manage` | таҳрири профил ва матн |
| `units.public_media_manage` | cover ва нақшаи ошёна |
| `units.public_preview` | токени пешнамоиш |
| `units.public_publish` | publish / unpublish |
| `units.public_bulk_manage` | амалҳои гурӯҳӣ |

Зинанизом: `VIEW → MANAGE → FULL`. `FULL` танҳо ба роҳбарият (`owner`,
`director`, `sales_director`) дода мешавад; `branch_manager` фақат дида
метавонад. Сабаб — нашри нархи нодуруст фавран ба муштарӣ мерасад, ҳамон сатҳи
хатари профили бино.

### Кодҳои хато

| Код | HTTP |
|---|---|
| `apartment_catalog_invalid_filter` | 400 |
| `apartment_catalog_invalid_sort` | 400 |
| `apartment_catalog_page_out_of_range` | 404 |
| `apartment_not_public` | 404 |
| `apartment_wrong_tenant` | 404 |
| `apartment_parent_not_public` | 404 |
| `apartment_price_invalid` | 422 |
| `apartment_media_not_public` | 400 |
| `apartment_preview_invalid` | 401 |
| `apartment_preview_expired` | 401 |
| `apartment_publish_validation_failed` | 422 |
| `apartment_stale_version` | 409 |
| `apartment_bulk_validation_failed` | 422 |

`wrong_tenant` ва `not_public` қасдан ҳарду 404 медиҳанд: фарқи 403/404 худаш
маълумот медод, ки объект вуҷуд дорад.

## SEO

| URL | Индексатсия |
|---|---|
| `/{locale}/apartments` (бе ягон параметр) | **index, follow** |
| ҳар вариант бо филтр/ҷустуҷӯ/тартиб/саҳифа | `noindex, follow` |
| ҳар URL бо `preview_token` | `noindex, nofollow` |

`canonical` ҲАМЕША ба route-и базавӣ ишора мекунад — вагарна ҳазорон
комбинатсияи филтр ҳамчун саҳифаи ҷудогона индексатсия мешуд ва бюҷети crawl-и
tenant-ро мехӯрд.

`sitemap.xml` ТАНҲО route-и базавии каталогро дорад (`build_sitemap_entries`,
шарт — `feature_apartments`). URL-и тафсилоти хона ба Phase 4.6 гузошта шуд.

JSON-LD (`ItemList`) ҚОИДАҲОИ ҚАТЪӢ дорад:

1. саҳифаи `noindex` JSON-LD **ҳеҷ гоҳ** намегирад — додани маълумоти сохторӣ
   дар саҳифае, ки худамон гуфтем индекс накунад, сигнали зиддунақиз аст;
2. `offers` ТАНҲО вақте, ки нарх ВОҚЕАН оммавист; нархи «тахминӣ» сохта
   намешавад;
3. `availability`: танҳо воҳиди воқеан дастрас `InStock` мегирад; ҳолати номаълум
   ба `OutOfStock` меафтад (fail-safe);
4. ҳеҷ идентификатори дохилӣ — танҳо ҳамон маълумоте, ки аллакай дар DOM ҳаст;
5. ҳамаи қиматҳо escape мешаванд (`<`).

Саҳифаи аввал дар **SSR** гирифта мешавад: crawler ва корбари бе JS натиҷаи
воқеиро мебинанд, ва браузер барои ҳамон филтр дархости такрорӣ намефиристад.

## Дастрасӣ

* `FilterDrawer` мобилӣ: `role="dialog"`, `aria-modal="true"`,
  `aria-labelledby`, **фокус-трап** (Tab ва Shift+Tab давр мезананд), пӯшидан бо
  `Escape`, қулфи скролл ва **баргардонидани фокус** ба тугмаи кушоянда.
* Backdrop `aria-hidden="true"` аст ва фокус ҳеҷ гоҳ ба берун намеравад.
* Chip-ҳои филтри фаъол ва «ҳамаро тоза кун» — тугмаҳои воқеӣ бо матни возеҳ.
* Ҳолатҳои skeleton / empty / error матни локализатсияшуда доранд, на spinner-и
  бе шарҳ.
* `axe` дар тестҳои компонентӣ давонда мешавад (`ApartmentCatalog.test.tsx`).

## Стратегияи тест

**Backend — 442 тест** дар ҳафт файл:

| Файл | Тест | Чиро мебандад |
|---|---|---|
| `test_unit_public_profile.py` | 108 | модел, mapping-и ҳолат аз `Status.choices`, нарх, blockers, publish/unpublish, маҳдудиятҳои база |
| `test_apartment_catalog_api.py` | 166 | шакли ҷавоб, allowlist-и калидҳои корт, ҳар филтр, ҳар sort, саҳифабандӣ, хатоҳо |
| `test_apartment_catalog_isolation.py` | 15 | ҳеҷ сатри tenant-и дигар, ҳеҷ маълумоти дохилӣ |
| `test_apartment_cache.py` | 29 | калид, generation, ҳар ҳодисаи invalidation, preview дар cache нест |
| `test_unit_public_manage.py` | 35 | manage API, иҷозатҳо, `expected_version` |
| `test_unit_public_bulk.py` | 31 | панҷ амал, ҳадди 500, гузориши сатрӣ, atomicity |
| `test_apartments_performance.py` | 58 | N+1, буҷети query, latency, `EXPLAIN`, инвентари индекс, изолятсия дар ҳаҷм |

**Frontend:** `@buildhub/public-site test:components` (187 тест дар маҷмӯаи
apartments), `@buildhub/dashboard test:components` (41 тест дар
`features/unit-public`), `@buildhub/i18n test` (parity-и tg/ru/en).

**E2E:** `e2e/apartments/` — **52 тест дар 5 файл** (catalog, filters,
visibility, a11y-mobile, slow-ci). Фикстура tenant-и demo-ро тавассути manage
API-и ВОҚЕӢ ба ҳолати каноникӣ **converge** мекунад (бинои ҷудогонаи
`E2E-APT-BUILDING`, 14 квартираи published + 1 draft), на delete/create: `sold`
ҳолати терминалӣ аст ва «тозакунии пурра» имконнопазир аст.

### Гейтҳои CI (Phase 4.5)

| Job | Қадами нав |
|---|---|
| `backend` | «Phase 4.5 — apartment catalog suite must exist»: ҳафт файл ОШКОРО номбар мешаванд ва шумораи ҷамъшуда `≥ 400` бояд бошад |
| `backend-tests-postgres` | «Phase 4.5 — performance and DB-constraint gates (named)»: `test_apartments_performance.py` + `test_unit_public_profile.py` дар PostgreSQL |
| `frontend` | «Component tests (Phase 4.5 apartment catalog, explicit paths)»: се workspace бо роҳи ошкоро |
| `frontend-e2e` | «Playwright E2E (apartment catalog)» + тафтиши `--min-total 52`; ҳадҳои маҷмӯаи пурра `108 → 186`, `min-crm 58 → 75`, `@slow-ci 13 → 16` |

Ҳадҳои Playwright аз 4.2–4.4 боз монда буданд (108 дар ҳоле ки маҷмӯа 186 тест
дошт) — чунин фарқ муҳофизро нест мекунад: нест шудани 70 тест гейтро сабз
мемонд. Ҳамаи рақамҳо аз `npx playwright test --list` гирифта шудаанд.

> **ЭЗОҲИ 4.15.** Ҳамин камбудӣ ТАКРОР ШУД: то аудити ниҳоӣ ҳадҳо боз 186/31
> монда буданд, дар ҳоле ки маҷмӯа ба 191/36 расида буд. Навсозии ДАСТИИ рақам
> ҳар дафъа ақиб мемонад, бинобар ин `check-playwright-results.mjs` акнун
> ДУТАРАФА месанҷад — шумораи БЕШТАР аз ҳад низ хато аст, то ҳадди кӯҳна
> ҳатман ошкор шавад, на хомӯшона гузарад. Илова бар ин худи скрипт реҷаи
> `--self-test` гирифт ва он дар CI ҳатмист.

`vitest` барои филтре, ки ҳеҷ файл наёфт, бо хато мебарояд, бинобар ин
нест/номивазшавии файлҳои 4.5 фавран сурх мешавад. Дар қадами `backend` pipe
истифода намешавад: қадами оддии `run:` `pipefail` НАДОРАД ва хатои pytest дар
`pytest … | tee` гум мешуд — маҳз ҳамин муҳофиз хомӯшона сабз мемонд.

## Нуқтаҳои васеъшавӣ барои Phase 4.6

1. **Саҳифаи тафсилот.** `public_slug` ва `public_id` аллакай ҳастанд ва
   `detail_path` (`/{locale}/apartments/{slug}`) дар корт бармегардад, вале
   route дар frontend вуҷуд НАДОРАД: `APARTMENT_DETAIL_ROUTE_ENABLED = false`,
   CTA ба саҳифаи тамос мебарад. Кушодани route: сохтани
   `app/[locale]/apartments/[slug]/page.tsx`, endpoint-и
   `GET /api/public/v1/apartments/{slug}/`, ва илова кардани сабтҳои
   `apartment_detail` ба `build_sitemap_entries`.
2. **Slug ва redirect.** Пас аз publish slug бояд immutable шавад ва таърихи
   redirect лозим мешавад (ҳамон камбудие, ки дар 4.4 барои бино сабт шуд).
3. **Ислоҳи N+1-и `filter-options`** — як калима дар ду `.only(...)` (ниг. боло).
   Пас аз он `FILTER_OPTIONS_BASE_QUERIES` ба ҳадди собит табдил меёбад.
4. **`SlugField(db_index=False)`** — бартараф кардани ду индекси истифоданашаванда.
5. **Ҷустуҷӯи матнӣ.** Ҳозир `icontains` дар 30 600 сатр 152 ms мегирад. Барои
   tenant-и калонтар ин ба `GIN + pg_trgm` ё `SearchVector` гузаштан мехоҳад;
   шакли query аллакай дар як ҷо ҷамъ аст (`_search_condition`), бинобар ин
   иваз кардани он як функсияро дахл мекунад.
6. **Медиаи галерея.** Ҳозир танҳо `cover_image` ва `floor_plan_image` ҳастанд;
   галереяи квартира ҳамон намунаи `BuildingPublicGalleryItem`-ро такрор
   мекунад.
7. **`available` дар JSON-LD.** Пас аз пайдо шудани саҳифаи тафсилот ҳар корт
   `Product`-и худро мегирад ва `ItemList` ба `url`-и ҳақиқӣ ишора мекунад.
