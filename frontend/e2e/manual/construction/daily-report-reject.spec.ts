// §29 — ҳисоботи рӯзона: пешниҳод -> рад -> супоридани дубора -> бозкушоӣ.
//
// Матритсаи `services_daily.ALLOWED_TRANSITIONS`:
//   submitted -> rejected     (рад, сабаб ҲАТМӢ)
//   rejected  -> submitted    (супоридани дубора баъди ислоҳ)
//   submitted -> reopened     (бозкушоӣ, сабаб ва иҷозати `approve` ҲАТМӢ)
// `reopen` ТАНҲО аз `submitted`/`approved` иҷозат дода мешавад — на аз
// `rejected` (ки аллакай таҳриршаванда аст). Бинобар ин барои санҷиши
// бозкушоӣ ҳисобот аввал дубора супорида мешавад.

import { expect, test } from "../../support/construction";

test.describe("construction daily report reject/reopen", () => {
  test("rejects a submitted report and reopens it for editing", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();

    const report = await constructionApi.createDailyReport(projectId);
    const submitted = await constructionApi.submitDailyReport(report);
    expect(submitted.status).toBe("submitted");

    const rejected = await constructionApi.rejectDailyReport(submitted);
    expect(rejected.status).toBe("rejected");

    // Ҳисоботи радшуда боз таҳриршаванда аст ва дубора супорида мешавад.
    const resubmitted = await constructionApi.submitDailyReport(rejected);
    expect(resubmitted.status).toBe("submitted");

    // Бозкушоӣ ҳисоботро ба ҳолати таҳриршавандаи `reopened` бармегардонад.
    const reopened = await constructionApi.reopenDailyReport(resubmitted);
    expect(reopened.status).toBe("reopened");
    expect(reopened.row_version).toBeGreaterThan(resubmitted.row_version);
  });
});
