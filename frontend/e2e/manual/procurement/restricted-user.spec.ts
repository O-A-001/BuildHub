// §27.19 — корбари МАҲДУДШУДА: бе `procurement.view` на меню ҳаст, на саҳифа.
//
// Ширкати демо танҳо ду корбари owner дорад; иҷозатҳо дар САРҲАДИ ШАБАКА
// кам карда мешаванд (ҷавоби `GET /auth/me/` иваз мешавад) — маҳз ҳамон ҷое,
// ки барнома иҷозатҳоро мегирад. Ҳеҷ компонент mock намешавад: гейти воқеии
// `ProcurementGuard` ва менюи воқеии layout кор мекунанд (намунаи Phase 5).
// ИН САНҶИШИ АМНИЯТ НЕСТ — ҳимояи воқеӣ дар server аст.

import type { Page } from "@playwright/test";
import {
  PROCUREMENT_ROUTES,
  expect,
  gotoP6,
  p6Heading,
  test,
  tg,
} from "../../support/procurement";

interface MeResponse {
  permissions: string[];
  [key: string]: unknown;
}

/** Ҷавоби `/auth/me/`-ро бо иҷозатҳои КАМШУДА иваз мекунад. */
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

const PROCUREMENT_PERMISSIONS = [
  "procurement.view",
  "procurement.request",
  "procurement.manage",
  "procurement.approve",
  "procurement.cancel",
];

test.describe("procurement restricted user", () => {
  test("hides the menu entry and shows a forbidden state without procurement.view", async ({
    authedPage,
  }) => {
    await withoutPermissions(authedPage, PROCUREMENT_PERMISSIONS);

    // Меню пайванди «Таъминот»-ро намебинад.
    await authedPage.goto("/dashboard");
    const nav = authedPage.getByRole("navigation").first();
    await expect(nav).toBeVisible();
    await expect(
      nav.getByRole("link", { name: tg("procurement.common.moduleTitle") })
    ).toHaveCount(0);

    // Даромадан бо роҳи рост — ҳолати фаҳмои «дастрасӣ нест» бо коди иҷозат.
    await authedPage.goto(PROCUREMENT_ROUTES.home);
    const denied = authedPage.getByRole("alert").first();
    await expect(denied).toBeVisible();
    await expect(denied).toContainText("procurement.view");
  });

  test("renders the module home and menu entry with full permissions", async ({ authedPage }) => {
    await gotoP6(authedPage, PROCUREMENT_ROUTES.home);
    await expect(p6Heading(authedPage).first()).toContainText(
      tg("procurement.common.moduleTitle")
    );
    const nav = authedPage.getByRole("navigation").first();
    await expect(
      nav.getByRole("link", { name: tg("procurement.common.moduleTitle") })
    ).toBeVisible();
    // Бо иҷозати пурра ҳолати «дастрасӣ нест» набояд бошад.
    await expect(
      authedPage.getByRole("alert").filter({ hasText: "procurement.view" })
    ).toHaveCount(0);
  });
});
