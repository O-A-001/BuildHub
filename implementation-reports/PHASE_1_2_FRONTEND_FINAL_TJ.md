# Phase 1 + 2 — Ҳисоботи ниҳоии Frontend

## Хулоса

| Соҳа | Ҳолат |
|------|-------|
| Типҳо ва api-client | **PASS** |
| i18n се забон (tg/ru/en) | **PASS** |
| Auth бе localStorage | **PASS** |
| Route-ҳои Phase 2 | **PASS** — аз 10 то 34 саҳифа |
| Саҳифабандӣ | **PASS** — компоненти умумӣ + ҳолат дар URL |
| Тестҳои component (RTL) | **PARTIAL** — harness кор мекунад, 37/38 сабз |
| E2E (Playwright) | **PARTIAL** — config ва spec-ҳо сохта шуданд, натиҷа ҳанӯз тасдиқ нашудааст |

## 1. Типҳо ва API-client

`@buildhub/types` (1000+ сатр) ҳамаи моделҳои Phase 2-ро тавсиф мекунад:
Project, Building, Block, Entrance, Floor, UnitType, Unit (бо ҳамаи ~30
майдони нав), таърихи ҳолат ва нарх (бо `source`, `metadata`,
`version_before/after`), UnitFeatureDefinition/Value, медиа ва ҳуҷҷатҳои ҳар
се сатҳ, ImportJob, Chessboard, InventoryStats ва **AllowedActions**.

Нуктаи муҳими дурустӣ: майдонҳое, ки backend ҳанӯз дар `UnitSerializer`
намебарорад, ҳамчун **ихтиёрӣ (`?`)** тавсиф шудаанд — ин имрӯз рост аст ва
баъди васеъ кардани serializer низ кор мекунад.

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
npm run test        -> 47 сабз (api-client 21, i18n 26)
npm run test:components --workspace=@buildhub/dashboard -> 37/38 сабз
```

## 7. Он чи ҳанӯз анҷом наёфтааст

| Банд | Ҳолат | Тафсил |
|------|-------|--------|
| Тести component | **PARTIAL** | Harness кор мекунад (jsdom + RTL); 37 аз 38 тест сабз; як тест дар `projects/page.test.tsx` ҳанӯз меафтад |
| Playwright E2E | **PARTIAL** | `playwright.config.ts` ва папкаи `e2e/` сохта шуданд; иҷрои воқеӣ ҳанӯз тасдиқ нашудааст |
| Job-и `frontend-e2e` дар CI | **PARTIAL** | Job сохта шуд; агар suite набошад, огоҳии возеҳ медиҳад |

Ин бандҳо дар матритсаи ниҳоӣ низ ҳамчун PARTIAL сабт шудаанд — онҳоро
PASS эълон кардан дуруст намебуд.
