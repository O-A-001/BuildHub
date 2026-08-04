// §29 — нуқс: қабули НОМУВАФФАҚ нуқсро ба `reopened` бармегардонад.
//
// `verify` бо `passed: false` нуқси ҳалшударо дубора мекушояд ва шумораи
// бозкушоиро зиёд мекунад — маҳз ҳамин рафтори «кор қабул нашуд».

import { expect, test } from "../support/construction";

test.describe("construction defect reopen", () => {
  test("reopens a resolved defect when verification fails", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const location = await constructionApi.createLocation(projectId);
    const userId = await constructionApi.firstMemberUserId();

    const defect = await constructionApi.createDefect(projectId, location.id);
    const assigned = await constructionApi.assignDefect(defect, userId);
    const resolved = await constructionApi.resolveDefect(assigned);

    const failed = await constructionApi.verifyDefect(resolved, false);
    expect(failed.status).toBe("reopened");
    expect(failed.row_version).toBeGreaterThan(resolved.row_version);
  });
});
