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
  crmDialogConfirm,
  crmField,
  crmMutation,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
  tg,
} from "../../support/crm";

test.describe("crm pipeline", () => {
  test("moves a deal to the next stage and records the reason", async ({ authedPage, crmApi }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: ҳаракати марҳила",
    });
    // Deal-и нав ҳамеша дар марҳилаи ибтидоӣ аст (`resolve_initial_stage`).
    //
    // `POST /leads/{id}/convert/` тафсилотро бармегардонад, ва тафсилот танҳо
    // `stage`-и ХОМ дорад — код ва ном дар ЛУҒАТ меистанд, ҳамон ҷое ки саҳифа
    // низ онҳоро мегирад.
    expect(await crmApi.stageCodeOf(deal)).toBe("new");

    const initialStage = await crmApi.dealStage("new");
    const qualified = await crmApi.dealStage("qualified");

    await gotoCrm(authedPage, `${CRM_ROUTES.opportunities}/${deal.id}`);
    // Номи марҳила аз ЛУҒАТ меояд, на аз enum-и хом дар UI.
    await expect(authedPage.getByText(initialStage.name).first()).toBeVisible();

    // *** ЧАРО ТУГМАИ ҲАР МАРҲИЛА, НА ЯК `<select>` ***
    // `AllowedStagesPanel` рӯйхати марҳилаҳои иҷозатдодаи СЕРВЕРРО render
    // мекунад ва дар паҳлӯи ҳар яке тугмаи худро мегузорад — якҷоя бо талаботи
    // иҷронашуда ва сабаби ғайрифаъол будан. Ҳамин тарҳ ба агент фавран нишон
    // медиҳад, ки то куҷо рафта метавонад ва чӣ намерасад; `<select>`-и ягона
    // ин маълумотро пинҳон мекард. Локатори қарордод ЯК аст
    // (`crm-action-change-stage`), марҳилаи мақсад дар `data-stage-id`.
    const stageButton = (stageId: string) =>
      authedPage.locator(`[data-testid="crm-action-change-stage"][data-stage-id="${stageId}"]`);

    // Марҳилаҳои хотимавӣ дар рӯйхати ҳаракат НАБОЯД бошанд.
    for (const closed of ["won", "lost", "cancelled"]) {
      const stage = await crmApi.dealStage(closed);
      await expect(stageButton(stage.id)).toHaveCount(0);
    }

    await stageButton(qualified.id).click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    // Диалог маҳз ҳамон марҳиларо тасдиқ мекунад, ки тугмааш пахш шуд.
    await expect(authedPage.getByTestId("stage-dialog-target")).toHaveText(qualified.name);
    await crmField(authedPage, "opportunity", "reason").fill("e2e: муштарӣ тасдиқ шуд");

    const moved = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/opportunities/${deal.id}/change-stage/`
    );
    expect(moved.status, moved.body).toBe(200);

    const stored = await crmApi.opportunity(deal.id);
    expect(await crmApi.stageCodeOf(stored)).toBe("qualified");
    expect(stored.row_version).toBeGreaterThan(deal.row_version);
    await expect(authedPage.getByText(qualified.name).first()).toBeVisible();
    await expectNoErrorState(authedPage);
  });

  // @slow-ci: rollback-и pipeline — марҳилаи радшуда набояд ҳолатро тағйир диҳад.
  test("blocks a stage whose requirements are not met and explains why @slow-ci", async ({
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
    const blockedButton = authedPage.locator(
      `[data-testid="crm-action-change-stage"][data-stage-id="${unitSelection.id}"]`
    );
    await expect(blockedButton).toBeVisible();

    // *** КАФОЛАТИ ВОҚЕИИ МАҲСУЛОТ ***
    // Панел талаботи иҷронашударо ПЕШ аз дархост нишон медиҳад ва тугмаро
    // ғайрифаъол мекунад: агент ҳеҷ гоҳ ба девори 409 намезанад, балки фавран
    // мебинад, ки чӣ намерасад. Ин аз «пахш кун ва хато бигир» қавитар аст ва
    // маҳз ҳамин чиз санҷида мешавад.
    await expect(blockedButton).toBeDisabled();
    await expect(blockedButton).toHaveAttribute(
      "title",
      tg("crm.opportunities.requirementsHint")
    );

    // Ва ҳимоя ДУҚАБАТА аст: ҳатто агар клиенти кӯҳна ба ҳар ҳол дархост
    // фиристад, сервер онро бо ҳамон коди домен рад мекунад.
    const blocked = await crmApi.raw(
      "POST",
      `/api/v1/crm/opportunities/${deal.id}/change-stage/`,
      { to_stage: unitSelection.id, reason: "e2e", expected_version: deal.row_version }
    );
    // *** ЧАРО МАҲЗ 422, НА 409 ***
    // 409 барои ИХТИЛОФИ ҳолат аст (`stale_version`, `unit_already_reserved`):
    // амал худ аз худ дуруст буд, вале ҷаҳон дар зери пои клиент тағйир ёфт ва
    // такрор бо маълумоти тоза кор мекунад. Ин ҷо чунин нест: гузариш иҷозат
    // дода мешавад, вале ПЕШШАРТИ он иҷро нашудааст — ин валидатсияи дархост
    // аст ва такрори он то иҷрои талабот ҳамеша ҳамон натиҷа медиҳад
    // (`MissingStageRequirements.http_status = 422`).
    expect(blocked.status, blocked.text).toBe(422);
    expect(CrmApi.errorCode(blocked)).toBe("missing_stage_requirements");

    // Худи коди хато кофӣ НЕСТ: он танҳо мегӯяд «чизе намерасад». Сервер маҳз
    // барои ҳамин `details.missing`-ро медиҳад, ва диалоги марҳила аз ҳамон
    // рӯйхат матни «чӣ кор бояд кард»-ро месозад. Агар рӯйхат холӣ шавад,
    // корбар паёми бемаъно мегирад — бинобар ин мазмуни он низ санҷида мешавад.
    const missing = CrmApi.missingRequirements(blocked);
    expect(missing.map((row) => row.requirement)).toContain("unit_interest");
    expect(missing.every((row) => row.message.trim() !== "")).toBe(true);
    expect(CrmApi.errorDetail(blocked, "stage")).toBe("unit_selection");

    // Ва марҳила воқеан тағйир НАЁФТ.
    expect(await crmApi.stageCodeOf(await crmApi.opportunity(deal.id))).toBe("new");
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
