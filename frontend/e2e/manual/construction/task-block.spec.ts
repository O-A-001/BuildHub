// §29 — вазифа: block -> unblock.
//
// Аз ҳолати `in_progress` вазифа ба `blocked` мегузарад ва баъд боз ба
// `in_progress` бармегардад. Ҳарду ҳадаф аз `allowed_transitions` тасдиқ
// мешаванд, то тест ба матритсаи сахткодшуда вобаста нашавад.

import { expect, test } from "../../support/construction";

test.describe("construction task block/unblock", () => {
  test("blocks an in-progress task then unblocks it", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const userId = await constructionApi.firstMemberUserId();

    const task = await constructionApi.createTask(projectId);
    const assigned = await constructionApi.assignTask(task, userId);
    const active = await constructionApi.driveTaskTo(assigned, "in_progress");

    // Блок кардан.
    const blockable = active.allowed_transitions.some((t) => t.to_status === "blocked");
    expect(blockable, "гузариш ба blocked бояд иҷозат дода шавад").toBe(true);
    const blocked = await constructionApi.transitionTask(active, "blocked", "e2e: монеа");
    expect(blocked.status).toBe("blocked");

    // Кушодани блок — бозгашт ба in_progress.
    const canUnblock = blocked.allowed_transitions.some((t) => t.to_status === "in_progress");
    expect(canUnblock, "гузариш ба in_progress бояд иҷозат дода шавад").toBe(true);
    const unblocked = await constructionApi.transitionTask(blocked, "in_progress", "e2e: монеа бартараф шуд");
    expect(unblocked.status).toBe("in_progress");
    expect(unblocked.row_version).toBeGreaterThan(blocked.row_version);
  });
});
