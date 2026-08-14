// §29 — ҳуҷҷат: ҳуҷҷат -> ревизия -> баррасӣ -> тасдиқ -> ба гардиш баровардан.
//
// Ревизия presigned PUT дорад — файл ВОҚЕАН ба storage бор мешавад (ниг.
// `ConstructionApi.attachRevision`), вагарна `complete/` бо «файл ёфт нашуд»
// меафтод. Ба гардиш баровардан танҳо баъди тасдиқ иҷозат дода мешавад.
//
// *** ЧАРО ИН SPEC ДАР PHASE 13 ИСЛОҲ ШУД ***
// То ин мавҷ занҷир ба холигоҳи ХУД-ТАСДИҚ такя мекард: он корбари ҶОРИРО ба
// рӯйхати тасдиқкунандагон мемонд (`submitDocumentReview(doc, [currentUserId])`)
// ва баъд бо ҲАМОН сессия `approveDocument()` мезад. Ҳуҷҷати сохтмон акнун аз
// дарвозаи ЯГОНАИ лоиҳа мегузарад — `services_document._decide` →
// `apps.common.approvals.ensure_decision_guards` →
// `procurement.services_approvals.ensure_decision_guards` — ва он худ-тасдиқро
// бо `422 business_rule_violation` (`details.reason = "self_approval_forbidden"`)
// манъ мекунад.
//
// Ҳоло spec корбари ДУЮМи ваколатдорро мегирад (`APPROVER_USER`, нақши `owner`
// бо `construction.approve`) — ҳамон намунаи `approveDailyReportAsApprover` ва
// `verifyDefectAsApprover`, ки барои ҳамон қоидаи «ҷудоии вазифа» сохта шудаанд.
// Ин на «ислоҳи тест» аст: занҷири нав маҳз ҳамон чизеро месанҷад, ки маҳсулот
// талаб мекунад — имзо аз ҷониби корбари ДИГАР.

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
    // Тасдиқкунанда корбари ДУЮМ аст: муаллифи ҳуҷҷат (корбари ҷорӣ)
    // наметавонад ҳуҷҷати худро имзо кунад.
    const approverId = await constructionApi.approverUserId();

    const document = await constructionApi.createDocument(projectId);
    expect(document.status).toBe("draft");

    // Ревизияи аввал бо боркунии воқеӣ.
    const { document: withRevision } = await constructionApi.attachRevision(document);
    expect(withRevision.row_version).toBeGreaterThan(document.row_version);

    // Ба баррасӣ — рӯйхати тасдиқкунандагон ҲАТМист. Backend ҳолати
    // `under_review`-ро бармегардонад (ниг. `DocumentStatus`).
    const inReview = await constructionApi.submitDocumentReview(withRevision, [approverId]);
    expect(inReview.status).toBe("under_review");

    // Қарор аз сессияи ДУЮМ меравад — ниг. эзоҳи болои файл.
    const approved = await constructionApi.approveDocumentAsApprover(inReview);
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
