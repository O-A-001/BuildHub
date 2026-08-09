// §29 — вазифа: рӯйхати санҷиш -> анҷом.
//
// Банди ҲАТМИИ рӯйхати санҷиш анҷоми вазифаро манъ мекунад
// (`task_checklist_incomplete`). Баъди пур кардани банд гузариш ба `completed`
// иҷозат дода мешавад.

import { constructionErrorCodeOf, expect, test } from "../../support/construction";

test.describe("construction task checklist gate", () => {
  test("blocks completion until required checklist items are done", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const userId = await constructionApi.firstMemberUserId();

    let task = await constructionApi.createTask(projectId);
    const assigned = await constructionApi.assignTask(task, userId);

    // Банди ҲАТМӢ илова мешавад — версия бумп мешавад.
    const item = await constructionApi.addChecklistItem(assigned, "E2E: санҷиши ҳатмӣ", true);
    expect(item.id).toBeTruthy();

    // Вазифаро то in_progress мебарем.
    task = await constructionApi.task(assigned.id);
    const active = await constructionApi.driveTaskTo(task, "in_progress");

    // Кӯшиши анҷом БЕ пур кардани банд — рад мешавад.
    const blocked = await constructionApi.tryTransitionTask(active, "completed", "e2e");
    expect(blocked.status).toBeGreaterThanOrEqual(400);
    expect(constructionErrorCodeOf(blocked.text), blocked.text).toBe("task_checklist_incomplete");

    // Банд пур мешавад ва акнун анҷом иҷозат дода мешавад.
    const fresh = await constructionApi.task(active.id);
    const checklistItem = fresh.checklist_items[0];
    expect(checklistItem).toBeTruthy();
    if (checklistItem === undefined) return;
    await constructionApi.completeChecklistItem(fresh, checklistItem.id);

    const afterComplete = await constructionApi.task(fresh.id);
    const completed = await constructionApi.driveTaskTo(afterComplete, "completed");
    expect(completed.status).toBe("completed");
  });
});
