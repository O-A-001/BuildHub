// Сенария 22 (қисми дуюм) — нақши МАҲДУДШУДА.
// Илова — иҷозати бахши танзимот.
//
// *** ЧАРО ИҶОЗАТҲО ДАР САРҲАДИ ШАБАКА КАМ КАРДА МЕШАВАНД ***
// Ширкати demo танҳо ЯК корбар дорад (`seed_foundation --demo` -> owner).
// Сохтани корбари дуюм бо нақши маҳдуд аз дохили тест маънои сохтани даъват,
// корбар, узвият ва нақш мебуд — яъне маҷмӯа ба ҷои санҷиши CRM ба идоракунии
// корбарон табдил меёфт ва ҳар тағйири он қисм ин тестро мешикаст.
//
// Ба ҷои он ҶАВОБИ `GET /auth/me/` дар сарҳади ШАБАКА иваз мешавад — маҳз
// ҳамон ҷое, ки барнома иҷозатҳоро мегирад. Ҳеҷ компонент mock намешавад:
// `useAuth().hasPermission`, реестри навигатсия ва `CrmPermissionGuard`-и
// ВОҚЕӢ кор мекунанд. Ин маҳз ҳамон чизест, ки корбари маҳдуд мебинад.
//
// ИН САНҶИШИ АМНИЯТ НЕСТ. Ҳимояи воқеӣ дар server аст ва он дар маҷмӯаи
// backend (1695 тест) санҷида мешавад. Ин ҷо танҳо интерфейс санҷида мешавад:
// корбар набояд тугмаеро бинад, ки ба ҳар ҳол 403 мегирад.

import type { Page } from "@playwright/test";
import {
  CRM_ROUTES,
  TG_CRM,
  crmShellReady,
  expect,
  gotoCrm,
  test,
} from "../support/crm";

interface MeResponse {
  permissions: string[];
  [key: string]: unknown;
}

/**
 * Ҷавоби `/auth/me/`-ро бо рӯйхати иҷозатҳои КАМШУДА иваз мекунад.
 *
 * Рӯйхати аслӣ аз сервер гирифта мешавад ва аз он танҳо кодҳои додашуда
 * бароварда мешаванд — ҳамин тавр ҳамаи иҷозатҳои дигар ВОҚЕӢ мемонанд ва
 * тест ба рӯйхати сахткодшуда вобаста намешавад.
 */
async function withoutPermissions(page: Page, removed: readonly string[]): Promise<void> {
  await page.route("**/api/v1/auth/me/", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as MeResponse;
    const filtered = body.permissions.filter((code) => !removed.includes(code));
    await route.fulfill({
      response,
      contentType: "application/json",
      body: JSON.stringify({ ...body, permissions: filtered }),
    });
  });
}

test.describe("crm permissions", () => {
  test("hides the sections a restricted role cannot open", async ({ authedPage }) => {
    await withoutPermissions(authedPage, [
      "crm_lead.view",
      "crm_opportunity.view",
      "reservation.view",
      "crm_settings.view",
    ]);

    await gotoCrm(authedPage, CRM_ROUTES.dashboard);
    const sections = authedPage.getByRole("navigation", { name: TG_CRM.sectionLabel });

    // Бахшҳои дастрас мемонанд...
    await expect(sections.getByRole("link", { name: TG_CRM.navContacts })).toBeVisible();
    await expect(sections.getByRole("link", { name: TG_CRM.navDashboard })).toBeVisible();

    // ...ва бахшҳои манъшуда УМУМАН нестанд (на «ғайрифаъол», балки нестанд).
    for (const hidden of [
      TG_CRM.navLeads,
      TG_CRM.navOpportunities,
      TG_CRM.navPipeline,
      TG_CRM.navReservations,
      TG_CRM.navSettingsSources,
      TG_CRM.navSettingsStages,
      TG_CRM.navSettingsTeams,
    ]) {
      await expect(
        sections.getByRole("link", { name: hidden, exact: true }),
        `банди «${hidden}» набояд намоён бошад`
      ).toHaveCount(0);
    }

    // Гурӯҳи «Танзим» бе ягон банд умуман render намешавад.
    await expect(sections.getByText(TG_CRM.groupSetup, { exact: true })).toHaveCount(0);
  });

  test("explains the missing permission instead of showing an empty page", async ({
    authedPage,
  }) => {
    await withoutPermissions(authedPage, ["crm_settings.view"]);

    await authedPage.goto(CRM_ROUTES.settingsSources);
    await crmShellReady(authedPage);

    // Ҳолати ошкоро бо роҳи ҳал, на саҳифаи холӣ.
    const denied = authedPage.getByRole("alert").filter({ hasText: TG_CRM.deniedTitle }).first();
    await expect(denied).toBeVisible();
    await expect(denied).toContainText(TG_CRM.deniedHint);
    // Коди иҷозат номбар мешавад — маҳз он ба маъмури ширкат мегӯяд, ки чиро
    // додан лозим аст.
    await expect(denied).toContainText("crm_settings.view");
  });

  test("blocks the whole CRM shell when no CRM permission is left", async ({ authedPage }) => {
    // Ҳамаи кодҳои реестри навигатсия (`features/crm/navigation.ts`).
    await withoutPermissions(authedPage, [
      "crm_contact.view",
      "crm_lead.view",
      "crm_opportunity.view",
      "crm_activity.view",
      "crm_showing.view",
      "reservation.view",
      "crm_analytics.view",
      "crm_analytics.view_team",
      "crm_analytics.view_company",
      "crm_contact.import",
      "crm_lead.import",
      "crm_lead.export",
      "crm_contact.export",
      "reservation.export",
      "crm_settings.view",
    ]);

    await authedPage.goto(CRM_ROUTES.dashboard);
    await expect(
      authedPage.getByRole("alert").filter({ hasText: TG_CRM.deniedTitle })
    ).toBeVisible();
    // Меню умуман набояд бошад — вагарна корбар ба саҳифаи 403 меафтод.
    await expect(
      authedPage.getByRole("navigation", { name: TG_CRM.sectionLabel })
    ).toHaveCount(0);
  });

  test("renders only the actions the server allows", async ({ authedPage, crmApi }) => {
    const lead = await crmApi.createLead();

    // ЭЗОҲИ МУҲИМ: тугмаҳои амал аз `/auth/me/` НАМЕОЯНД — онҳо аз
    // `GET .../allowed-actions/` меоянд ва маҳз ин қарордоди меъморӣ аст
    // («ҳеҷ гузариш дар frontend ҳисоб намешавад»). Барои ҳамин ин ҷо маҳз
    // ҳамон endpoint дар сарҳади шабака кам карда мешавад.
    const seen: string[][] = [];
    await authedPage.route("**/crm/leads/*/allowed-actions/", async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { actions: string[]; [key: string]: unknown };
      seen.push(body.actions);
      await route.fulfill({
        response,
        contentType: "application/json",
        body: JSON.stringify({ ...body, actions: ["view"], allowed_status_transitions: [] }),
      });
    });

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(lead.title);

    // Сервер воқеан амалҳои навиштро дошт — яъне тест шароити ҳақиқиро тағйир
    // дод, на ҳолати аллакай холиро тасдиқ кард.
    await expect.poll(() => seen.length).toBeGreaterThan(0);
    expect(seen[0]).toContain("assign");

    // Ва саҳифа ҳеҷ тугмаи навиштро НАСОХТ.
    for (const action of ["assign", "change-status", "convert", "update"]) {
      await expect(
        authedPage.getByTestId(`crm-action-${action}`),
        `амали «${action}» набояд render шавад`
      ).toHaveCount(0);
    }
  });
});
