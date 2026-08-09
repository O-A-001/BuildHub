// Сенария 6 — сохтани lead.
// Сенария 7 — таъини масъул.
// Сенария 8 — тасдиқи сифати lead (`contacted -> qualified`).
// Сенария 9 — табдили lead ба deal.
//
// ҚОИДАИ АСОСИИ ИН ФАЙЛ: ҳеҷ гузариши ҳолат дар тест hardcode НАМЕШАВАД.
// Роҳи ҳаракат ҳамон аст, ки `GET /crm/leads/{id}/allowed-actions/` мегӯяд —
// маҳз ҳамин ҷавоб дар frontend низ манбаи ягонаи ҳақиқат аст. Агар матритсаи
// backend тағйир ёбад, тест инро ҳамчун ихтилофи ҚАРОРДОД мебинад, на ҳамчун
// «тугма ёфт нашуд».

import {
  CRM_ROUTES,
  DEMO,
  TG_CRM,
  UUID_TAIL,
  crmAction,
  crmActionGroup,
  crmApplyFilter,
  crmDialogConfirm,
  crmField,
  crmFilterField,
  crmOpenFilters,
  crmPickReference,
  crmFormReady,
  crmMutation,
  crmSaveAndOpen,
  crmTable,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
  tg,
} from "../../support/crm";

const LEAD_DETAIL = new RegExp(`${CRM_ROUTES.leads}${UUID_TAIL.source}`);
const DEAL_DETAIL = new RegExp(`${CRM_ROUTES.opportunities}${UUID_TAIL.source}`);

test.describe("crm leads", () => {
  test("creates a lead for an existing contact and stores the typed values", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Мизоҷ") });
    const sources = await crmApi.leadSources();
    const source = sources.find((row) => row.is_active);
    expect(source, "маълумоти demo бояд ҳадди аққал як сарчашмаи фаъол дошта бошад").toBeTruthy();
    if (source === undefined) return;

    const title = e2eSuffix("Дархости E2E");

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/new`);
    await crmFormReady(authedPage);

    // Тамос `<select>` НЕСТ ва набояд бошад: ширкат метавонад даҳҳо ҳазор
    // контакт дошта бошад. `LeadContactPicker` ҷустуҷӯ мекунад ва ҳар вариант
    // `crm-lead-contact-option-<id>` мегирад — ниг. `crmPickReference`.
    await crmPickReference(authedPage, "crm-lead-contact", {
      search: contact.last_name,
      optionId: contact.id,
    });
    await crmField(authedPage, "lead", "title").fill(title);
    await crmField(authedPage, "lead", "source").selectOption(source.id);
    await crmField(authedPage, "lead", "priority").selectOption("high");
    await crmField(authedPage, "lead", "temperature").selectOption("hot");
    await crmField(authedPage, "lead", "estimated_budget_min").fill("250000");
    await crmField(authedPage, "lead", "estimated_budget_max").fill("380000");

    const created = await crmSaveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/leads/",
      LEAD_DETAIL
    );
    crmApi.trackLead(created);

    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(title);
    // Номи контакт аз майдони НАМОИШИИ рӯйхат меояд — ҳеҷ дархости иловагӣ.
    await expect(authedPage.getByText(contact.display_name).first()).toBeVisible();

    const stored = await crmApi.lead(created);
    expect(stored.title).toBe(title);
    expect(stored.contact).toBe(contact.id);
    expect(stored.priority).toBe("high");
    expect(stored.temperature).toBe("hot");
    expect(stored.status).toBe("new");
  });

  test("assigns a lead to a company member and moves it to `assigned`", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createLead();
    const members = await crmApi.members();
    const member = members[0];
    expect(member, "ширкати demo бояд узви фаъол дошта бошад").toBeTruthy();
    if (member === undefined) return;

    // Пешшарт аз худи backend: амали `assign` воқеан иҷозат дода шудааст.
    const before = await crmApi.leadAllowedActions(lead.id);
    expect(before.actions).toContain("assign");
    expect(before.status).toBe("new");

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    await expect(crmActionGroup(authedPage)).toBeVisible();

    await crmAction(authedPage, "assign").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    await crmField(authedPage, "lead", "assigned_to").selectOption(member.user.id);
    await crmField(authedPage, "lead", "reason").fill("e2e: таъини масъул");

    const assigned = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/leads/${lead.id}/assign/`
    );
    expect(assigned.status, assigned.body).toBe(200);

    // `new -> assigned` дар худи service ба таври худкор иҷро мешавад.
    const stored = await crmApi.lead(lead.id);
    expect(stored.assigned_to).toBe(member.user.id);
    expect(stored.status).toBe("assigned");
    expect(stored.row_version).toBeGreaterThan(lead.row_version);

    // Саҳифа масъули навро БЕ навсозии дастӣ ва ҲАМЧУН НОМ нишон медиҳад.
    //
    // `LeadSerializer` дар `assigned_to` танҳо UUID медиҳад — саҳифа то ислоҳ
    // маҳз ҳамон UUID-ро чоп мекард ва корбар ба ҷои номи ҳамкор сатри
    // `83d1ed0d-…`-ро медид (ниг. `useCompanyUserNames`).
    const assignment = authedPage.getByRole("region", {
      name: tg("crm.leads.summary.assignment"),
    });
    await expect(assignment.getByText(member.user.full_name || member.user.email)).toBeVisible();
    await expect(assignment.getByText(member.user.id)).toHaveCount(0);
  });

  // @slow-ci: гузариши lead аз рӯи рӯйхати гузаришҳои сервер.
  test("qualifies a contacted lead through the server-provided transition list @slow-ci", async ({
    authedPage,
    crmApi,
  }) => {
    const userId = await crmApi.firstMemberUserId();
    let lead = await crmApi.createLead();
    lead = await crmApi.assignLead(lead.id, userId, lead.row_version);
    lead = await crmApi.changeLeadStatus(lead.id, "contacted", lead.row_version);

    // `qualified` маҳз аз ҳолати `contacted` дастрас аст — инро СЕРВЕР мегӯяд.
    const actions = await crmApi.leadAllowedActions(lead.id);
    expect(actions.status).toBe("contacted");

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    await crmAction(authedPage, "change-status").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    // Рӯйхати ҳолатҳо аз ҷавоби сервер сохта мешавад: `converted` ин ҷо набояд
    // бошад (он танҳо тавассути амали `convert` мегузарад).
    const select = crmField(authedPage, "lead", "to_status");
    await expect(select.locator('option[value="converted"]')).toHaveCount(0);
    await select.selectOption("qualified");

    const qualified = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/leads/${lead.id}/change-status/`
    );
    expect(qualified.status, qualified.body).toBe(200);

    const stored = await crmApi.lead(lead.id);
    expect(stored.status).toBe("qualified");

    // Ва акнун сервер амали `convert`-ро мекушояд.
    const after = await crmApi.leadAllowedActions(lead.id);
    expect(after.actions).toContain("convert");
    await expect(crmAction(authedPage, "convert")).toBeVisible();
  });

  // @slow-ci: convert -> навигатсия ба deal-и нав — ҳассос ба таъхири RSC.
  test("converts a qualified lead into a deal and opens the new deal @slow-ci", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createQualifiedLead();
    const dealTitle = e2eSuffix("Deal аз E2E");

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    await crmAction(authedPage, "convert").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    await crmField(authedPage, "convert", "title").fill(dealTitle);
    await crmField(authedPage, "convert", "estimated_value").fill("420000");
    await crmField(authedPage, "convert", "probability_percent").fill("40");

    const dealId = await crmSaveAndOpen(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/leads/${lead.id}/convert/`,
      DEAL_DETAIL
    );

    // Deal воқеан сохта шуд ва ба ҳамин lead пайваст аст.
    const deal = await crmApi.opportunity(dealId);
    expect(deal.lead).toBe(lead.id);
    expect(deal.title).toBe(dealTitle);
    expect(deal.contact).toBe(lead.contact);
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(dealTitle);

    // Lead терминалӣ шуд: сервер акнун ҳеҷ гузаришро иҷозат намедиҳад.
    const storedLead = await crmApi.lead(lead.id);
    expect(storedLead.status).toBe("converted");
    const after = await crmApi.leadAllowedActions(lead.id);
    expect(after.actions).not.toContain("convert");
    expect(after.actions).not.toContain("assign");
  });

  test("never creates a second deal for a lead that is already converted", async ({ crmApi }) => {
    // `DEMO-LEAD-001` дар sid ҳамеша `converted` аст (`LEAD_STATUS_PLAN`).
    const lead = await crmApi.leadByMarker(DEMO.leadConverted);
    expect(lead.status).toBe("converted");

    const before = await crmApi.opportunities({ lead: lead.id, page_size: 50 });
    expect(before.count, "lead-и табдилёфта бояд deal дошта бошад").toBeGreaterThan(0);

    // *** ЧАРО ХАТО НЕСТ, БАЛКИ ИДЕМПОТЕНТӢ ***
    // `LeadViewSet.convert` қасдан идемпотент аст: дархости такрорӣ ҲАМОН
    // deal-ро бо 200 (на 201) бармегардонад ва deal-и дуюм намесозад. Ин ҳимояи
    // ВОҚЕИИ домен аз пахши дукаратаи корбар ва аз такрори дархост дар шабакаи
    // ноустувор мебошад — 409 ба ҷои он корбарро маҷбур мекард худаш фаҳмад, ки
    // амал аллакай иҷро шудааст. Spec-и қаблӣ `lead_already_converted`-ро
    // интизор буд, ки ин роҳ ҳеҷ гоҳ намедиҳад.
    const response = await crmApi.raw("POST", `/api/v1/crm/leads/${lead.id}/convert/`, {
      expected_version: lead.row_version,
    });
    expect(response.status, response.text).toBe(200);

    const envelope = response.json as { created?: boolean; opportunity?: { id: string } } | null;
    expect(envelope?.created, "такрор набояд deal-и НАВ созад").toBe(false);

    const after = await crmApi.opportunities({ lead: lead.id, page_size: 50 });
    expect(after.count, "шумораи deal-ҳо тағйир наёфт").toBe(before.count);
    expect(after.results.map((row) => row.id)).toContain(envelope?.opportunity?.id);
  });

  test("filters the lead list by status through the URL", async ({ authedPage, crmApi }) => {
    const qualified = await crmApi.leads({ status: "qualified", page_size: 1 });
    expect(qualified.count, "маълумоти demo бояд lead-и `qualified` дошта бошад").toBeGreaterThan(
      0
    );

    await gotoCrm(authedPage, CRM_ROUTES.leads);
    // `CrmFilters` пешфарз пӯшида аст — майдони филтр то кушодан нонамоён аст.
    await crmOpenFilters(authedPage);
    await expect(crmTable(authedPage)).toBeVisible();

    await crmApplyFilter(
      authedPage,
      async () => {
        await crmFilterField(authedPage, "lead", "status").selectOption("qualified");
      },
      "/api/v1/crm/leads/",
      "status=qualified"
    );

    expect(new URL(authedPage.url()).searchParams.get("status")).toBe("qualified");
    await expectNoErrorState(authedPage);

    // Тоза кардани филтрҳо ҳам URL ва ҳам рӯйхатро бармегардонад.
    await crmApplyFilter(
      authedPage,
      async () => {
        await authedPage.getByRole("button", { name: TG_CRM.clearFilters }).click();
      },
      "/api/v1/crm/leads/",
      "page=1"
    );
    expect(new URL(authedPage.url()).searchParams.get("status")).toBeNull();
  });
});
