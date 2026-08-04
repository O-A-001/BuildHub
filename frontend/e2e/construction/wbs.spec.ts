// §29 — сохтани WBS -> бастаи корӣ (work package) -> кӯчонидан -> тартиб.
//
// Занҷири воқеӣ аз рӯи `packages/api-client/src/construction/wbs.ts` сохта
// мешавад ва натиҷа ҳам дар backend (сохтор ва версия) ва ҳам дар саҳифаи
// дарахти WBS (`/construction/projects/{id}/wbs`) тасдиқ карда мешавад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../support/construction";

test.describe("construction WBS", () => {
  test("builds a phase then a work package under it", async ({ constructionApi, authedPage }) => {
    const projectId = await constructionApi.projectId();

    const phase = await constructionApi.createWbsRoot(projectId);
    expect(phase.node_type).toBe("phase");
    expect(phase.parent).toBeNull();

    const workPackage = await constructionApi.createWorkPackage(projectId, phase.id);
    expect(workPackage.node_type).toBe("work_package");
    expect(workPackage.parent).toBe(phase.id);

    // Саҳифаи дарахт коди гиреҳҳои ВОҚЕИРО нишон медиҳад.
    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.wbs(projectId));
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(authedPage.getByText(phase.code, { exact: false }).first()).toBeVisible();
    await expect(authedPage.getByText(workPackage.code, { exact: false }).first()).toBeVisible();
  });

  test("moves a node to the project root and reorders siblings", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const first = await constructionApi.createWorkPackage(projectId, phase.id);
    const second = await constructionApi.createWorkPackage(projectId, phase.id);

    // Кӯчонидан ба решаи лоиҳа — `new_parent: null`.
    const moved = await constructionApi.moveWbs(second, null);
    expect(moved.parent).toBeNull();
    expect(moved.row_version).toBeGreaterThan(second.row_version);

    // Тартиби фарзандони боқимонда — ҷавоб рӯйхати НАВи тартибдодашуда.
    const reordered = await constructionApi.reorderWbs(projectId, phase.id, [first.id]);
    expect(reordered.map((node) => node.id)).toContain(first.id);
  });

  test("advances a node status from draft to active", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    expect(phase.status).toBe("draft");

    const active = await constructionApi.changeWbsStatus(phase, "active");
    expect(active.status).toBe("active");
    expect(active.row_version).toBeGreaterThan(phase.row_version);
  });
});
