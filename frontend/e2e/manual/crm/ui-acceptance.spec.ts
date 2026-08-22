// Қабули ниҳоии UI (§9): viewport, забон, нақш ва клавиатура.
//
// Ин spec ҳеҷ сенарияи доменро такрор намекунад — он ҚАБАТИ НАМОИШРО месанҷад:
//   * ҳар саҳифаи калидӣ дар се андозаи экран бе шикасти уфуқӣ ва бе хатои
//     console мекушояд ва унсури асосии худро нишон медиҳад;
//   * ҳар се забон (tg — пешфарз, ru, en) сарлавҳаи саҳифаро воқеан иваз
//     мекунанд ва ҳеҷ калиди хоми i18n ба матни намоён намерасад;
//   * нақши маҳдуд танҳо бахшҳои иҷозатдодаро мебинад ва deep-link ба бахши
//     мамнӯъ ҳолати возеҳи «дастрасӣ нест» медиҳад, на саҳифаи шикаста;
//   * идоракунӣ бо клавиатура: Tab фокуси намоён медиҳад, Esc диалоги тасдиқро
//     мебандад.
//
// *** ЧАРО НАҚШИ МАҲДУД ДАР САРҲАДИ ШАБАКА СОХТА МЕШАВАД ***
// Seed танҳо ЯК корбар месозад (`seed_foundation --demo` -> owner), ва API-и
// даъват (`POST /invitations/`) токени қабулро БАРНАМЕГАРДОНАД (ниг.
// `apps/memberships/views.py`: `invitation, _token = ...`), яъне корбари дуюмро
// аз тест сохтан номумкин аст. Барои ҳамин ҳамон қарордоди аллакай
// қабулшудаи `permissions.spec.ts` истифода мешавад: ҷавоби `GET /auth/me/`
// дар сарҳади шабака кам карда мешавад — `useAuth().hasPermission`, реестри
// навигатсия ва `CrmPermissionGuard`-и ВОҚЕӢ кор мекунанд. Ин санҷиши амният
// нест (ҳимоя дар сервер аст) — ин санҷиши он аст, ки корбари маҳдуд ЧӢ мебинад.

import type { Page } from "@playwright/test";
import { hasTranslation, translate, type Locale } from "@buildhub/i18n";
import {
  CRM_ROUTES,
  TG_CRM,
  crmSections,
  crmShellReady,
  expect,
  gotoCrm,
  test,
  tg,
} from "../../support/crm";

// --- матн аз рӯи калид барои ҲАР забон (ниг. `message()`-и support/crm.ts) ----

/** Матни намоён аз рӯи калиди i18n — бо хатои баланд ҳангоми калиди номаълум. */
function msg(locale: Locale, key: string): string {
  if (!hasTranslation(locale, key)) {
    throw new Error(
      `Калиди i18n «${key}» дар забони "${locale}" вуҷуд надорад. ` +
        `Калидро дар packages/i18n/src тафтиш кунед.`
    );
  }
  return translate(locale, key);
}

// --- саҳифаҳои калидӣ ва андозаҳои экран --------------------------------------

/**
 * Ҳар саҳифа бо КАЛИДи сарлавҳаи худ, на бо матн: калидҳо аз худи саҳифаҳо
 * тасдиқ шудаанд (`CrmPageHeader title={t("...")}` дар `app/(protected)/crm`
 * ва `features/crm`). `<h1>`-и ягонаи саҳифа маҳз дар `CrmPageHeader` аст.
 */
const PAGES = [
  { path: CRM_ROUTES.dashboard, titleKey: "crm.dashboard.title" },
  { path: CRM_ROUTES.contacts, titleKey: "crm.contacts.title" },
  { path: CRM_ROUTES.leads, titleKey: "crm.leads.title" },
  { path: CRM_ROUTES.pipeline, titleKey: "crm.pipeline.title" },
  { path: CRM_ROUTES.calendar, titleKey: "crm.activities.calendar.title" },
  { path: CRM_ROUTES.reservations, titleKey: "crm.reservations.title" },
  { path: CRM_ROUTES.analytics, titleKey: "crm.analytics.title" },
  { path: CRM_ROUTES.import, titleKey: "crm.imports.title" },
  { path: CRM_ROUTES.settingsSources, titleKey: "crm.settings.sources.title" },
] as const;

/** 1440×900 — desktop; 1024×768 — қабати гузариш; 390×844 — телефон (iPhone 12/13/14). */
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
] as const;

/** Калиди хоми i18n дар матни намоён — аломати тарҷумаи фаромӯшшуда. */
const RAW_I18N_KEY = /crm\.[a-z]+\./;

// --- ёридиҳандаҳо -------------------------------------------------------------

/**
 * Хатоҳои console ва саҳифаро ҷамъ мекунад.
 *
 * 4xx-и API чашмдошт аст (масалан 401-и як бор пеш аз навсозии токен ё 404-и
 * сабти набуда) — Chromium онҳоро ҳамчун «Failed to load resource: the server
 * responded with a status of 4xx» ба console меорад ва онҳо хатои UI нестанд.
 * Ҳар чизи дигар (TypeError, хатои render, 5xx) бояд тестро афтонад.
 */
function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/the server responded with a status of 4\d\d/.test(text)) return;
    errors.push(text);
  });
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${String(error)}`);
  });
  return errors;
}

/**
 * Дарозии уфуқии ИЗОФАи ҳуҷҷат нисбат ба тиреза.
 *
 * `scrollWidth <= innerWidth + 1` — ҳамон меъёри қабул; +1 барои фарқи
 * яклухткунии субпиксел дар Chromium.
 */
function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/**
 * Ҷавоби `/auth/me/`-ро бо рӯйхати иҷозатҳои КАМШУДА иваз мекунад.
 *
 * Рӯйхати аслӣ аз сервер гирифта мешавад ва аз он танҳо кодҳои додашуда
 * бароварда мешаванд — ҳамаи иҷозатҳои дигар ВОҚЕӢ мемонанд (айнан ҳамон
 * ёридиҳандаи `permissions.spec.ts`; нусха, зеро ҳар spec соҳиби файли худ аст).
 */
async function withoutPermissions(page: Page, removed: readonly string[]): Promise<void> {
  await page.route("**/api/v1/auth/me/", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { permissions: string[]; [key: string]: unknown };
    const filtered = body.permissions.filter((code) => !removed.includes(code));
    await route.fulfill({
      response,
      contentType: "application/json",
      body: JSON.stringify({ ...body, permissions: filtered }),
    });
  });
}

/** `<h1>`-и ягонаи саҳифа бо сарлавҳаи чашмдошт. */
function pageHeading(page: Page, title: string) {
  return page.getByRole("heading", { level: 1, name: title, exact: true });
}

// --- 1. Viewport-ҳо -----------------------------------------------------------

test.describe("crm ui acceptance: viewports", () => {
  for (const viewport of VIEWPORTS) {
    test(`renders every key page cleanly at ${viewport.width}x${viewport.height}`, async ({
      authedPage,
    }) => {
      // 9 саҳифа × 1 навигатсия — ҳадди як тести муқаррарӣ намерасад.
      test.setTimeout(300_000);
      await authedPage.setViewportSize({ width: viewport.width, height: viewport.height });
      const errors = collectPageErrors(authedPage);

      for (const pageDef of PAGES) {
        await gotoCrm(authedPage, pageDef.path);

        // (в) унсури асосӣ — сарлавҳаи ягонаи саҳифа намоён аст.
        await expect(
          pageHeading(authedPage, tg(pageDef.titleKey)),
          `${pageDef.path} @${viewport.width}: сарлавҳа бояд намоён бошад`
        ).toBeVisible();

        // (а) бе overflow-и уфуқии саҳифа.
        expect(
          await horizontalOverflow(authedPage),
          `${pageDef.path} @${viewport.width}: саҳифа набояд ба паҳлу дарозтар аз тиреза бошад`
        ).toBeLessThanOrEqual(1);

        // (б) бе хатои console (4xx-и чашмдошти API аллакай филтр шудааст).
        expect(
          errors,
          `${pageDef.path} @${viewport.width}: console бояд бе хато бошад`
        ).toEqual([]);
        errors.length = 0;
      }
    });
  }
});

// --- 2. Забонҳо ---------------------------------------------------------------

test.describe("crm ui acceptance: locales", () => {
  /*
    *** ЧАРО ИН БОЗГАРДОНӢ ҲАТМӢ АСТ ***

    Интихоби забон на танҳо дар `localStorage` мемонад: `LocaleProfileSync`
    онро ба ПРОФИЛИ корбар менависад. Ин рафтори дурусти маҳсул аст, вале
    ҳамаи спекҳо ЯК ҳисоби demo-ро мубодила мекунанд — пас ин блок ҳолати
    СЕРВЕРиро тағйир медиҳад ва он ба ҳар спеки минбаъда мегузарад.

    Дар иҷрои пурраи маҷмӯа (339 тест) ин чунин ба назар мерасид: то ин ҷо
    ҳама сабз, пас аз ин ҷо 44 нокомӣ дар 20 файл — «element(s) not found»,
    `Received string: "Procurement"` — яъне ҳар selector-и матни тоҷикӣ.
    Ҳар кадоми он спекҳо ТАНҲО иҷро шуда сабз мешавад, бинобар ин сабаб
    ҳеҷ гоҳ ба худи спеки афтода нишон намедод.

    `afterEach`, на `afterAll`: тести «иваз аз UI»-и ҳамин блок бо сарлавҳаи
    ТОҶИКӢ оғоз мешавад, пас он аз тести «en»-и пеш аз худ низ бояд ҳимоя
    шавад — на танҳо спекҳои файлҳои дигар.
  */
  test.afterEach(async ({ backend }) => {
    await backend.restoreLocale();
  });

  /*
    *** ЧАРО ЗАБОН АЗ ПРОФИЛ ГУЗОШТА МЕШАВАД, НА АЗ `localStorage` ***

    Ин ҷо `addInitScript` буд, ки `localStorage["bh.locale"]`-ро пеш аз
    боркунӣ мегузошт, ва эзоҳ мегуфт «механизми воқеӣ ҳамин аст». Он ҳақиқат
    буд — то commit-и `577e89d feat(auth): let a user change their own
    language`. Аз он ҷо `LocaleProfileSync.applyFromProfile` дар аввалин
    боркунии ҳар корбар забони ПРОФИЛРО татбиқ мекунад ва ҳар чизи дар
    `localStorage` бударо мепӯшонад — интихоб бояд корбарро байни дастгоҳҳо
    таъқиб кунад.

    Яъне ин ду тест аз ҳамон рӯз ҳолати ҒАЙРИИМКОНРО месанҷиданд: саҳифа
    ҳамеша ба тоҷикӣ меомад ва assertion-и «Рабочий стол» ҳеҷ гоҳ иҷро шуда
    наметавонист. Далели ин дар худи снапшоти нокомӣ буд — навигация пурра
    тоҷикӣ.

    Ҳоло профил гузошта мешавад: маҳз ҳамон роҳе, ки корбари русзабон бо он
    меояд. `tg` бошад ҳеҷ тағйир намехоҳад — он пешфарзи ҳисоби demo аст ва
    ҳамин тавр роҳи пешфарз низ санҷида мешавад.
  */
  for (const locale of ["tg", "ru", "en"] as const) {
    test(`renders the pages in "${locale}" without raw i18n keys`, async ({
      authedPage,
      backend,
    }) => {
      test.setTimeout(180_000);
      if (locale !== "tg") {
        await backend.patch("/auth/me/preferences/", { preferred_language: locale });
      }

      for (const pageDef of [PAGES[0], PAGES[1], PAGES[5]]) {
        await gotoCrm(authedPage, pageDef.path);

        // Сарлавҳа маҳз ба забони интихобшуда.
        await expect(
          pageHeading(authedPage, msg(locale, pageDef.titleKey)),
          `${pageDef.path}: сарлавҳа бояд ба «${locale}» бошад`
        ).toBeVisible();

        // Тугмаи забони ҷорӣ ҳамчун фаъол эълон мешавад (`aria-pressed`).
        await expect(
          authedPage.getByRole("button", { name: msg(locale, `locale.${locale}`), exact: true })
        ).toHaveAttribute("aria-pressed", "true");

        // Ҳеҷ калиди хоми i18n дар матни намоён нест.
        const visibleText = await authedPage.evaluate(() => document.body.innerText);
        expect(
          RAW_I18N_KEY.test(visibleText),
          `${pageDef.path} («${locale}»): матни намоён калиди хоми i18n дорад`
        ).toBe(false);
      }
    });
  }

  test("switches the language from the UI and keeps the choice across a reload", async ({
    authedPage,
  }) => {
    await gotoCrm(authedPage, CRM_ROUTES.contacts);
    await expect(pageHeading(authedPage, tg("crm.contacts.title"))).toBeVisible();

    // Иваз тавассути UI — ҳамон тугмае, ки корбар пахш мекунад.
    await authedPage.getByRole("button", { name: "EN", exact: true }).click();
    await expect(pageHeading(authedPage, msg("en", "crm.contacts.title"))).toBeVisible();

    // Интихоб дар localStorage мемонад (механизми `app/locale.tsx`).
    await expect
      .poll(() => authedPage.evaluate(() => window.localStorage.getItem("bh.locale")))
      .toBe("en");

    // Ва навсозиро паси сар мекунад.
    await authedPage.reload();
    await crmShellReady(authedPage);
    await expect(pageHeading(authedPage, msg("en", "crm.contacts.title"))).toBeVisible();

    // Бозгашт ба тоҷикӣ — саҳифа набояд дар омехтаи забонҳо монад.
    await authedPage.getByRole("button", { name: "TJ", exact: true }).click();
    await expect(pageHeading(authedPage, tg("crm.contacts.title"))).toBeVisible();
  });
});

// --- 3. Нақшҳо ----------------------------------------------------------------

test.describe("crm ui acceptance: roles", () => {
  test("shows the owner every section of the menu", async ({ authedPage }) => {
    await gotoCrm(authedPage, CRM_ROUTES.dashboard);
    const sections = crmSections(authedPage);

    // Owner-и demo ҳамаи бахшҳоро мебинад — аз ҷумла танзимот ва бандҳо.
    for (const label of [
      TG_CRM.navDashboard,
      TG_CRM.navContacts,
      TG_CRM.navLeads,
      TG_CRM.navPipeline,
      TG_CRM.navReservations,
      TG_CRM.navAnalytics,
      TG_CRM.navSettingsSources,
    ]) {
      await expect(
        sections.getByRole("link", { name: label, exact: true }),
        `owner бояд банди «${label}»-ро бинад`
      ).toBeVisible();
    }
  });

  test("shows a restricted user only the sections the role allows", async ({ authedPage }) => {
    await withoutPermissions(authedPage, [
      "crm_lead.view",
      "crm_opportunity.view",
      "reservation.view",
      "crm_settings.view",
    ]);

    await gotoCrm(authedPage, CRM_ROUTES.dashboard);
    const sections = crmSections(authedPage);

    // Бахшҳои иҷозатдода мемонанд...
    await expect(sections.getByRole("link", { name: TG_CRM.navDashboard })).toBeVisible();
    await expect(sections.getByRole("link", { name: TG_CRM.navContacts })).toBeVisible();

    // ...ва бахшҳои мамнӯъ УМУМАН нестанд.
    for (const hidden of [
      TG_CRM.navLeads,
      TG_CRM.navOpportunities,
      TG_CRM.navPipeline,
      TG_CRM.navReservations,
      TG_CRM.navSettingsSources,
    ]) {
      await expect(
        sections.getByRole("link", { name: hidden, exact: true }),
        `банди «${hidden}» барои нақши маҳдуд набояд намоён бошад`
      ).toHaveCount(0);
    }
  });

  test("turns a deep link into an access-denied state, not a broken page", async ({
    authedPage,
  }) => {
    await withoutPermissions(authedPage, ["reservation.view", "crm_settings.view"]);
    const errors = collectPageErrors(authedPage);

    for (const forbidden of [CRM_ROUTES.reservations, CRM_ROUTES.settingsSources]) {
      await authedPage.goto(forbidden);
      await crmShellReady(authedPage);

      // Ҳолати возеҳи «дастрасӣ нест» бо роҳи ҳал...
      const denied = authedPage
        .getByRole("alert")
        .filter({ hasText: TG_CRM.deniedTitle })
        .first();
      await expect(denied, `${forbidden}: бояд ҳолати «дастрасӣ нест» бошад`).toBeVisible();
      await expect(denied).toContainText(TG_CRM.deniedHint);

      // ...на саҳифаи шикаста: қабат зинда аст ва ҳеҷ хатои иҷро нест.
      expect(errors, `${forbidden}: саҳифа набояд бо хато шиканад`).toEqual([]);
      errors.length = 0;
    }
  });
});

// --- 4. Клавиатура ------------------------------------------------------------

test.describe("crm ui acceptance: keyboard", () => {
  test("moves a visible focus through the contacts page with Tab", async ({ authedPage }) => {
    await gotoCrm(authedPage, CRM_ROUTES.contacts);

    // Ҳар пахши Tab бояд фокусро ба унсури ВОҚЕИИ намоён барад.
    const visited: string[] = [];
    for (let step = 0; step < 8; step += 1) {
      await authedPage.keyboard.press("Tab");
      const active = await authedPage.evaluate(() => {
        const element = document.activeElement;
        if (element === null || element === document.body) return null;
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          id: `${element.tagName}#${element.id}|${element.textContent?.slice(0, 40) ?? ""}`,
          visible: rect.width > 0 && rect.height > 0,
        };
      });
      if (active === null) continue;
      expect(active.visible, `фокус дар қадами ${step + 1} бояд ба унсури намоён бошад`).toBe(
        true
      );
      visited.push(active.id);
    }

    // Фокус берун аз `body` аст ва воқеан ҲАРАКАТ мекунад.
    expect(visited.length, "фокус бояд аз body берун барояд").toBeGreaterThan(0);
    expect(new Set(visited).size, "фокус бояд байни унсурҳо ҳаракат кунад").toBeGreaterThan(1);
  });

  test("closes the confirmation dialog with Escape", async ({ authedPage, crmApi }) => {
    // Диалоги воқеии тасдиқ: бойгонии контакти навсохта (CrmConfirmDialog).
    const contact = await crmApi.createContact();
    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${contact.id}`);

    await authedPage.getByTestId("crm-action-archive").click();
    const dialog = authedPage.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await authedPage.keyboard.press("Escape");
    await expect(dialog, "Esc бояд диалоги тасдиқро бандад").toHaveCount(0);
  });
});
