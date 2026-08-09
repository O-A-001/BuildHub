// §29 — timeline: лентаи рӯйдодҳои ТАМОМИ домен.
//
// Ҳар гузариши ҳолат сатри `ConstructionStatusHistory` месозад. Баъди сохтан ва
// пешбурди як нуқс лента бояд ҳадди ақал як рӯйдод дошта бошад.

import { expect, test } from "../../support/construction";

test.describe("construction timeline", () => {
  test("records domain events into the paginated timeline", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const location = await constructionApi.createLocation(projectId);
    const userId = await constructionApi.firstMemberUserId();

    // Як нуқс месозем ва пеш мебарем — ин рӯйдодҳои таърих месозад.
    const defect = await constructionApi.createDefect(projectId, location.id);
    await constructionApi.assignDefect(defect, userId);

    const timeline = await constructionApi.timeline(projectId);
    expect(timeline.count).toBeGreaterThan(0);
    expect(Array.isArray(timeline.results)).toBe(true);
  });
});
