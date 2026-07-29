# Phase 3 — Қабули ниҳоии UI (§9): viewport, забон, нақш, клавиатура

**Шоха:** `fix/phase-3-final-acceptance` · **Сана:** 2026-07-29
**Spec:** `frontend/e2e/crm/ui-acceptance.spec.ts` (нав, 12 тест)
**Стек:** dev-и зинда `http://localhost:8081` (nginx -> frontend + `/api/v1` -> backend)

## Далели иҷро

Фармони воқеан давондашуда:

```
cd frontend
npx playwright test e2e/crm/ui-acceptance.spec.ts
```

Натиҷа:

```
Running 12 tests using 1 worker
  ok  1 … viewports › renders every key page cleanly at 1440x900 (4.8s)
  ok  2 … viewports › renders every key page cleanly at 1024x768 (2.9s)
  ok  3 … viewports › renders every key page cleanly at 390x844 (3.8s)
  ok  4 … locales › renders the pages in "tg" without raw i18n keys (1.2s)
  ok  5 … locales › renders the pages in "ru" without raw i18n keys (1.6s)
  ok  6 … locales › renders the pages in "en" without raw i18n keys (1.6s)
  ok  7 … locales › switches the language from the UI and keeps the choice across a reload (1.8s)
  ok  8 … roles › shows the owner every section of the menu (712ms)
  ok  9 … roles › shows a restricted user only the sections the role allows (760ms)
  ok 10 … roles › turns a deep link into an access-denied state, not a broken page (925ms)
  ok 11 … keyboard › moves a visible focus through the contacts page with Tab (841ms)
  ok 12 … keyboard › closes the confirmation dialog with Escape (821ms)

  12 passed (23.8s)
```

## Сиёсати браузер: Chromium-only (тасдиқи ошкоро)

`frontend/playwright.config.ts` дар қисмати `projects` ТАНҲО як лоиҳа дорад:

```ts
projects: [
  {
    name: "chromium",
    use: { ...devices["Desktop Chrome"] },
  },
],
```

Ин санҷида шуд ва ҳамчун сиёсати огоҳона ҳуҷҷат мешавад: тамоми маҷмӯаи E2E-и
Phase 2/3 (ҳоло 103 тест, аз ҷумла 75 тести CRM; дар лаҳзаи CI-и охирини 6/6
— 58 сенарияи CRM) маҳз бо Chromium кор мекунад ва ин spec ҳамон қарордодро
мебарад. Санҷиши Firefox/WebKit берун аз доираи қабули §9 аст ва ҳамчун
тавсеаи имконпазири оянда мемонад.

## 1. Матритсаи viewport × саҳифа

Ҳар катак се санҷишро дар бар мегирад:
(а) бе overflow-и уфуқӣ (`document.documentElement.scrollWidth <= window.innerWidth + 1`);
(б) бе хатои console (сатҳи `error`; «Failed to load resource … 4xx»-и чашмдошти
API филтр мешавад, `pageerror` ҳамеша меафтонад);
(в) унсури асосӣ намоён — `<h1>`-и ягонаи саҳифа (`CrmPageHeader`) бо сарлавҳаи
тарҷумашуда аз `@buildhub/i18n`.

| Саҳифа | 1440×900 | 1024×768 | 390×844 |
| --- | --- | --- | --- |
| `/crm/dashboard` | PASS | PASS | PASS |
| `/crm/contacts` | PASS | PASS | PASS |
| `/crm/leads` | PASS | PASS | PASS |
| `/crm/pipeline` | PASS | PASS | PASS |
| `/crm/calendar` | PASS | PASS | PASS |
| `/crm/reservations` | PASS | PASS | PASS |
| `/crm/analytics` | PASS | PASS | PASS |
| `/crm/import` | PASS | PASS | PASS |
| `/crm/settings/sources` | PASS | PASS | PASS |

Ҳар сутун як тести Playwright аст (тестҳои 1–3): нокомии ҲАР КАТАК тамоми
сутунро меафтонд, бинобар ин PASS-и сутун PASS-и ҳамаи 9 саҳифаи он аст.

## 2. Забонҳо (tg / ru / en)

Механизми воқеӣ аз коди барнома хонда шуд: интихоб дар
`localStorage["bh.locale"]` нигоҳ дошта мешавад ва `LocaleProvider`
(`frontend/apps/dashboard/app/locale.tsx`) онро баъди hydration мехонад;
тугмаҳои TJ/RU/EN дар `app/(protected)/layout.tsx` забони ҷориро бо
`aria-pressed="true"` эълон мекунанд.

| Санҷиш | tg (пешфарз) | ru | en |
| --- | --- | --- | --- |
| Сарлавҳаи саҳифа ба забони интихобшуда (dashboard, contacts, reservations) | PASS | PASS | PASS |
| Тугмаи забони ҷорӣ `aria-pressed="true"` | PASS | PASS | PASS |
| Бе калиди хоми i18n дар матни намоён (regex `crm\.[a-z]+\.`) | PASS | PASS | PASS |

Иловагӣ (тести 7): иваз тавассути UI (пахши тугмаи «EN»), нигоҳдорӣ дар
`localStorage["bh.locale"]`, пойдорӣ баъди reload ва бозгашт ба «TJ» — PASS.
Барои tg ҳеҷ калиди пешакӣ гузошта намешавад — худи роҳи пешфарз санҷида шуд.

## 3. Нақшҳо

| Сенария | Натиҷа |
| --- | --- |
| Owner (корбари demo) ҳамаи бахшҳои менюро мебинад (dashboard, contacts, leads, pipeline, reservations, analytics, settings/sources) | PASS |
| Нақши маҳдуд (бе `crm_lead.view`, `crm_opportunity.view`, `reservation.view`, `crm_settings.view`): бахшҳои иҷозатдода мемонанд, бахшҳои мамнӯъ УМУМАН дар меню нестанд | PASS |
| Deep-link ба `/crm/reservations` ва `/crm/settings/sources` барои нақши маҳдуд -> ҳолати возеҳи «дастрасӣ нест» (`role="alert"` бо `crm.permissions.deniedTitle` + deniedHint), қабат зинда, бе ягон хатои console/pageerror | PASS |

**Қарори татбиқ.** Seed танҳо як корбар месозад ва `POST /invitations/` токени
қабулро ба ҷавоб намедиҳад (`apps/memberships/views.py`), яъне корбари дуюми
воқеиро аз тест сохтан имкон надорад. Барои ҳамин ҳамон қарордоди аллакай
қабулшудаи `permissions.spec.ts` истифода шуд: ҷавоби `GET /auth/me/` дар
сарҳади шабака кам карда мешавад (`page.route`) — `useAuth().hasPermission`,
реестри навигатсия ва `CrmPermissionGuard`-и ВОҚЕӢ кор мекунанд. Ин санҷиши
амният нест (ҳимоя дар сервер аст) — санҷиши он аст, ки корбари маҳдуд ЧӢ
мебинад.

## 4. Клавиатура

| Сенария | Натиҷа |
| --- | --- |
| `/crm/contacts`: 8 пахши Tab — фокус ҳар қадам ба унсури намоён меравад (`getBoundingClientRect` > 0), берун аз `body` аст ва воқеан байни унсурҳо ҲАРАКАТ мекунад (>1 унсури гуногун) | PASS |
| Диалоги тасдиқ (`CrmConfirmDialog` — бойгонии контакти навсохта): Esc онро мебандад (`role="dialog"` -> count 0) | PASS |

## Ёфтаҳо ва масъалаҳо

1. **Ҳеҷ нокомии воқеии UI ёфт нашуд** — ҳар 12 тест аз кӯшиши аввал сабз, бе
   retry (12 passed, 23.8s).
2. **(маълум, берун аз ин spec)** Такрори `aria-label="Бахшҳои CRM"` дар се
   landmark (менюи канорӣ + ду breadcrumb) камбудии хурди accessibility-и
   маҳсулот аст; локаторҳои `support/crm.ts` инро аллакай ҳисоб мекунанд ва он
   пештар ҳамчун issue қайд шудааст.
3. **(берун аз файлҳои ман)** `npx tsc -p e2e/tsconfig.json --noEmit` бо 5
   хатои ПЕШАЗМАВҶУДА дар файлҳои Phase 2 меафтад: `e2e/unit-create.spec.ts:80`,
   `e2e/units-filters.spec.ts:99,108,115`, `playwright.config.ts:43`. Дар
   `ui-acceptance.spec.ts` ва дигар файлҳои CRM ҳеҷ хатои навъ нест. Ислоҳ ба
   соҳиби он файлҳо тааллуқ дорад.

## Шарҳи метод

* Ҳамаи локаторҳо қарордодҳои мавҷудаи `e2e/support/crm.ts`-ро мебаранд:
  роҳҳо аз `CRM_ROUTES`, матн ТАНҲО бо калид аз `@buildhub/i18n`
  (`hasTranslation` + `translate` — калиди хато фавран бо номи худ меафтад),
  амалҳо бо `data-testid` (`crm-action-archive`).
* Ҳеҷ `waitForTimeout`: ҳар интизорӣ ба `data-hydrated`, ҷавоби воқеии шабака
  ё ҳолати воқеии унсур баста аст (`gotoCrm`, `crmShellReady`, `expect.poll`).
* Маълумоти тестӣ (контакт барои диалоги Esc) тавассути `crmApi` сохта ва
  худкор тоза мешавад — ҳеҷ таъсир ба маълумоти demo.
