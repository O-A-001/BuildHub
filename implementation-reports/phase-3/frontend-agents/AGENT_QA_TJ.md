# Agent 8 — QA: Playwright ва smoke (Phase 3, Sales CRM)

**Ҳолат:** маҷмӯа НАВИШТА шуд ва компилятсия мешавад; иҷрои воқеӣ пас аз
муттаҳидсозии саҳифаҳои домен аз ҷониби Orchestrator.

| Ченак | Қимат |
|---|---|
| Файлҳои нави spec | 15 (`frontend/e2e/crm/**`) |
| Тестҳои нави E2E | **58** |
| Файли ёридиҳанда | `frontend/e2e/support/crm.ts` (нав) |
| Скрипти smoke | `infrastructure/scripts/phase3-smoke.ps1` (нав, UTF-8 BOM, parse OK) |
| Typecheck | `npx tsc --noEmit -p e2e/tsconfig.json` — **0 хато дар файлҳои ман** |
| Collection | `npx playwright test --list` — **86 тест дар 27 файл**, ҳама бор мешаванд |
| Файлҳои бегона | ҲЕҶ ЯКЕ тағйир дода нашуд |

---

## 1. Чаро локаторҳо ба матни домен такя намекунанд

Дар лаҳзаи навиштани ин маҷмӯа namespace-ҳои i18n-и **домен** ҳанӯз ХОЛӢ буданд:

```
packages/i18n/src/crm/contacts.ts      -> { tg: {}, ru: {}, en: {} }
packages/i18n/src/crm/leads.ts         -> { tg: {}, ru: {}, en: {} }
packages/i18n/src/crm/opportunities.ts -> { tg: {}, ru: {}, en: {} }
... (pipeline, matching, activities, showings, reservations,
     analytics, imports, settings, dashboard — ҳамааш холӣ)
```

Пур будаанд танҳо: `common`, `navigation`, `errors`, `validation`,
`permissions`, `timeline`, `files`, `dictionaries`.

Аз ин рӯ ҳар локатор ба яке аз **се сарчашмаи устувор** баста аст:

1. **РОҲ** — аз реестри `apps/dashboard/app/features/crm/navigation.ts`;
2. **МАТНИ УМУМӢ** — `crm.common.*`, `crm.navigation.*`, `crm.errors.*`,
   `crm.permissions.*`, `crm.files.*`, `crm.timeline.*` (нусхаи дақиқи онҳо дар
   `TG_CRM`/`RU_CRM`-и `e2e/support/crm.ts`);
3. **МАЪЛУМОТИ ВОҚЕӢ**, ки худи тест аз API гирифт (номи контакт, сарлавҳаи
   lead, рақами объект, `RES-DEMO-001`, номи марҳила аз луғат).

Он ҷое ки ин се роҳ кор намекунад (майдони форма, тугмаи амали домен),
қарордоди `data-testid` истифода мешавад — рӯйхати ПУРРАИ он дар бахши 4.

---

## 2. Сохтори маҷмӯа

| Файл | Сенарияҳои ҳатмӣ | Тестҳо |
|---|---|---|
| `e2e/crm/navigation.spec.ts` | **1** (login + навигатсия), **22** (забон) + a11y-и клавиатура | 6 |
| `e2e/crm/dashboard.spec.ts` | **2** (боркунии dashboard) + WebSocket | 4 |
| `e2e/crm/contacts.spec.ts` | **3**, **4**, **5** | 5 |
| `e2e/crm/leads.spec.ts` | **6**, **7**, **8**, **9** | 6 |
| `e2e/crm/matching.spec.ts` | **10**, **11**, **12** | 4 |
| `e2e/crm/pipeline.spec.ts` | **13**, **14** | 4 |
| `e2e/crm/activities.spec.ts` | **15** | 3 |
| `e2e/crm/showings.spec.ts` | **16** | 3 |
| `e2e/crm/reservations.spec.ts` | **17**, **18**, **19** | 4 |
| `e2e/crm/analytics.spec.ts` | **20** | 3 |
| `e2e/crm/import-export.spec.ts` | **21** + содирот | 5 |
| `e2e/crm/permissions.spec.ts` | **22** (нақши маҳдуд) + иҷозати settings | 4 |
| `e2e/crm/stale-version.spec.ts` | 409 `stale_version` | 2 |
| `e2e/crm/attachments.spec.ts` | боркунӣ/боргирии замима | 2 |
| `e2e/crm/timeline.spec.ts` | лентаи рӯйдодҳо | 3 |

Ҳамаи 22 сенарияи ҳатмӣ + ҳамаи 5 иловагӣ фаро гирифта шудаанд.

---

## 3. `e2e/support/crm.ts` — чӣ дорад

**Файлҳои мавҷуда даст нахӯрдаанд.** `test` тавассути `base.extend` аз
`fixtures.ts` ТАМДИД мешавад, на иваз:

```ts
export const test = base.extend<Record<never, never>, CrmWorkerFixtures>({
  crmApi: [ /* worker-scoped */ ],
});
```

Спекҳо `import { test, expect } from "../support/crm"` мекунанд ва ҳамзамон
`authedPage`, `session`, `backend` ва `crmApi`-ро мегиранд.

### Ёридиҳандаҳои интизорӣ (ҳимоя аз race)

| Функсия | Ба ЧӢ интизор мешавад |
|---|---|
| `crmShellReady` | `.crm-shell[data-hydrated="true"]` (қабати `(protected)/crm/layout.tsx`) |
| `gotoCrm` | қабат + `[data-hydrated]`-и саҳифаи домен |
| `crmFiltersReady` | `details[data-hydrated="true"]` (`CrmFilters`) |
| `crmFormReady` | `form[data-hydrated="true"]` |
| `crmApplyFilter` | ҶАВОБИ ВОҚЕИИ `GET` бо ҳамон параметри query |
| `crmMutation` / `crmMutationOk` | ҶАВОБИ ВОҚЕИИ mutation (status + body) |
| `crmSaveAndOpen` | ҷавоб → сипас `waitForURL` → ID-и объекти нав |
| `crmExpectLiveData` | ҳадди аққал як `GET`-и муваффақ ба бахши API |

**ҲЕҶ `waitForTimeout`-и тахминӣ вуҷуд надорад.** Ҳар интизорӣ ё ба шабака, ё
ба `data-hydrated` баста аст, бинобар ин маҷмӯа бо `E2E_CPU_THROTTLE=20` низ
бояд гузарад.

### Клиенти `CrmApi`

Сессияи ҶУДОГОНА (`Authorization: Bearer` + `X-Company-ID`), то сессияи
браузер даст нахӯрад (токени `refresh` ГАРДИШ мекунад). Дорад: `raw()` — ки
ҲЕҶ ГОҲ намепарад (барои санҷиши 409/403), луғатҳо, контакт, lead, deal,
таваҷҷуҳ, намоиш, фаъолият, банд, timeline, analytics, import/export бо poll,
ва `cleanup()`-и бо тартиби дуруст (аввал озод кардани банд, то объект ба бозор
баргардад).

---

## 4. `data-testid`-и ЛОЗИМӢ (рӯйхати дақиқ)

> Ҳеҷ яке аз инҳо аз ҷониби ман ба файли agent-и дигар илова НАШУД.

### 4.1 Ду тағйири БУНЁДӢ (файлҳои foundation) — аввалиндараҷа

| # | Файл | Тағйир | Чаро |
|---|---|---|---|
| **N1** | `app/features/crm/shared/stateful/CrmAllowedActions.tsx` | ба `<button>` илова кардани `data-testid={`crm-action-${item.action}`}` | Матни тугма параметри ДОМЕН аст (`item.label`) ва аз namespace-и холӣ меояд. Коди амал (`convert`, `assign`, `make-primary`) аз backend меояд ва ҲЕҶ ГОҲ тағйир намеёбад. **Ин як сатр тамоми 20+ тугмаи амали ҳамаи доменҳоро локатсияшаванда мекунад.** |
| **N2** | ҳар `<form>`-и CRM | `data-hydrated="true"` баъди hydration (ҳамон қарордоди Phase 2) | Бе он `click` ба тугмаи ҳанӯз бе handler меафтад ва дар runner-и суст хомӯшона гум мешавад. |

### 4.2 Тугмаҳои амал — `crm-action-<коди backend>`

`crm-action-assign`, `crm-action-change-status`, `crm-action-convert`,
`crm-action-update`, `crm-action-match-units`, `crm-action-merge`,
`crm-action-create-interest`, `crm-action-make-primary`,
`crm-action-change-stage`, `crm-action-complete`, `crm-action-confirm`,
`crm-action-confirm-import`, `crm-action-create-export`,
`crm-action-download-export`.

* `assign`, `convert`, `update`, `complete`, `confirm`, `make-primary`,
  `merge` — маҳз ҳамон кодҳое, ки `allowed-actions` бармегардонад → бо **N1**
  худ ба худ ҳал мешаванд.
* `change-status` (lead), `change-stage` (deal), `match-units`,
  `create-interest`, `confirm-import`, `create-export`, `download-export` —
  дар `actions[]` НЕСТАНД (онҳо аз `allowed_status_transitions` ё амали
  мустақиланд), бинобар ин testid-и онҳо бояд **дастӣ** гузошта шавад.

### 4.3 Майдонҳои форма ва диалог — `crm-<entity>-<номи майдони API>`

| Саҳифа/диалог | `data-testid` |
|---|---|
| `/crm/contacts/new` | `crm-contact-first_name`, `crm-contact-last_name`, `crm-contact-primary_phone`, `crm-contact-email`, `crm-contact-personal_data_consent`, `crm-contact-force` |
| диалоги merge (тафсилоти тамос) | `crm-merge-source_id`, `crm-merge-reason` |
| `/crm/leads/new`, `/crm/leads/<id>/edit` | `crm-lead-contact`, `crm-lead-title`, `crm-lead-source`, `crm-lead-priority`, `crm-lead-temperature`, `crm-lead-estimated_budget_min`, `crm-lead-estimated_budget_max` |
| диалоги assign (lead) | `crm-lead-assigned_to`, `crm-lead-reason` |
| диалоги change-status (lead) | `crm-lead-to_status` (+ `crm-lead-reason`) |
| диалоги convert (lead) | `crm-convert-title`, `crm-convert-estimated_value`, `crm-convert-probability_percent` |
| диалоги change-stage (deal) | `crm-opportunity-to_stage`, `crm-opportunity-reason` |
| диалоги create-interest (deal) | `crm-interest-unit` |
| `/crm/activities/new` | `crm-activity-activity_type`, `crm-activity-contact`, `crm-activity-subject`, `crm-activity-scheduled_start`, `crm-activity-scheduled_end` |
| диалоги complete (activity) | `crm-activity-outcome` |
| `/crm/showings/new` | `crm-showing-contact`, `crm-showing-unit`, `crm-showing-assigned_agent`, `crm-showing-scheduled_start`, `crm-showing-scheduled_end`, `crm-showing-meeting_location` |
| диалоги complete (showing) | `crm-showing-outcome` |
| `/crm/reservations/new` | `crm-hold-unit`, `crm-hold-contact`, `crm-hold-duration_hours`, `crm-hold-comment` |
| `/crm/import` | `crm-import-target` |
| диалоги содирот | `crm-export-target`, `crm-export-format` |

### 4.4 Идоракунандаҳои филтр — `crm-<entity>-filter-<параметри query>`

`crm-lead-filter-status`, `crm-analytics-filter-date_from`,
`crm-analytics-filter-sales_team`, `crm-timeline-filter-event_type`.

Ном ба **параметри query** баста аст, на ба майдони бадан: маҳз ҳамон калид дар
URL пайдо мешавад ва тест онро месанҷад.

---

## 5. Фарзияҳои ЛОКАТОР ва МАРШРУТ (ҳар кадом бо роҳи алтернативӣ)

| # | Фарзия | Асос | Агар дигар бошад |
|---|---|---|---|
| A1 | Маршрути сохтан = `<бахш>/new` (`/crm/contacts/new`, `/crm/leads/new`, `/crm/activities/new`, `/crm/showings/new`, `/crm/reservations/new`) | Қарордоди мавҷудаи Phase 2 (`/units/new`) | Роҳи ҳақиқиро гӯед — тағйир як сатр дар ҳар spec |
| A2 | Маршрути таҳрир = `/crm/leads/<id>/edit` | ҳамон қарордоди Phase 2 | ҳамон |
| A3 | Маршрути тафсилот = `/crm/<бахш>/<uuid>` | `findCrmNavItem` ошкоро `/crm/leads/<uuid>`-ро дастгирӣ мекунад | — |
| A4 | Интихоби контакт/объект/корбар — `<select>` бо `value = UUID` | `selectOption` талаб мекунад | Агар combobox-и ҷустуҷӯӣ бошад, `crmField(...).selectOption(id)`-ро ба `fill(name)+Enter` иваз кардан лозим — гӯед |
| A5 | Интихоби объект дар lead **зерпанели** саҳифаи lead аст, на маршрути `/crm/matching` | `navigation.ts` ошкоро мегӯяд, ки `/crm/matching` маршрут НЕСТ | — |
| A6 | Тугмаи ТАСДИҚи диалог = ОХИРИН тугмаи `<dialog>` | `CrmConfirmDialog` сохти собит дорад: `children` ҳамеша ПЕШ аз сатри тугмаҳо | Агар домен дар `children` тугма гузорад, `crm-dialog-confirm` лозим мешавад |
| A7 | Панели файлҳо дар тафсилоти тамос бо `CrmFileUploader` аст (label `crm.files.chooseFile`) | компоненти муштарак аллакай `<label htmlFor>` дорад | — |
| A8 | Саҳифаи `/crm/import` `<input type="file">`-и оддӣ дорад (multipart, на presigned) | `POST /crm/imports/` `FileField` мегирад | — |
| A9 | Deal-и нав ҳамеша дар марҳилаи `new` аст | `resolve_initial_stage` | — |

---

## 6. Маълумоти тестӣ — детерминистӣ

Маркерҳои устувор аз `backend/apps/crm/management/commands/seed_sales_crm.py`
**тасдиқ шудаанд** ва дар `DEMO`-и `support/crm.ts` сабтанд. Муҳимтарин чизе,
ки аз sid фаҳмида шуд ва ба тестҳо таъсир кард:

`LEAD_STATUS_PLAN` маънои маъноии индексро муайян мекунад:

| Маркер | Ҳолат | Истифода дар тест |
|---|---|---|
| `DEMO-LEAD-001` … `-035` | `converted` | «табдили такрорӣ рад мешавад» |
| `DEMO-LEAD-036` … `-040` | `qualified` (036, 037 «гарм») | филтри рӯйхат |
| `DEMO-LEAD-041` … `-046` | `contacted` | — |
| `DEMO-LEAD-047` … `-051` | `assigned` | — |
| `DEMO-LEAD-052` … `-055` | `new` (052 гарм ва бе масъул) | — |
| `DEMO-DEAL-001` | марҳилаи `reservation` | қубур |
| `RES-DEMO-001` | банди фаъол | рӯйхати бандҳо |

**ҚАРОРИ МУҲАНДИСӢ.** Сенарияҳои **НАВИШТ** маълумоти demo-ро тағйир НАМЕДИҲАНД
— ҳар яке объекти ХУДРО месозад (`createContact`, `createLead`,
`createQualifiedLead`) ва дар охири worker онро тоза мекунад. Вагарна такрори
дуюми маҷмӯа ҳолати дигарро медид ва `--reset-demo` ҳатмӣ мешуд. Маълумоти
demo танҳо барои сенарияҳои **ХОНИШ** (рӯйхат, филтр, қубур, таҳлил) истифода
мешавад.

Инчунин: ҳар тести банд объекти ҶУДОГОНА мегирад (`availableUnit(0..7)`) —
инварианти `uq_reservation_active_unit` («як объект — як банди фаъол») вагарна
тестҳоро ба ҳам мезад.

---

## 7. `page.route` дар куҷо ва ЧАРО

Танҳо дар сарҳади ШАБАКА, ҳеҷ гоҳ mock-и компонент:

| Ҷой | Чӣ иваз мешавад | Чаро дигар роҳ нест |
|---|---|---|
| `dashboard.spec.ts` | ҷавоби аввалини `/api/v1/crm/**` нигоҳ дошта мешавад | Ҳолати «боркунӣ» дар стеки солим худ аз худ дида намешавад, вале маҳз он бештар мешиканад |
| `dashboard.spec.ts` | 500-и якдафъаина | Ҳолати «хато + такрор» бояд санҷида шавад |
| `permissions.spec.ts` | `/auth/me/` бо рӯйхати иҷозатҳои КАМШУДА | Ширкати demo танҳо ЯК корбар дорад (`seed_foundation`), сохтани корбари дуюм бо нақш маҷмӯаро ба идоракунии корбарон табдил медод |
| `permissions.spec.ts` | `.../allowed-actions/` бо `actions: ["view"]` | Тугмаҳои амал аз `/auth/me/` НАМЕОЯНД — онҳо аз `allowed-actions` меоянд (қарордоди меъморӣ) |

Дар ҳамаи ин ҳолатҳо `useAuth`, реестри навигатсия, `CrmPermissionGuard`,
`CrmAllowedActions` ва render-и ВОҚЕӢ кор мекунанд.

---

## 8. `infrastructure/scripts/phase3-smoke.ps1`

34 қадам бар зидди stack-и ЗИНДА, ҳар кадом бо PASS/FAIL-и равшан:

health → login → **изолятсияи tenant** (токени беҳудуд рад мешавад) →
select-company → 401 бе токен → сарлавҳаи `X-Company-ID`-и бегона ширкатро иваз
намекунад → мета ва луғатҳо → маркерҳои demo → инвентар → аъзо → тамос →
**дубликат (409)** → lead → таъин → contacted → qualified → `allowed-actions`
`convert`-ро мекушояд → match-units → табдил → таваҷҷуҳ ×2 → **таваҷҷуҳи
такрорӣ (409)** → объекти асосӣ + санҷиши инварианти «як deal — як асосӣ» →
марҳилаи дуруст → **марҳилаи хотимавӣ (409)** → намоиш (таъин/тасдиқ/анҷом) →
hold → **банди дуюм (409)** → тасдиқи банд → **тасдиқи такрорӣ (409)** →
**`stale_version` (409) + санҷиши он, ки ҳеҷ чиз нанавишт** → timeline
(`lead.converted`) → analytics (summary, funnel, филтри давра) → замима
(request-upload → PUT ба анбор → complete → download-url → санҷиши мазмун) →
воридот (боркунӣ → «то тасдиқ ҳеҷ сатр нест» → confirm → poll → сохта шуд) →
содирот (job → poll → download-url → боргирӣ) → **WebSocket
`connection.ready`** → тозакунӣ.

**Талаботҳои иҷрошуда**

* `$ErrorActionPreference = "Stop"` — ҳар хатои ғайричашмдошт фавран боло
  мебарояд; ҳолатҳои ИНТИЗОРШАВАНДАИ хато аз `Invoke-Api` мегузаранд, ки ҲЕҶ
  ГОҲ намепарад.
* Ҳар қадам `PASS`/`FAIL`-и ранга; қадами ҳатмии нашуда `Abort` мекунад.
* Коди баромад: `exit 1` ҳангоми ҳар нокомӣ, `exit 0` ҳангоми пурра сабз.
* **Махфият:** токен ҲЕҶ ГОҲ чоп намешавад; ҳар URL-и берунӣ аз `Hide-Query`
  мегузарад (query — маҳз ҷои имзои presigned ва токени WebSocket — бурида
  мешавад); почта дар `@example.test`, телефон дар `+9929…`; ҳеҷ PII.
* Файл бо **UTF-8 BOM** (тасдиқ: `EF BB BF`) — PS 5.1 бе он матни тоҷикиро
  вайрон мехонад.
* Матни бадани JSON ошкоро ба UTF-8 табдил мешавад
  (`[Text.Encoding]::UTF8.GetBytes`), вагарна PS 5.1 сатри тоҷикиро вайрон
  мефиристад.
* Санҷиши синтаксис: `[Parser]::ParseFile(...)` → **PARSE OK**.

**Огоҳии муҳити иҷро.** Қадами замима `PUT`-и бевосита ба анбор мекунад. Агар
`MINIO_PUBLIC_ENDPOINT` ба host-и ДАРУНИИ docker (`minio:9000`) ишора кунад,
дархост аз мошини host ҳал намешавад. Скрипт инро ҳамчун FAIL-и ошкоро бо номи
host гузориш медиҳад (query ҳанӯз пинҳон) — то сабаб фавран маълум бошад. Ҳамон
маҳдудият ба тести `e2e/crm/attachments.spec.ts` низ дахл дорад, вале он аз
БРАУЗЕР кор мекунад ва браузер ҳамон роҳи корбарро мегузарад.

**Маҳдудияти ошкоро.** «Маҳдудияти permission»-и ПУРРА (корбари дуюм бо нақши
маҳдуд) дар smoke НЕСТ: ширкати demo танҳо як корбар дорад. Ба ҷои он ду чизи
ВОҚЕАН санҷидашаванда санҷида мешавад — рад шудани токени беҳудуд ва
беэътибории сарлавҳаи `X-Company-ID`. Ҳимояи нақшҳо дар маҷмӯаи backend
(1695 тест) фаро гирифта шудааст.

---

## 9. Тарзи иҷро

```powershell
# 1. Стек ва маълумот
docker compose up -d
docker compose exec backend python manage.py seed_foundation --demo
docker compose exec backend python manage.py seed_property_inventory --demo
docker compose exec backend python manage.py seed_sales_crm --demo

# 2. Smoke-и API
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase3-smoke.ps1

# 3. E2E-и браузерӣ
cd frontend
npx playwright test e2e/crm
# санҷиши race дар runner-и суст:
$env:E2E_CPU_THROTTLE = "20"; npx playwright test e2e/crm
```

---

## 10. Камбудиҳои ЁФТАШУДА берун аз ҳудуди ман

Ҳамаашон **пеш аз** кори ман вуҷуд доштанд ва дар файлҳои ман нестанд.
`npx tsc --noEmit -p e2e/tsconfig.json` ҳоло се хато медиҳад:

1. `e2e/support/helpers.ts` — `saveAndOpen(..., targetUrl: string)` навъи хеле
   танг дорад: `page.waitForURL` `string | RegExp | function` қабул мекунад ва
   `unit-create.spec.ts:80` `RegExp` мефиристад → `TS2345`. Дар runtime кор
   мекунад, вале typecheck сурх аст. Ислоҳ: `targetUrl: string | RegExp`.
2. `e2e/support/helpers.ts` — `applyFilter(action: () => Promise<void>)`:
   `units-filters.spec.ts` (сатрҳои 99, 108, 115) callback-и
   `Promise<string[]>` мефиристад → се `TS2322`. Ислоҳ: `Promise<unknown>`.
3. `frontend/playwright.config.ts:43` — `match[1].trim()` бо
   `noUncheckedIndexedAccess` → `TS2532`.

Ман онҳоро ислоҳ НАКАРДАМ: файлҳои ман нестанд.
