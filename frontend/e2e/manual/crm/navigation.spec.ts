// Сенария 1 — воридшавӣ ва навигатсияи CRM.
// Сенария 22 — ивазкунии забон.
//
// Ин ягона ҷои маҷмӯаи CRM аст, ки формаи воридшавӣ ДАСТӢ пур карда мешавад:
// маҳз ҳамин роҳро корбари воқеӣ ҳар субҳ мегузарад ва агар он шиканад, ҳама
// чизи дигар бемаъно мешавад. Тестҳои боқимонда фикстураи `authedPage`-ро
// истифода мебаранд, то ба маҳдудияти суръати `/auth/login/` фишор наоранд.

import { DEMO_USER } from "../../support/backend";
import { TG } from "../../support/text";
import { logoutButton, uiLogin } from "../../support/helpers";
import {
  CRM_ROUTES,
  RU_CRM,
  TG_CRM,
  crmSections,
  crmShellReady,
  crmTrail,
  expect,
  gotoCrm,
  tabUntilFocused,
  test,
  tg,
} from "../../support/crm";

/** Бахшҳое, ки соҳиби ширкат (owner) ҳамеша мебинад. */
const OWNER_SECTIONS: readonly { href: string; label: string }[] = [
  { href: CRM_ROUTES.dashboard, label: TG_CRM.navDashboard },
  { href: CRM_ROUTES.contacts, label: TG_CRM.navContacts },
  { href: CRM_ROUTES.leads, label: TG_CRM.navLeads },
  { href: CRM_ROUTES.opportunities, label: TG_CRM.navOpportunities },
  { href: CRM_ROUTES.pipeline, label: TG_CRM.navPipeline },
  { href: CRM_ROUTES.activities, label: TG_CRM.navActivities },
  { href: CRM_ROUTES.calendar, label: TG_CRM.navCalendar },
  { href: CRM_ROUTES.showings, label: TG_CRM.navShowings },
  { href: CRM_ROUTES.reservations, label: TG_CRM.navReservations },
  { href: CRM_ROUTES.analytics, label: TG_CRM.navAnalytics },
  { href: CRM_ROUTES.import, label: TG_CRM.navImport },
  { href: CRM_ROUTES.exports, label: TG_CRM.navExports },
  { href: CRM_ROUTES.settingsSources, label: TG_CRM.navSettingsSources },
  { href: CRM_ROUTES.settingsStages, label: TG_CRM.navSettingsStages },
  { href: CRM_ROUTES.settingsLostReasons, label: TG_CRM.navSettingsLostReasons },
  { href: CRM_ROUTES.settingsActivityTypes, label: TG_CRM.navSettingsActivityTypes },
  { href: CRM_ROUTES.settingsTeams, label: TG_CRM.navSettingsTeams },
];

test.describe("crm navigation", () => {
  /*
    *** ЧАРО БОЗГАРДОНИИ ОШКОР, ГАРЧАНДЕ ТЕСТ ХУДАШ ба «TJ» БАРМЕГАРДАД ***

    Клики «TJ» интерфейсро фавран иваз мекунад, вале нигоҳдорӣ дар ПРОФИЛ
    ғайрисинхронист (`LocaleProfileSync` -> `PATCH /auth/me/preferences/`).
    Тест ба матни тоҷикӣ мунтазир мешавад ва тамом мешавад — навишт метавонад
    ҳанӯз дар роҳ бошад ё умуман нарасад.

    Ҳамаи спекҳо ЯК ҳисоби demo-ро мубодила мекунанд ва профил дар аввалин
    боркунии ҳар корбар ғолиб меояд, бинобар ин ин пойга ба ҳар спеки минбаъда
    мегузарад. Дар иҷрои пурраи маҷмӯа маҳз ҳамин 16 нокомии CRM-ро дод:
    `permissions`, `pipeline`, `showings`, `timeline` — ҳамааш пас аз ин файл,
    ҳамааш «element(s) not found» дар selector-и матни тоҷикӣ, ва яке бо
    матни РУСӢ дар паёми интизорнашуда.

    `restoreLocale()` ин пойгаро тамоман нест мекунад: он ҳолати серверро
    ошкоро ва ДЕТЕРМИНИСТӢ мегузорад.
  */
  test.afterEach(async ({ backend }) => {
    await backend.restoreLocale();
  });

  // @slow-ci: hydration-и shell дар runner-и суст маҳз ҳамин ҷо мешиканад.
  test("logs in through the UI and reaches the CRM shell with every section link @slow-ci", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: TG.loginTitle })).toBeVisible();

    await uiLogin(page, DEMO_USER);
    await expect(page.getByRole("heading", { name: TG.selectCompany })).toBeVisible();
    await page.getByRole("button", { name: TG.choose }).first().click();
    await page.waitForURL("**/dashboard");
    await expect(logoutButton(page)).toBeVisible();

    // `/crm` саҳифа НЕСТ — он redirect-и воқеии сервер ба саҳифаи асосӣ мекунад.
    await page.goto(CRM_ROUTES.root);
    await page.waitForURL(`**${CRM_ROUTES.dashboard}`);
    await crmShellReady(page);

    // Менюи бахшҳо ҳамчун landmark-и воқеӣ дастрас аст.
    const sections = crmSections(page);
    await expect(sections).toBeVisible();

    // Ҳар се гурӯҳи меню ҳозиранд.
    for (const group of [TG_CRM.groupWork, TG_CRM.groupInsights, TG_CRM.groupSetup]) {
      await expect(sections.getByText(group, { exact: true })).toBeVisible();
    }

    for (const item of OWNER_SECTIONS) {
      const link = sections.getByRole("link", { name: item.label, exact: true });
      await expect(link, `банди меню «${item.label}» бояд намоён бошад`).toBeVisible();
      await expect(link).toHaveAttribute("href", item.href);
    }

    // Банди ҷорӣ маҳз ҳамчун саҳифаи ҷорӣ эълон мешавад (на танҳо ранги дигар).
    await expect(
      sections.getByRole("link", { name: TG_CRM.navDashboard, exact: true })
    ).toHaveAttribute("aria-current", "page");
  });

  test("navigates between CRM sections and keeps the breadcrumb in sync", async ({
    authedPage,
  }) => {
    await gotoCrm(authedPage, CRM_ROUTES.dashboard);
    const sections = crmSections(authedPage);

    for (const item of [
      { href: CRM_ROUTES.contacts, label: TG_CRM.navContacts },
      { href: CRM_ROUTES.leads, label: TG_CRM.navLeads },
      { href: CRM_ROUTES.reservations, label: TG_CRM.navReservations },
    ]) {
      await sections.getByRole("link", { name: item.label, exact: true }).click();
      await authedPage.waitForURL(`**${item.href}`);
      await crmShellReady(authedPage);

      // Роҳи ноншикаста ҳамеша аз «CRM» сар мешавад ва ба бахши ҷорӣ меанҷомад.
      const trail = crmTrail(authedPage);
      await expect(trail.getByRole("link", { name: TG_CRM.crm, exact: true })).toBeVisible();
      await expect(
        sections.getByRole("link", { name: item.label, exact: true })
      ).toHaveAttribute("aria-current", "page");
    }
  });

  test("keeps the CRM navigation reachable with the keyboard alone", async ({ authedPage }) => {
    await gotoCrm(authedPage, CRM_ROUTES.dashboard);
    const link = crmSections(authedPage).getByRole("link", {
      name: TG_CRM.navContacts,
      exact: true,
    });

    // Ҳеҷ «tab trap» ва ҳеҷ банди аз тартиби фокус берунмонда набояд бошад.
    await tabUntilFocused(authedPage, link, 60);
    await expect(link).toBeFocused();

    await authedPage.keyboard.press("Enter");
    await authedPage.waitForURL(`**${CRM_ROUTES.contacts}`);
    await crmShellReady(authedPage);
  });

  test("shows a CRM-scoped not-found state for an unknown record", async ({ authedPage }) => {
    // UUID-и синтаксисан дуруст, вале ҳеҷ гоҳ мавҷуд набуда.
    await authedPage.goto(`${CRM_ROUTES.leads}/00000000-0000-4000-8000-000000000000`);
    await crmShellReady(authedPage);

    // Матни ҳолат аз ДОМЕН меояд, на аз `crm.common.notFoundTitle`: саҳифаи
    // тафсилот 404-и худро мегирад ва маҳз мегӯяд, ки КАДОМ сатр ёфт нашуд
    // (`crm.leads.notFound`), вагарна «Ёфт нашуд»-и умумӣ ба саҳифаи 404-и
    // барнома монанд мешуд ва корбар контекстро гум мекард.
    const notFound = authedPage
      .getByRole("alert")
      .filter({ hasText: tg("crm.leads.notFound") });
    await expect(notFound).toBeVisible();
    // Роҳи бозгашт бояд ДАР ҲАМИН ҳолат бошад, на танҳо ҷое дар саҳифа.
    await expect(
      notFound.getByRole("link", { name: tg("crm.leads.backToList"), exact: true })
    ).toBeVisible();
  });

  test("redirects an anonymous visitor from a CRM route to the login page", async ({ page }) => {
    await page.goto(CRM_ROUTES.contacts);
    await page.waitForURL("**/login");
    await expect(page.getByRole("heading", { name: TG.loginTitle })).toBeVisible();
  });

  test("switches the CRM shell language and keeps the choice across a reload", async ({
    authedPage,
  }) => {
    await gotoCrm(authedPage, CRM_ROUTES.contacts);
    const sectionsTg = crmSections(authedPage);
    await expect(sectionsTg.getByRole("link", { name: TG_CRM.navContacts })).toBeVisible();

    await authedPage.getByRole("button", { name: "RU", exact: true }).click();

    const sectionsRu = crmSections(authedPage, RU_CRM.sectionLabel);
    await expect(sectionsRu).toBeVisible();
    await expect(sectionsRu.getByRole("link", { name: RU_CRM.navContacts })).toBeVisible();
    await expect(sectionsRu.getByRole("link", { name: RU_CRM.navLeads })).toBeVisible();
    await expect(sectionsRu.getByRole("link", { name: RU_CRM.navReservations })).toBeVisible();
    // Матни тоҷикӣ бояд ПУРРА нопадид шавад — вагарна саҳифа ду забонро омехта.
    await expect(
      authedPage.getByRole("link", { name: TG_CRM.navContacts, exact: true })
    ).toHaveCount(0);

    await expect
      .poll(() => authedPage.evaluate(() => window.localStorage.getItem("bh.locale")))
      .toBe("ru");

    await authedPage.reload();
    await crmShellReady(authedPage);
    await expect(
      crmSections(authedPage, RU_CRM.sectionLabel).getByRole("link", { name: RU_CRM.navContacts })
    ).toBeVisible();

    // Ва бозгашт ба тоҷикӣ.
    await authedPage.getByRole("button", { name: "TJ", exact: true }).click();
    await expect(
      crmSections(authedPage).getByRole("link", { name: TG_CRM.navContacts })
    ).toBeVisible();
  });
});
