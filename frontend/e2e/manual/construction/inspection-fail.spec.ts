// §29 — санҷиш: шаблон -> санҷиш -> ҷадвал -> оғоз -> натиҷаҳо (АФТИШ) -> тасдиқ.
//
// Афтидани банди КРИТИКӢ санҷишро «гузашт» шудан намемонад: service натиҷаро
// `failed` мебарорад, ҳатто агар банди дигар `pass` бошад.

import { ConstructionApi, expect, test } from "../../support/construction";

test.describe("construction inspection (fail path)", () => {
  test("fails an inspection when a critical item fails", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const template = await constructionApi.createInspectionTemplate();

    const created = await constructionApi.createInspection(projectId, template.id);
    expect(created.status).toBe("draft");

    const scheduled = await constructionApi.scheduleInspection(created);
    expect(scheduled.status).toBe("scheduled");

    const started = await constructionApi.startInspection(scheduled);
    expect(started.status).toBe("in_progress");

    // Ҳамаи бандҳо `pass`, ба ҷуз банди критикӣ — он `fail`.
    const keys = ConstructionApi.inspectionItemKeys(started);
    expect(keys.length).toBeGreaterThan(0);
    const results = keys.map((item) => ({
      item_key: item.item_key,
      result: item.is_critical ? "fail" : "pass",
    }));

    const submitted = await constructionApi.submitInspectionResults(started, results);
    expect(submitted.status).toBe("failed");

    // Тасдиқи натиҷа аз ҷониби шахси ДИГАР (тасдиқкунанда набояд инспектор
    // бошад) — қарор ба таърих меафтад.
    const approval = await constructionApi.approveInspectionAsApprover(submitted, "approved");
    expect(approval).toBeTruthy();
  });
});
