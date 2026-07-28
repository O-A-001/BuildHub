// Сенария 10 — интихоби объект (unit matching).
// Сенария 11 — сохтани UnitInterest.
// Сенария 12 — объекти асосии deal (`make-primary`).
//
// ЭЗОҲИ МАРШРУТ. Дар backend интихоби объект маршрути мустақил НАДОРАД: он
// зерамали lead аст (`POST /crm/leads/{id}/match-units/`) ва реестри
// навигатсия (`features/crm/navigation.ts`) маҳз барои ҳамин `/crm/matching`-ро
// надорад. Бинобар ин ҳамаи сенарияҳо аз саҳифаи lead ва саҳифаи deal
// мегузаранд.
//
// ХОЛҲОИ МУВОФИҚАТ дар frontend ҳисоб карда НАМЕШАВАНД — тест низ онҳоро
// ҳисоб намекунад: он ҳамон рӯйхатро аз API мегирад ва мепурсад «оё саҳифа
// ҲАМИНро нишон медиҳад?».

import {
  CRM_ROUTES,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmMutation,
  crmRow,
  crmTable,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../support/crm";

test.describe("crm unit matching", () => {
  test("shows the server-scored unit candidates for a lead", async ({ authedPage, crmApi }) => {
    const lead = await crmApi.createQualifiedLead();

    // Ҳақиқати сервер ПЕШ аз кушодани саҳифа гирифта мешавад.
    const expected = await crmApi.matchUnits(lead.id, { limit: 10 });
    expect(expected.count, "маълумоти demo бояд объекти мувофиқ дошта бошад").toBeGreaterThan(0);
    const top = expected.results[0];
    expect(top).toBeTruthy();
    if (top === undefined) return;

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);

    const matched = await crmMutation(
      authedPage,
      () => crmAction(authedPage, "match-units").click(),
      `/api/v1/crm/leads/${lead.id}/match-units/`
    );
    expect(matched.status, matched.body).toBe(200);

    // Ҷадвали натиҷа маҳз объектҳои ВОҚЕИИ ҷавобро нишон медиҳад.
    await expect(crmTable(authedPage).getByText(top.unit.number).first()).toBeVisible();
    await expect(crmRow(authedPage, top.unit.number)).toBeVisible();
    // Хол низ намоён аст — вагарна рӯйхат «танҳо объектҳо» мешуд ва маънои
    // «интихоб» гум мегашт.
    await expect(crmRow(authedPage, top.unit.number)).toContainText(String(top.score));
    await expectNoErrorState(authedPage);
  });

  test("creates a unit interest straight from the matching result", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createQualifiedLead();
    const candidates = await crmApi.matchUnits(lead.id, { limit: 10 });
    const candidate = candidates.results.find((row) => row.can_create_interest);
    expect(candidate, "ҳадди аққал як объект бояд иҷозати сохтани таваҷҷуҳ дошта бошад").toBeTruthy();
    if (candidate === undefined) return;

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    await crmMutation(
      authedPage,
      () => crmAction(authedPage, "match-units").click(),
      `/api/v1/crm/leads/${lead.id}/match-units/`
    );

    const row = crmRow(authedPage, candidate.unit.number);
    await expect(row).toBeVisible();

    const created = await crmMutation(
      authedPage,
      () => row.getByTestId("crm-action-create-interest").click(),
      "/api/v1/crm/unit-interests/"
    );
    expect(created.status, created.body).toBe(201);

    // Сатр воқеан дар backend пайдо шуд ва ба ҳамин lead ва объект баста аст.
    const interests = await crmApi.interests({ lead: lead.id, page_size: 10 });
    const stored = interests.results.find((item) => item.unit === candidate.unit.id);
    expect(stored, "таваҷҷуҳ бояд дар backend бошад").toBeTruthy();
    if (stored === undefined) return;
    crmApi.trackInterest(stored.id);
    expect(stored.contact).toBe(lead.contact);
    expect(stored.is_active).toBe(true);
  });

  test("makes exactly one interest primary for a deal", async ({ authedPage, crmApi }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: объекти асосӣ",
    });

    // Ду объекти ГУНОГУН — вагарна `uq_unit_interest_opp_unit` сенарияро мешикаст.
    const firstUnit = await crmApi.availableUnit(0);
    const secondUnit = await crmApi.availableUnit(1);
    expect(firstUnit.id).not.toBe(secondUnit.id);

    const first = await crmApi.createInterest({
      contact: lead.contact,
      unit: firstUnit.id,
      lead: lead.id,
      opportunity: deal.id,
      interest_level: "interested",
      note: "e2e: аввалин",
    });
    const second = await crmApi.createInterest({
      contact: lead.contact,
      unit: secondUnit.id,
      lead: lead.id,
      opportunity: deal.id,
      interest_level: "shortlisted",
      note: "e2e: дуюм",
    });

    // Аввалинро асосӣ мекунем — то UI кор кунад, ҳолати ибтидоӣ маълум бошад.
    await crmApi.makeInterestPrimary(first.id, first.row_version);
    const beforeFirst = await crmApi.interests({ opportunity: deal.id, page_size: 10 });
    expect(beforeFirst.results.filter((row) => row.is_primary)).toHaveLength(1);

    await gotoCrm(authedPage, `${CRM_ROUTES.opportunities}/${deal.id}`);
    const row = crmRow(authedPage, secondUnit.number);
    await expect(row).toBeVisible();

    const promoted = await crmMutation(
      authedPage,
      () => row.getByTestId("crm-action-make-primary").click(),
      `/api/v1/crm/unit-interests/${second.id}/make-primary/`
    );
    expect(promoted.status, promoted.body).toBe(200);

    // Инварианти домен: маҳз ЯК объекти асосӣ дар як deal.
    const after = await crmApi.interests({ opportunity: deal.id, page_size: 10 });
    const primaries = after.results.filter((row_) => row_.is_primary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0]?.id).toBe(second.id);

    // Ва худи deal объекти асосии навро гирифт.
    const storedDeal = await crmApi.opportunity(deal.id);
    expect(storedDeal.primary_unit).toBe(secondUnit.id);
  });

  test("rejects an interest for a unit that is already the deal interest", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: таваҷҷуҳи такрорӣ",
    });
    const unit = await crmApi.availableUnit(2);
    await crmApi.createInterest({
      contact: lead.contact,
      unit: unit.id,
      lead: lead.id,
      opportunity: deal.id,
      note: "e2e: аввалин",
    });

    await gotoCrm(authedPage, `${CRM_ROUTES.opportunities}/${deal.id}`);
    await crmAction(authedPage, "create-interest").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    await crmField(authedPage, "interest", "unit").selectOption(unit.id);

    const duplicate = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      "/api/v1/crm/unit-interests/"
    );
    expect(duplicate.status).toBe(409);

    // Паём бояд роҳи ҳалро номбар кунад, на танҳо «хато».
    await expect(
      authedPage.getByText(
        "Ин объект дар deal аллакай таваҷҷуҳи фаъол дорад. Сатри мавҷударо кушоед ё аввал онро рад кунед."
      )
    ).toBeVisible();
  });
});
