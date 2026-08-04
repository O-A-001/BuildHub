// §29 — ҳисоботи рӯзона: пешниҳод -> рад -> бозкушоӣ.
//
// Рад ва бозкушоӣ ҳар ду сабаби ҲАТМӢ доранд (санҷиш дар `services_daily`).

import { expect, test } from "../support/construction";

test.describe("construction daily report reject/reopen", () => {
  test("rejects a submitted report and reopens it for editing", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();

    const report = await constructionApi.createDailyReport(projectId);
    const submitted = await constructionApi.submitDailyReport(report);
    expect(submitted.status).toBe("submitted");

    const rejected = await constructionApi.rejectDailyReport(submitted);
    expect(rejected.status).toBe("rejected");

    const reopened = await constructionApi.reopenDailyReport(rejected);
    // Баъди бозкушоӣ ҳисобот боз таҳриршаванда мешавад (draft/rejected -> draft).
    expect(["draft", "rejected"]).toContain(reopened.status);
    expect(reopened.row_version).toBeGreaterThan(rejected.row_version);
  });
});
