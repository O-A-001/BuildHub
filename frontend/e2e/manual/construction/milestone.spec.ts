// §29 — marra: сохтани marra ва расидан ба он (ивази ҳолат).
//
// Ҳолати marra ТАНҲО тавассути `change-status/` иваз мешавад ва матритсаи
// гузариш аз service меояд (`allowed_transitions`) — UI ҳеҷ гоҳ онро ҳисоб
// намекунад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction milestones", () => {
  test("creates a critical milestone and reaches it", async ({ constructionApi, authedPage }) => {
    const projectId = await constructionApi.projectId();
    await constructionApi.ensureSchedule(projectId);

    const milestone = await constructionApi.createMilestone(projectId);
    expect(milestone.is_critical).toBe(true);
    expect(milestone.allowed_transitions.length).toBeGreaterThan(0);

    // Ҳадафи гузариш аз ХУДИ рӯйхати иҷозатдодашуда гирифта мешавад.
    const target = milestone.allowed_transitions[0];
    expect(target).toBeTruthy();
    if (target === undefined) return;
    const moved = await constructionApi.changeMilestoneStatus(projectId, milestone, target);
    expect(moved.status).toBe(target);
    expect(moved.row_version).toBeGreaterThan(milestone.row_version);

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.milestones(projectId));
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(authedPage.getByText(milestone.code, { exact: false }).first()).toBeVisible();
  });
});
