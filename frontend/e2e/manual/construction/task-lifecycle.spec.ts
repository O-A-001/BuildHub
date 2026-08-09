// §29 — вазифа: сохтан -> таъин -> оғоз -> анҷом -> қабул (verify).
//
// Backend ЯК роҳи `transition/` дорад ва матритса дар service аст; ҳадафи ҳар
// гузариш аз `allowed_transitions` гирифта мешавад — на аз мантиқи frontend.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction task lifecycle", () => {
  test("creates, assigns, starts, completes and verifies a task", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    const userId = await constructionApi.firstMemberUserId();

    const task = await constructionApi.createTask(projectId);
    expect(task.status).toBe("draft");

    // Таъини масъул.
    const assigned = await constructionApi.assignTask(task, userId);
    expect(assigned.row_version).toBeGreaterThan(task.row_version);

    // Оғози кор (то `in_progress`).
    const started = await constructionApi.driveTaskTo(assigned, "in_progress");
    expect(started.status).toBe("in_progress");

    // Анҷом ва қабул.
    const completed = await constructionApi.driveTaskTo(started, "completed");
    expect(completed.status).toBe("completed");
    const verified = await constructionApi.driveTaskTo(completed, "verified");
    expect(verified.status).toBe("verified");

    // Саҳифаи тафсилот номи ВОҚЕИИ вазифаро нишон медиҳад.
    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.task(task.id));
    await expect(constructionHeading(authedPage).first()).toContainText(task.title);
  });

  test("shows the created task on the task list page", async ({ constructionApi, authedPage }) => {
    const projectId = await constructionApi.projectId();
    const task = await constructionApi.createTask(projectId);

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.tasks);
    await expect(authedPage.getByText(task.title, { exact: false }).first()).toBeVisible();
  });
});
