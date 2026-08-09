// §29 — сертификати сифат: сабт -> ба гардиш баровардан (issue).
//
// Сертификат аз `draft` сар мешавад ва баъди `issue/` ба `issued` мегузарад.

import { expect, test } from "../../support/construction";

test.describe("construction quality certificate", () => {
  test("records an external certificate and issues it", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();

    const certificate = await constructionApi.createCertificate(projectId);
    expect(certificate.status).toBe("draft");

    // Сертификат бе скани воқеӣ ба гардиш намебарояд — аввал файл бор мешавад.
    const withFile = await constructionApi.attachCertificateFile(certificate);

    const issued = await constructionApi.issueCertificate(withFile);
    expect(issued.status).toBe("issued");
    expect(issued.row_version).toBeGreaterThan(withFile.row_version);
  });
});
