// Тағйири ҳолат аз панели амалҳо.
//
// Мақсади гузариш ҲЕҶ ГОҲ дар тест сахткод намешавад: он аз
// `GET /units/{id}/allowed-actions/` гирифта мешавад — ҳамон манбае, ки UI
// истифода мебарад.

import { test, expect } from "../support/fixtures";
import { TG, TG_UNIT_STATUS } from "../support/text";
import { gotoProtected } from "../support/helpers";

test.describe("unit status", () => {
  test("changes the status through the actions panel", async ({ authedPage, backend }) => {
    const unit = await backend.createUnit();
    const allowed = await backend.allowedActions(unit.id);
    const transition = allowed.allowed_status_transitions[0];
    expect(transition, "unit must expose at least one status transition").toBeTruthy();
    if (!transition) return;

    await gotoProtected(authedPage, `/units/${unit.id}`);
    await expect(authedPage.locator(`.st-${allowed.status}`).first()).toBeVisible();

    await authedPage.getByRole("button", { name: TG.changeStatus, exact: true }).click();

    const dialog = authedPage.getByRole("dialog", { name: TG.changeStatusDialog });
    await expect(dialog).toBeVisible();

    // Ҳамаи вариантҳо бояд айнан аз backend бошанд.
    const options = await dialog.locator("#bh-status-target option").evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLOptionElement).value)
    );
    expect(options).toEqual(allowed.allowed_status_transitions.map((item) => item.to_status));

    await dialog.locator("#bh-status-target").selectOption(transition.to_status);
    await dialog.locator("#bh-status-reason").fill("e2e: status change");
    await dialog.getByRole("button", { name: TG.confirm }).click();

    await expect(dialog).toBeHidden();

    // Панел худро аз нав бор мекунад ва нишони ҳолати нав пайдо мешавад.
    const badge = authedPage.locator(`.st-${transition.to_status}`).first();
    await expect(badge).toBeVisible();
    const label = TG_UNIT_STATUS[transition.to_status];
    if (label) await expect(badge).toHaveText(label);

    const stored = await backend.unit(unit.id);
    expect(stored.status).toBe(transition.to_status);
    expect(stored.row_version).toBeGreaterThan(unit.row_version);
  });
});
