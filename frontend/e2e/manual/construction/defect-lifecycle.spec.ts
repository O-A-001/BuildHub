// §29 — нуқс: сохтан -> таъин -> ҳал -> қабул (verify).
//
// `assign`/`resolve`/`verify` ҳар кадом ғайр аз ҳолат чизи дигар низ менависанд
// (масъул, санади қабул), бинобар ин роҳи алоҳида доранд. Рамзи `short_code`-ро
// сервер месозад ва он дар саҳифаи тафсилот намоён мешавад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction defect lifecycle", () => {
  test("creates, assigns, resolves and verifies a defect", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    const location = await constructionApi.createLocation(projectId);
    const userId = await constructionApi.firstMemberUserId();

    const defect = await constructionApi.createDefect(projectId, location.id);
    expect(defect.status).toBe("open");
    expect(defect.short_code).toBeTruthy();

    const assigned = await constructionApi.assignDefect(defect, userId);
    expect(assigned.status).toBe("assigned");

    // `resolve` танҳо аз `in_progress`/`ready_for_review` иҷозат дода мешавад,
    // бинобар ин нуқс аввал ба кор гирифта мешавад (`assigned -> in_progress`).
    const inProgress = await constructionApi.startDefect(assigned);
    expect(inProgress.status).toBe("in_progress");

    const resolved = await constructionApi.resolveDefect(inProgress);
    expect(resolved.status).toBe("resolved");

    // Қабулро шахси ДИГАР мегузаронад: ҳалкунанда нуқсро худаш тасдиқ карда
    // наметавонад (ҷудоии вазифа дар `services_defect.verify_defect`).
    const verified = await constructionApi.verifyDefectAsApprover(resolved, true);
    expect(verified.status).toBe("verified");

    // Саҳифаи тафсилоти нуқс рамзи ВОҚЕИИ чопшавандаро нишон медиҳад.
    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.defect(defect.id));
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(authedPage.getByText(defect.short_code, { exact: false }).first()).toBeVisible();
  });
});
