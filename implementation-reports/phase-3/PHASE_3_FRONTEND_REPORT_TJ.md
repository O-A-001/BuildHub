# Phase 3 — Ҳисоботи frontend (Sales CRM)

**Сана:** 2026-07-29 (нав шуда дар acceptance-и ниҳоӣ)
**Шоха:** `fix/phase-3-final-acceptance` (таърихи пешина: `feat/phase-3-sales-crm` → `feat/phase-3-frontend-integration`)
**Commit-ҳо:** `d9cf3ba` (foundation) → `c4e6500` (realtime) → `48fe8a3` (display names дар API) → `148f03c` (OpenAPI 0) → `7cfe73d` (frontend-и пурраи CRM) → `0cf891b` (E2E) → `9f128f3` (ислоҳи CI) → `a33cd10` (merge).

Ҳамаи рақамҳои ин ҳисобот ё аз гейтҳои воқеан давондашуда, ё бевосита аз
шумориши repo гирифта шудаанд.

---

## 1. Хулосаи иҷроӣ

| Ченак | Қимат | Далел |
|---|---|---|
| Route-ҳои CRM | **36** (`page.tsx` дар `apps/dashboard/app/(protected)/crm/**`) | шумориши repo |
| Build-и умумии dashboard | **71 route** — 42 static, 29 динамикӣ | `npm run build` |
| Typecheck | **0 хато** (ҳар 4 app) | `npm run typecheck` |
| Lint | **0 warning / 0 error** | `npm run lint` |
| i18n | **2030 калиди `crm.*` × tg/ru/en** (ҷамъ 2441 дар як забон), parity мустақилона тасдиқшуда | `packages/i18n/src/crm/__tests__/parity.test.ts` |
| Тестҳои component | **1153** (68 файл) | `npm run test:components` |
| Тестҳои пакет | **95** (api-client 49 + i18n 46) | `npm run test` |
| E2E | **75/75** тести CRM (17 файл) бар зидди stack-и зинда; бо CPU 20× — 0 flaky; Playwright пурра 103/103 | `npx playwright test e2e/crm` |

Дар кодбазаи CRM: ҳеҷ mock-и компонент, ҳеҷ `fetch`-и мустақим (танҳо
`@buildhub/api-client`), ҳеҷ enum-и хом дар UI, ҳеҷ матни сахткодшуда.

---

## 2. Дарзҳои модулӣ (меъморӣ)

Се қабати ҷудогона, ҳар кадом бо сарҳади равшан:

```
packages/types            типҳои муштарак (TimelineSubject ва ғ.)
packages/api-client/src/crm   ЯГОНА роҳи гуфтугӯ бо API
packages/i18n/src/crm         ЯГОНА сарчашмаи матн (tg/ru/en)
apps/dashboard/app/features/crm   мантиқи домен + компонентҳо
apps/dashboard/app/(protected)/crm    танҳо васлкунии route ба feature
```

### 2.1 `packages/api-client/src/crm` — 14 модули домен

`activities`, `analytics`, `attachments`, `contacts`, `dictionaries`,
`exports`, `http`, `imports`, `leads`, `matching`, `opportunities`,
`reservations`, `showings`, `unit-interests`.

Ҳеҷ саҳифа ва ҳеҷ hook `fetch`-и мустақим намекунад — конверти хато, refresh-и
токен ва сарлавҳаи `X-Company-ID` дар як ҷо (`http.ts`) ҳал шудаанд.

### 2.2 `features/crm` — тақсимот аз рӯи домен

Ҳар домен (contacts, leads, opportunities, pipeline, matching,
unit-interests, activities, showings, reservations, analytics, attachments,
imports, exports, calendar, dashboard, settings) папкаи худро дорад;
`shared/` танҳо чизеро дорад, ки ВОҚЕАН дар ду ва зиёда домен истифода
мешавад. Route-ҳои `(protected)/crm/**` тунуканд: маълумот ва мантиқ дар
feature аст, на дар `page.tsx`.

### 2.3 Реестри навигатсия — `features/crm/navigation.ts`

Як сарчашма ба чор савол ҷавоб медиҳад: бандҳои меню, дастрасии умумӣ ба CRM,
сарлавҳаи саҳифа, breadcrumb. Дар реестр:

* ЯГОН матн нест — танҳо `labelKey` аз `crm.navigation.*`;
* ЯГОН иҷозат ихтироъ нашудааст — ҳар код аз backend гирифта шудааст
  (`apps/permissions/constants.py` + `required_permissions`-и view-и дахлдор),
  масалан луғатҳо → `crm_settings.view`, бандҳо → `reservation.view`;
* `/crm/matching` ҚАСДАН route нест: дар backend интихоби объект зерамали
  lead аст (`/api/v1/crm/leads/{id}/match-units/`), бинобар ин дар UI низ
  зерпанели саҳифаи lead аст, на саҳифаи мустақил.

---

## 3. 36 route-и CRM (рӯйхати пурра)

### Кор (гурӯҳи «work»)

| Route | Таъинот |
|---|---|
| `/crm` | саҳифаи ҷамъбастии CRM |
| `/crm/dashboard` | dashboard бо рӯйдодҳои зинда |
| `/crm/contacts` | рӯйхати тамосҳо |
| `/crm/contacts/new` | сохтани тамос |
| `/crm/contacts/[contactId]` | тафсилот (бо merge ва ниқоби маълумоти ҳассос) |
| `/crm/contacts/[contactId]/edit` | таҳрир |
| `/crm/contacts/[contactId]/files` | замимаҳо (MinIO presigned) |
| `/crm/contacts/[contactId]/timeline` | хронология |
| `/crm/leads` | рӯйхати lead-ҳо |
| `/crm/leads/new` | сохтани lead |
| `/crm/leads/[leadId]` | тафсилот + амалҳо аз `allowed-actions` |
| `/crm/leads/[leadId]/edit` | таҳрир |
| `/crm/leads/[leadId]/matching` | интихоби объект (match-units) |
| `/crm/leads/[leadId]/timeline` | хронология |
| `/crm/opportunities` | рӯйхати deal-ҳо |
| `/crm/opportunities/new` | сохтани deal |
| `/crm/opportunities/[opportunityId]` | тафсилот (гузариши марҳила бо ҳадафи қулфшуда) |
| `/crm/opportunities/[opportunityId]/edit` | таҳрир |
| `/crm/opportunities/[opportunityId]/timeline` | хронология |
| `/crm/pipeline` | тахтаи қубур аз рӯи марҳилаҳо |
| `/crm/activities` | рӯйхати фаъолиятҳо |
| `/crm/activities/[activityId]` | тафсилоти фаъолият |
| `/crm/calendar` | тақвими фаъолият ва намоишҳо |
| `/crm/showings` | рӯйхати намоишҳо |
| `/crm/showings/[showingId]` | тафсилоти намоиш |
| `/crm/reservations` | рӯйхати бандҳо |
| `/crm/reservations/new` | hold-и нав |
| `/crm/reservations/[reservationId]` | тафсилоти банд (confirm/release) |

### Таҳлил ва мубодила (гурӯҳи «insights»)

| Route | Таъинот |
|---|---|
| `/crm/analytics` | 8 панели analytics (summary, funnel, pipeline, sources, agents, activities, showings, reservations) |
| `/crm/import` | воридоти CSV/XLSX бо тасдиқ |
| `/crm/exports` | ҷадвали job-ҳои содирот (6 навъ) |

### Танзимот (гурӯҳи «setup»)

| Route | Таъинот |
|---|---|
| `/crm/settings/sources` | луғати `LeadSource` |
| `/crm/settings/lost-reasons` | луғати `LostReason` |
| `/crm/settings/activity-types` | луғати `ActivityType` |
| `/crm/settings/stages` | луғати `DealStage` |
| `/crm/settings/teams` | `SalesTeam` |

---

## 4. Hook-ҳои муштарак (`features/crm/shared/hooks`)

| Hook | Таъинот |
|---|---|
| `useCrmQuery` | хониши ягона: ҳолати loading/error/data бо конверти стандартии хато |
| `useCrmList` | рӯйхат + саҳифабандӣ + филтр дар URL (query-параметрҳо сарчашмаи ҳолатанд) |
| `useCrmMutation` | mutation бо `expected_version`, map-и 409 `stale_version` ба диалог |
| `useCrmDictionaries` | луғатҳо бо кэш — enum-и хом ҳеҷ гоҳ ба UI намерасад |
| `useAllowedActions` | тугмаҳои амал МАҲЗ аз `allowed-actions`-и backend, на аз рӯйхати hardcode |
| `useCompanyUserName` | номи намоишии корбар (пас аз `48fe8a3` аз худи API меояд) |
| `useCrmRealtime` | obuna ба рӯйдодҳои WebSocket (бахши 7) |

Ҳар hook тести худро дар `shared/__tests__` дорад.

---

## 5. Компонентҳои муштарак

**Бе ҳолат** (`shared/components`, 18 компонент): `CrmDataTable`,
`CrmFilters`, `CrmPagination`, `CrmSearchInput`, `CrmPageHeader`,
`CrmBreadcrumbs`, `CrmTimeline`, `CrmTimelineFilters`, `CrmActivityFeed`,
`CrmActionMenu`, `CrmConfirmDialog`, `CrmStatusBadge`, `CrmPriorityBadge`,
`CrmCurrency`, `CrmDateTime`, `CrmEmptyState`, `CrmErrorState`,
`CrmLoadingState` + `form-fields.tsx`.

**Бо ҳолат** (`shared/stateful`): `CrmAllowedActions` (тугмаҳо аз ҷавоби
backend), `CrmPermissionGuard` (пинҳонкунӣ аз рӯи иҷозат),
`CrmFileUploader` (presigned upload), `CrmVersionConflictDialog`
(409 `stale_version`), `reference-picker` (интихоби тамос/объект/корбар).

Ҳар рӯйхат се ҳолати ҳатмӣ дорад — loading / error / empty — ва ҳар сеяш дар
тестҳои component санҷида мешавад.

---

## 6. Қарордоди локатор — `data-testid` / `data-hydrated`

Қарордод дар 10 файли `.tsx` ва тамоми маҷмӯаи E2E риоя мешавад:

| Унсур | Қолаб | Мисол |
|---|---|---|
| Тугмаи амал | `crm-action-<коди backend>` | `crm-action-convert`, `crm-action-merge`, `crm-action-confirm` |
| Майдони форма/диалог | `crm-<entity>-<номи майдони API>` | `crm-lead-title`, `crm-hold-duration_hours` |
| Идоракунандаи филтр | `crm-<entity>-filter-<параметри query>` | `crm-lead-filter-status` |
| Омодагии қабат | `.crm-shell[data-hydrated="true"]` | `(protected)/crm/layout.tsx` |
| Омодагии форма/филтр | `form[data-hydrated="true"]`, `details[data-hydrated="true"]` | ҳамон қарордоди Phase 2 |

Ду принсип:

1. **Коди амал аз backend меояд ва ҳеҷ гоҳ тағйир намеёбад** — бинобар ин як
   сатр дар `CrmAllowedActions` тамоми тугмаҳои амали ҳамаи доменҳоро
   локатсияшаванда кард; тестҳо ба матни тарҷумашаванда такя намекунанд.
2. **`data-hydrated` ҳатмист**: бе он `click` ба тугмаи ҳанӯз бе handler
   меафтод ва дар runner-и суст хомӯшона гум мешуд. Ҳар интизории E2E ё ба
   шабака, ё ба `data-hydrated` баста аст — ҲЕҶ `waitForTimeout`-и тахминӣ.

---

## 7. i18n

* **2030 калиди `crm.*` × се забон (tg/ru/en)** (ҷамъ бо мероси Phase 1–2 —
  2441 калид дар як забон) дар 20 namespace-и
  `packages/i18n/src/crm` (`common`, `navigation`, `errors`, `validation`,
  `permissions`, `contacts`, `leads`, `opportunities`, `pipeline`,
  `matching`, `activities`, `showings`, `reservations`, `analytics`,
  `imports`, `settings`, `dashboard`, `dictionaries`, `files`, `timeline`).
* Parity-и се забон бо тести ҷудогона (`parity.test.ts`) мустаҳкам аст:
  калиди дар як забон фаромӯшшуда suite-ро сурх мекунад.
* Матни сахткодшуда дар компонентҳо МАМНӮЪ ва воқеан нест; ҳатто реестри
  навигатсия танҳо `labelKey` дорад.
* Enum-и хоми backend ҳеҷ гоҳ намоиш дода намешавад — ҳолату марҳилаҳо аз
  луғатҳо (`useCrmDictionaries`) ва калидҳои i18n мегузаранд.

---

## 8. Realtime (`useCrmRealtime`, commit `c4e6500`)

Принсипи асосӣ, ки дар худи файл сабт аст: **барнома бе WebSocket бояд ПУРРА
кор кунад** — realtime танҳо best-effort-и болои polling/invalidation аст,
на роҳи ягонаи навсозӣ.

* Суроғаи WebSocket аз суроғаи API ҳисоб карда мешавад;
* аутентификатсия бо назардошти он, ки браузер ҳангоми handshake сарлавҳа
  фиристода наметавонад — акнун бо **ws-ticket-и якдафъаина**
  (`POST /api/v1/notifications/ws-ticket/`, `?ticket=` дар handshake), на бо
  токени access дар query; тафсилот дар `PHASE_3_SECURITY_REPORT_TJ.md` §2а;
* қатъи пайваст UI-ро намешиканад — маълумот аз хониши оддӣ меояд;
* рафтор бо тести component (`DashboardEvents.realtime.test.tsx`) ва
  сенарияи E2E-и dashboard санҷида шудааст.

---

## 9. Дастрасӣ (accessibility)

Ду камбудии воқеӣ ёфта ва баста шуд (рақами 8 дар феҳристи камбудиҳои
ҳисоботи тестҳо):

1. `aria-selected` дар унсури `role=button` истода буд — screen reader
   интихобро эълон намекард; ба semантикаи дуруст гузаронда шуд.
2. Нишони «ҳатмӣ» дохили `label` буд — screen reader «Ном *Ҳатмист» мехонд;
   нишон аз матни label ҷудо карда шуд.

Илова бар ин: навигатсияи клавиатура дар `e2e/crm/navigation.spec.ts`
санҷида мешавад; ҳар майдони форма `label`-и воқеӣ дорад (`htmlFor`);
диалогҳо `<dialog>`-и семантикӣ мебошанд.

---

## 10. Ҳолати CI

6 job дар `.github/workflows/ci.yml`: `backend`, `backend-tests-postgres`,
`frontend`, `frontend-e2e`, `production-smoke`, `docker-build`. Ба
`frontend-e2e` қадами `seed_sales_crm --demo` илова шуд — бе он spec-ҳои
CRM (он лаҳза 15 файл) бе маълумот хомӯшона мегузаштанд. Дар мавҷи
acceptance-и ниҳоӣ гейтҳои frontend боз ҳам сахт шуданд (Playwright ҳатмӣ,
verify-required-scripts, check-playwright-results, @slow-ci — тафсилот:
`PHASE_3_CI_REPORT_TJ.md`).

ID-и run-и охирини сабзи CI дар шоха:
30362715176 (sha 9f128f3, 6/6 success).

---

## 11. Ҳукм

Frontend-и Sales CRM аз рӯи меъёрҳои Phase 3 ПУРРА аст: 36 route, се қабати
ҷудо (types / api-client / i18n / features), реестри ягонаи навигатсия бо
иҷозатҳои аз backend гирифташуда, қарордоди устувори локатор, се забон бо
parity-и мустаҳкам, realtime-и best-effort ва гейтҳои сабз
(typecheck 0, lint 0/0, build 71 route). Далели рафтории он — 1153 тести
component ва 75 тести E2E-и CRM бар зидди stack-и зинда — дар
`PHASE_3_TEST_REPORT_TJ.md` оварда шудааст.
