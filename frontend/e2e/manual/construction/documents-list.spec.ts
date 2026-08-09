// §29 — саҳифаи рӯйхати ҳуҷҷатҳо.
//
// Ҳуҷҷати сохташуда бо рақами ВОҚЕИИ худ дар рӯйхат намоён мешавад; саҳифа
// маълумоти зинда аз `GET /construction/documents/` мегирад.

import {
  CONSTRUCTION_API,
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstructionWithData,
  test,
} from "../../support/construction";

test.describe("construction documents list", () => {
  test("shows a freshly created document on the list page", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    const document = await constructionApi.createDocument(projectId);

    await gotoConstructionWithData(
      authedPage,
      CONSTRUCTION_ROUTES.documents,
      `${CONSTRUCTION_API}/documents/`
    );
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(
      authedPage.getByText(document.document_number, { exact: false }).first()
    ).toBeVisible();
  });
});
