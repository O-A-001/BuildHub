// §29 — нақши МАҲДУДШУДА.
//
// *** ЧАРО ИҶОЗАТҲО ДАР САРҲАДИ ШАБАКА КАМ КАРДА МЕШАВАНД ***
// Ширкати demo танҳо ЯК корбар (owner) дорад. Сохтани корбари дуюм бо нақши
// маҳдуд маҷмӯаро ба идоракунии корбарон табдил медод. Ба ҷои он ҷавоби
// `GET /auth/me/` дар сарҳади шабака иваз мешавад — маҳз ҳамон ҷое, ки барнома
// иҷозатҳоро мегирад. Ҳеҷ компонент mock намешавад: `PermissionGate`-и ВОҚЕӢ
// кор мекунад.
//
// ИН САНҶИШИ АМНИЯТ НЕСТ — ҳимояи воқеӣ дар server аст (маҷмӯаи backend). Ин ҷо
// танҳо интерфейс санҷида мешавад: корбари бе иҷозат саҳифаи холӣ намебинад,
// балки ҳолати фаҳмои «дастрасӣ нест»-ро мебинад.

import type { Page } from "@playwright/test";
import {
  CONSTRUCTION_ROUTES,
  TG_C,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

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

const CONSTRUCTION_PERMISSIONS = [
  "construction.view",
  "construction.manage",
  "construction.plan",
  "construction.assign",
  "construction.approve",
  "construction.archive",
  "construction.template_manage",
];

test.describe("construction permissions", () => {
  test("shows a forbidden state when the view permission is missing", async ({ authedPage }) => {
    await withoutPermissions(authedPage, CONSTRUCTION_PERMISSIONS);

    await authedPage.goto(CONSTRUCTION_ROUTES.root);
    const denied = authedPage.getByRole("alert").first();
    await expect(denied).toBeVisible();
    // Коди иҷозат номбар мешавад — маҳз он ба маъмур мегӯяд, ки чиро додан лозим.
    await expect(denied).toContainText("construction.view");
  });

  test("renders the module home with full permissions", async ({ authedPage }) => {
    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.root);
    await expect(constructionHeading(authedPage).first()).toContainText(TG_C.moduleTitle);
    // Бо иҷозати пурра ҳолати «дастрасӣ нест» умуман набояд бошад.
    await expect(
      authedPage.getByRole("alert").filter({ hasText: "construction.view" })
    ).toHaveCount(0);
  });
});
