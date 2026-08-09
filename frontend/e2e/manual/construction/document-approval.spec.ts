// §29 — ҳуҷҷат: ҳуҷҷат -> ревизия -> баррасӣ -> тасдиқ -> ба гардиш баровардан.
//
// Ревизия presigned PUT дорад — файл ВОҚЕАН ба storage бор мешавад (ниг.
// `ConstructionApi.attachRevision`), вагарна `complete/` бо «файл ёфт нашуд»
// меафтод. Ба гардиш баровардан танҳо баъди тасдиқ иҷозат дода мешавад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction document approval", () => {
  test("routes a document through revision, review, approval and issue", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    // Тасдиқкунанда бояд ҲАМОН корбаре бошад, ки баъдтар `approve/`-ро иҷро
    // мекунад (корбари ҷорӣ) — вагарна «шумо дар рӯйхати тасдиқкунандагон нестед».
    const userId = await constructionApi.currentUserId();

    const document = await constructionApi.createDocument(projectId);
    expect(document.status).toBe("draft");

    // Ревизияи аввал бо боркунии воқеӣ.
    const { document: withRevision } = await constructionApi.attachRevision(document);
    expect(withRevision.row_version).toBeGreaterThan(document.row_version);

    // Ба баррасӣ — рӯйхати тасдиқкунандагон ҲАТМист. Backend ҳолати
    // `under_review`-ро бармегардонад (ниг. `DocumentStatus`).
    const inReview = await constructionApi.submitDocumentReview(withRevision, [userId]);
    expect(inReview.status).toBe("under_review");

    const approved = await constructionApi.approveDocument(inReview);
    expect(approved.status).toBe("approved");

    const issued = await constructionApi.issueDocument(approved);
    expect(issued.status).toBe("issued");

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.document(document.id));
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(
      authedPage.getByText(document.document_number, { exact: false }).first()
    ).toBeVisible();
  });
});
