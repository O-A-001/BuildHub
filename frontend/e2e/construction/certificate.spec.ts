// §29 — сертификати сифат: сабт -> ба гардиш баровардан (issue).
//
// Сертификат аз `draft` сар мешавад ва баъди `issue/` ба `issued` мегузарад.

import { expect, test } from "../support/construction";

test.describe("construction quality certificate", () => {
  test("records an external certificate and issues it", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();

    const certificate = await constructionApi.createCertificate(projectId);
    expect(certificate.status).toBe("draft");

    const issued = await constructionApi.issueCertificate(certificate);
    expect(issued.status).toBe("issued");
    expect(issued.row_version).toBeGreaterThan(certificate.row_version);
  });
});
