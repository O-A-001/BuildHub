# Phase 1 + 2 — Ҳисоботи ниҳоии Frontend

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

## Хулоса

| Соҳа | Ҳолат |
|------|-------|
| Типҳо ва api-client | **PASS** |
| i18n се забон (tg/ru/en) | **PASS** |
| Auth бе localStorage | **PASS** |
| Route-ҳои Phase 2 | **PASS** — аз 10 то 34 саҳифа |
| Саҳифабандӣ | **PASS** — компоненти умумӣ + ҳолат дар URL |
| Тестҳои component (RTL) | **PASS** — 123/123 сабз |
| E2E (Playwright) | **PASS** — 28/28 маҳаллӣ ва дар CI |

## 1. Типҳо ва API-client

`@buildhub/types` (1000+ сатр) ҳамаи моделҳои Phase 2-ро тавсиф мекунад:
Project, Building, Block, Entrance, Floor, UnitType, Unit (бо ҳамаи ~30
майдони нав), таърихи ҳолат ва нарх (бо `source`, `metadata`,
`version_before/after`), UnitFeatureDefinition/Value, медиа ва ҳуҷҷатҳои ҳар
се сатҳ, ImportJob, Chessboard, InventoryStats ва **AllowedActions**.

Типҳо бо API-и ВОҚЕӢ мувофиқанд: ба ҷои як interface-и калон типҳои
ҷудогона мувофиқи shape-и ҳар endpoint — `UnitListItem`, `UnitDetail`,
`UnitCreateInput`, `UnitUpdateInput` (бе майдонҳои нарх) ва
`ChangeUnitPriceInput`. Майдоне, ки API ҳамеша бармегардонад, дигар ихтиёрӣ
нест; nullable ҳамчун `T | null` эълон шудааст, на бо `?`.

`@buildhub/api-client`: методҳо барои ҳар endpoint; ҳар mutation
`expected_version` мефиристад; ҳар рӯйхат `page`/`page_size` мегирад ва
`Paginated<T>` бармегардонад. Refresh-и single-flight ва коркарди ҷавоби
ғайри-JSON нигоҳ дошта шуданд.

## 2. i18n — се забон

`Locale = "tg" | "ru" | "en"`, забони пешфарз — тоҷикӣ. ~430 калид дар ҳар
забон бо маҷмӯи **якхела**; тест ин баробариро дар ҳар ду самт месанҷад.

Гурӯҳҳо: `nav.*`, `common.*`, `status.*` (9 ҳолат), навъҳои ороиш/ҳолат/
манзара, навъҳои тахфиф, навъҳои медиа ва ҳуҷҷат, манбаъҳои таърих,
`action.*` (маҳз ҳамон сатрҳое, ки `allowed-actions` бармегардонад),
`field.*`, `dialog.*`, `success.*` ва **`error.*` барои ҳар коди backend**
(аз ҷумла `stale_version`, `expected_version_required`,
`invalid_status_transition`, `rate_limit_exceeded`).

`formatMoney` **ҳеҷ гоҳ** ба float табдил намедиҳад: қисми бутун ба `BigInt`
мегузарад, қисми касрӣ сатр мемонад — тест нигоҳ доштани 16 рақамро тасдиқ
мекунад.

## 3. Auth бе localStorage

Тафсилот дар `PHASE_1_2_SECURITY_FINAL_TJ.md`. Мухтасар: `access` танҳо дар
хотира, `refresh` дар cookie-и HttpOnly, `X-CSRF-Token` дар ҳар дархост,
калидҳои кӯҳна ҳангоми боркунӣ тоза мешаванд.

## 4. Route-ҳо (34 саҳифа)

```
/projects  /projects/new  /projects/[id]  /projects/[id]/edit
/projects/[id]/buildings  /projects/[id]/media  /projects/[id]/documents
/buildings/[id]  /buildings/[id]/edit  /buildings/[id]/hierarchy
/buildings/[id]/chessboard  /buildings/[id]/media  /buildings/[id]/documents
/units  /units/new  /units/[id]  /units/[id]/edit  /units/[id]/pricing
/units/[id]/history  /units/[id]/media  /units/[id]/documents
/units/bulk-create  /units/bulk-update  /units/import  /units/chessboard
+ саҳифаҳои Phase 1 (dashboard, members, branches, audit, login, …)
```

`/inventory` ва `/inventory/import` ба route-ҳои нав redirect мекунанд, то
истинодҳои кӯҳна кор кунанд.

### Принсипҳои риояшуда

1. **Рӯйхати ҳолатҳо ҳеҷ гоҳ дар frontend hardcode намешавад.** Амалҳо ва
   гузаришҳо аз `GET /units/{id}/allowed-actions/` меоянд, ҳамроҳи
   `requires_reason` ва `required_permission`.
2. Ҳар mutation `expected_version` мефиристад; ҳангоми `409 stale_version`
   паёми маҳаллисозидашуда нишон дода, маълумот аз нав гирифта мешавад.
3. Пул ва масоҳат ҳамчун **сатри Decimal**; арифметикаи float нест.
4. Ҳамаи матни user-facing тавассути калидҳои i18n.
5. Ҳолати loading / error / empty дар ҳар саҳифа.

## 6. Санҷиш

```
npm run typecheck   -> exit 0 (ҳар 4 app)
npm run lint        -> No ESLint warnings or errors
npm run build       -> муваффақ, 20 саҳифаи статикӣ
npm run test        -> 62 сабз (api-client 36, i18n 26)
npm run test:components -> 123/123 сабз
npx playwright test                     -> 28/28 сабз (маҳаллӣ ва дар CI)
```

## 7. Камбудии охирин ва ислоҳи он

Job-и `frontend-e2e` дар CI бо 12 нокомии «element(s) not found» меафтод, дар
ҳоле ки ҳамон suite маҳаллӣ 14/14 мегузашт. Танҳо ду тести анонимӣ
мегузаштанд — аломати он ки худи воридшавӣ кор намекунад, на саҳифаҳо.

Сабаби решагӣ дар танзими job буд: `E2E_BASE_URL` ба `http://127.0.0.1:8081`
ишора мекард, вале frontend ҳангоми build қимати
`NEXT_PUBLIC_API_BASE_URL=http://localhost:8081/api/v1`-ро дар худ мегирад.
Барои браузер `127.0.0.1` ва `localhost` origin-ҳои **ҷудогона**анд, бинобар ин:

- дархости login cross-origin мешуд ва ба `CORS_ALLOWED_ORIGINS` намеафтод;
- cookie-и `bh_refresh` (`SameSite=Lax`) ба хости бегона гузошта шуда, бозпас
  фиристода намешуд.

Ислоҳ: job акнун `http://localhost:8081`-ро истифода мебарад.

**Муҳофиз аз регрессия:** `playwright.config.ts` origin-и `E2E_BASE_URL`-ро бо
origin-и `NEXT_PUBLIC_API_BASE_URL`-и `.env` муқоиса мекунад ва ҳангоми
номувофиқатӣ suite-ро фавран бо сабаби возеҳ меафтонад — на бо даҳҳо нокомии
норавшан. Санҷида шуд: бо `127.0.0.1` хатои возеҳ медиҳад, бо `localhost` ҳамаи
тестҳо мегузаранд.

Натиҷа: run `30156746777` — **6/6 job сабз**.

## 8. Пайвасти пурраи майдонҳои Unit

Типҳо, API client ва UI бо ҳамаи майдонҳои домении `Unit` пайваст шуданд —
тафсилот дар `PHASE_1_2_UNIT_API_COMPLETION_TJ.md`. Мухтасар: форма ба 7 бахши
i18n тақсим шуд, филтрҳои рӯйхат ба server кӯчиданд, detail бахши
дастрасӣ/бронь гирифт ва саҳифаи pricing нархи ниҳоиро аз ҷавоби server
мегирад, на аз ҳисоби маҳаллӣ.
