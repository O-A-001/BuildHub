// §29 — transmittal: сохтан -> фиристодан (issue) -> тасдиқи гирифтан.
//
// Transmittal ҳамроҳ бо сатрҳо (ҳуҷҷат ва гиранда) дар ЯК дархост сохта мешавад.
// Барои transmittal ҳуҷҷати ба гардиш баровардашуда лозим аст.

import { expect, test } from "../../support/construction";

test.describe("construction transmittal", () => {
  test("issues a transmittal for an issued document and acknowledges it", async ({
    constructionApi,
  }) => {
    const projectId = await constructionApi.projectId();
    // ДУ корбари ГУНОГУН:
    //   * тасдиқкунандаи ревизия — `APPROVER_USER`, зеро худ-тасдиқ дар backend
    //     манъ аст (`422 business_rule_violation`, `self_approval_forbidden`);
    //   * гирандаи transmittal — корбари ҶОРӢ, зеро маҳз ӯ баъдтар
    //     `acknowledge/`-ро аз сессияи худ иҷро мекунад.
    // То Phase 13 ҳарду ЯК корбар буданд ва занҷир ба ҳамон холигоҳ такя мекард.
    const approverId = await constructionApi.approverUserId();
    const userId = await constructionApi.currentUserId();

    // Ҳуҷҷати ба гардиш баровардашуда — пешшарти transmittal.
    const document = await constructionApi.createDocument(projectId);
    const { document: withRevision } = await constructionApi.attachRevision(document);
    const inReview = await constructionApi.submitDocumentReview(withRevision, [approverId]);
    const approved = await constructionApi.approveDocumentAsApprover(inReview);
    const issuedDoc = await constructionApi.issueDocument(approved);
    expect(issuedDoc.status).toBe("issued");

    const transmittal = await constructionApi.createTransmittal(projectId, [issuedDoc.id], [userId]);
    expect(transmittal.status).toBe("draft");

    const issued = await constructionApi.issueTransmittal(transmittal);
    expect(issued.status).toBe("issued");

    const acknowledged = await constructionApi.acknowledgeTransmittal(issued);
    expect(acknowledged.status).toBe("acknowledged");
  });
});
