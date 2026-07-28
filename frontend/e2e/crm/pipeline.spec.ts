// Сенария 13 — тағйири марҳилаи қубур.
// Сенария 14 — рад кардани ҳаракати нодурусти марҳила.
//
// ДУ НАВЪИ РАД аз ҳам ҷудо санҷида мешаванд, зеро онҳо барои корбар маънои
// ГУНОГУН доранд:
//   * марҳилаи ХОТИМАВӢ (`won`/`lost`/`cancelled`) — умуман тавассути ҳаракати
//     марҳила гузошта намешавад, барои он амали алоҳида ҳаст;
//   * марҳилае, ки ТАЛАБОТИ иҷронашуда дорад (`unit_selection` бе таваҷҷуҳ) —
//     ҳаракат имконпазир аст, вале аввал бояд коре карда шавад.
// Ҳарду бояд паёми ГУНОГУН диҳанд, вагарна корбар намедонад, ки чӣ кор кунад.

import {
  CRM_ROUTES,
  CrmApi,
  DEMO,
  TG_CRM,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmMutation,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../support/crm";

test.describe("crm pipeline", () => {
  test("moves a deal to the next stage and records the reason", async ({ authedPage, crmApi }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: ҳаракати марҳила",
    });
    // Deal-и нав ҳамеша дар марҳилаи ибтидоӣ аст (`resolve_initial_stage`).
    expect(deal.stage_code).toBe("new");

    const qualified = await crmApi.dealStage("qualified");

    await gotoCrm(authedPage, `${CRM_ROUTES.opportunities}/${deal.id}`);
    // Номи марҳила аз ЛУҒАТ меояд, на аз enum-и хом дар UI.
    await expect(authedPage.getByText(deal.stage_name).first()).toBeVisible();

    await crmAction(authedPage, "change-stage").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    // Марҳилаҳои хотимавӣ дар рӯйхати ҳаракат НАБОЯД бошанд.
    const stageSelect = crmField(authedPage, "opportunity", "to_stage");
    for (const closed of ["won", "lost", "cancelled"]) {
      const stage = await crmApi.dealStage(closed);
      await expect(stageSelect.locator(`option[value="${stage.id}"]`)).toHaveCount(0);
    }

    await stageSelect.selectOption(qualified.id);
    await crmField(authedPage, "opportunity", "reason").fill("e2e: муштарӣ тасдиқ шуд");

    const moved = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/opportunities/${deal.id}/change-stage/`
    );
    expect(moved.status, moved.body).toBe(200);

    const stored = await crmApi.opportunity(deal.id);
    expect(stored.stage_code).toBe("qualified");
    expect(stored.row_version).toBeGreaterThan(deal.row_version);
    await expect(authedPage.getByText(qualified.name).first()).toBeVisible();
    await expectNoErrorState(authedPage);
  });

  test("blocks a stage whose requirements are not met and explains why", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: талаботи марҳила",
    });
    // `unit_selection` ҳадди аққал як таваҷҷуҳи ФАЪОЛ талаб мекунад; deal-и нав
    // ҳеҷ таваҷҷуҳ надорад — ин пешшарти сенария аст.
    const interests = await crmApi.interests({ opportunity: deal.id, page_size: 1 });
    expect(interests.count).toBe(0);

    const unitSelection = await crmApi.dealStage("unit_selection");

    await gotoCrm(authedPage, `${CRM_ROUTES.opportunities}/${deal.id}`);
    await crmAction(authedPage, "change-stage").click();
    await crmField(authedPage, "opportunity", "to_stage").selectOption(unitSelection.id);

    const blocked = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/opportunities/${deal.id}/change-stage/`
    );
    expect(blocked.status).toBe(409);

    // Паёми ФАҲМО бо роҳи ҳал, на «хатои дохилӣ».
    await expect(
      authedPage.getByText(
        "Марҳилаи ҳадаф талаботи иҷронашуда дорад. Майдонҳои нишондодашударо пур карда, аз нав кӯшиш кунед."
      )
    ).toBeVisible();

    // Ва марҳила воқеан тағйир НАЁФТ.
    expect((await crmApi.opportunity(deal.id)).stage_code).toBe("new");
  });

  test("refuses a closing stage through the plain stage move", async ({ crmApi }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: марҳилаи хотимавӣ",
    });
    const won = await crmApi.dealStage("won");

    const response = await crmApi.raw(
      "POST",
      `/api/v1/crm/opportunities/${deal.id}/change-stage/`,
      { to_stage: won.id, reason: "e2e", expected_version: deal.row_version }
    );
    expect(response.status).toBe(409);
    expect(CrmApi.errorCode(response)).toBe("invalid_deal_stage_transition");
    // Ва backend ошкоро мегӯяд, ки кадом амал лозим аст.
    expect(response.text).toContain("mark_won");
  });

  test("renders the pipeline board from live stage data", async ({ authedPage, crmApi }) => {
    const stages = await crmApi.dealStages();
    const openStages = stages.filter((row) => row.is_active);
    expect(openStages.length).toBeGreaterThan(0);

    const demoDeal = await crmApi.opportunityByMarker(DEMO.deal);

    await gotoCrm(authedPage, CRM_ROUTES.pipeline);
    await expectNoErrorState(authedPage);

    // Сутуни ҳар марҳила бо номи ЛУҒАТ, на бо коди хом.
    for (const stage of ["new", "qualified", "unit_selection", "reservation"]) {
      const row = stages.find((item) => item.code === stage);
      expect(row, `марҳилаи системавии «${stage}» бояд дар луғат бошад`).toBeTruthy();
      if (row === undefined) continue;
      await expect(authedPage.getByText(row.name, { exact: true }).first()).toBeVisible();
      await expect(authedPage.getByText(stage, { exact: true })).toHaveCount(0);
    }

    // Deal-и demo дар қубур намоён аст.
    await expect(authedPage.getByText(demoDeal.title).first()).toBeVisible();
    await expect(authedPage.getByText(TG_CRM.errorTitle)).toHaveCount(0);
  });
});
