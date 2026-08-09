// Сенария 10 — интихоби объект (unit matching).
// Сенария 11 — сохтани UnitInterest.
// Сенария 12 — объекти асосии deal (`make-primary`).
//
// ЭЗОҲИ МАРШРУТ. Дар backend интихоби объект маршрути мустақил НАДОРАД: он
// зерамали lead аст (`POST /crm/leads/{id}/match-units/`). Дар frontend бошад
// ҳамаи ин кор дар ЯК экран ҷамъ аст — `/crm/leads/{id}/matching`
// (`MatchingWorkspace`): натиҷаи мутобиқат, сохтани таваҷҷуҳ ва идораи
// таваҷҷуҳҳои ҳамон lead. Саҳифаи тафсилоти deal панели таваҷҷуҳ НАДОРАД ва
// набояд дошта бошад — вагарна ҳамон рӯйхат дар ду ҷо нигоҳ дошта мешуд.
//
// НАТИҶА ҲАМЧУН КАРТА, НА ҶАДВАЛ. Ҳар номзад `MatchResultCard` аст:
// `data-testid="crm-match-unit-<id>"`, `data-score="<хол>"`. Ин қасдан аст —
// сабабҳои мутобиқат (мувофиқ/номувофиқ) дар як катаки ҷадвал ҷой намешуданд.
// Spec-и қаблӣ `getByRole("table")`-ро мепурсид ва ҳамеша меафтод.
//
// ХОЛҲОИ МУВОФИҚАТ дар frontend ҳисоб карда НАМЕШАВАНД — тест низ онҳоро
// ҳисоб намекунад: он ҳамон рӯйхатро аз API мегирад ва мепурсад «оё саҳифа
// ҲАМИНро нишон медиҳад?».

import type { Page } from "@playwright/test";
import {
  CRM_ROUTES,
  CrmApi,
  TG_CRM,
  crmAction,
  crmDialogConfirm,
  crmMutation,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
  tg,
  type CrmMatchResponse,
} from "../../support/crm";

/** Маршрути экрани интихоби объект барои як lead. */
const matchingOf = (leadId: string): string => `${CRM_ROUTES.leads}/${leadId}/matching`;

/**
 * Экранро мекушояд ва ҶАВОБИ ВОҚЕИИ мутобиқатро бармегардонад.
 *
 * Ҳақиқат ҳамонест, ки САҲИФА гирифт — на дархости алоҳидаи тест: параметрҳои
 * пешфарзи экран (саҳифа, ҳудуд, вазнҳо) метавонанд аз даъвати дастӣ фарқ
 * кунанд ва он гоҳ тест рӯйхати ДИГАРРО месанҷид.
 */
async function openMatching(page: Page, leadId: string): Promise<CrmMatchResponse> {
  const answered = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/v1/crm/leads/${leadId}/match-units/`) &&
      response.request().method() === "POST"
  );
  await gotoCrm(page, matchingOf(leadId));
  const response = await answered;
  expect(response.status(), await response.text()).toBe(200);
  return JSON.parse(await response.text()) as CrmMatchResponse;
}

test.describe("crm unit matching", () => {
  // @slow-ci: тартиби matching (score-и сервер) набояд аз суръати render вобаста бошад.
  test("shows the server-scored unit candidates for a lead @slow-ci", async ({ authedPage, crmApi }) => {
    const lead = await crmApi.createQualifiedLead();

    // Аз саҳифаи lead — маҳз ҳамон роҳе, ки агент мегузарад.
    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    const opened = authedPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/v1/crm/leads/${lead.id}/match-units/`) &&
        response.request().method() === "POST"
    );
    await crmAction(authedPage, "match-units").click();
    await authedPage.waitForURL(`**${matchingOf(lead.id)}`);
    const matched = JSON.parse(await (await opened).text()) as CrmMatchResponse;

    expect(matched.count, "маълумоти demo бояд объекти мувофиқ дошта бошад").toBeGreaterThan(0);
    const top = matched.results[0];
    expect(top).toBeTruthy();
    if (top === undefined) return;

    // Картаи номзад маҳз объекти ВОҚЕИИ ҷавобро нишон медиҳад...
    const card = authedPage.getByTestId(`crm-match-unit-${top.unit.id}`);
    await expect(card).toBeVisible();
    await expect(card).toContainText(top.unit.number);
    // ...ва хол низ намоён аст — вагарна рӯйхат «танҳо объектҳо» мешуд ва
    // маънои «интихоб» гум мегашт. Хол дар аломати худи карта аст, бинобар ин
    // муқоиса ба форматкунии рақам вобаста нест.
    await expect(card).toHaveAttribute("data-score", String(top.score));
    await expectNoErrorState(authedPage);
  });

  test("creates a unit interest straight from the matching result", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createQualifiedLead();
    const matched = await openMatching(authedPage, lead.id);
    const candidate = matched.results.find((row) => row.can_create_interest);
    expect(candidate, "ҳадди аққал як объект бояд иҷозати сохтани таваҷҷуҳ дошта бошад").toBeTruthy();
    if (candidate === undefined) return;

    const card = authedPage.getByTestId(`crm-match-unit-${candidate.unit.id}`);
    await expect(card).toBeVisible();

    // Тугмаи карта диалогро мекушояд — сохтан ҳеҷ гоҳ «як пахш» нест.
    await card.getByTestId("crm-action-create-interest").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    const created = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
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

    // Панели таваҷҷуҳҳо дар ҳамон экрани интихоби объект аст (`UnitInterestPanel`).
    await openMatching(authedPage, lead.id);
    const row = authedPage.getByTestId(`crm-interest-${second.id}`);
    await expect(row).toBeVisible();

    // Коди амал ҳамонест, ки `allowed-actions` медиҳад — `make_primary` бо
    // зерхат, на бо дефис.
    await row.getByTestId("crm-action-make_primary").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    const promoted = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/unit-interests/${second.id}/make-primary/`
    );
    expect(promoted.status, promoted.body).toBe(200);

    // Инварианти домен: маҳз ЯК объекти асосӣ дар як deal.
    const after = await crmApi.interests({ opportunity: deal.id, page_size: 10 });
    const primaries = after.results.filter((row_) => row_.is_primary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0]?.id).toBe(second.id);

    // Ва таваҷҷуҳи пештара ошкоро аз мақоми асосӣ бароварда шуд.
    const demoted = after.results.find((row_) => row_.id === first.id);
    expect(demoted?.is_primary).toBe(false);

    // *** `Opportunity.primary_unit` МАЙДОНИ ДИГАР АСТ ***
    // Онро танҳо `convert_lead` мегузорад (`services_leads`), ва
    // `make-primary` ба он ДАСТ НАМЕЗАНАД. Ин қасдан аст: `primary_unit`-и deal
    // қарори конверсия аст, `is_primary`-и таваҷҷуҳ бошад интихоби ҶОРИИ агент.
    // Spec-и қаблӣ ҳардуро як мешумурд ва `null`-и дурустро ҳамчун камбудӣ
    // мехонд. Ин ҷо маҳз ҳамон ҷудоӣ сабт мешавад.
    const storedDeal = await crmApi.opportunity(deal.id);
    expect(storedDeal.primary_unit).toBe(deal.primary_unit);
  });

  test("rejects an interest for a unit that is already the deal interest", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createQualifiedLead();
    const deal = await crmApi.convertLead(lead.id, lead.row_version, {
      title: "E2E: таваҷҷуҳи такрорӣ",
    });
    const matched = await openMatching(authedPage, lead.id);
    const candidate = matched.results.find((row) => row.can_create_interest);
    expect(candidate, "ҳадди аққал як номзад бояд озод бошад").toBeTruthy();
    if (candidate === undefined) return;

    // *** ЧАРО ТАВАҶҶУҲИ ТАЙЁР БЕ `lead` СОХТА МЕШАВАД ***
    // `can_create_interest` аз рӯи таваҷҷуҳҳои ҲАМИН lead ҳисоб мешавад
    // (`_units_with_active_interest(company, lead, ...)`), бинобар ин таваҷҷуҳи
    // ба lead басташуда тугмаро ХОМӮШ мекунад ва ихтилофи deal ҳеҷ гоҳ рух
    // намедод. Қоидаи дубликат бошад ба DEAL баста аст
    // (`uq_unit_interest_opp_unit`). Ҳолати ВОҚЕӢ маҳз ҳамин аст: сатр аллакай
    // дар deal ҳаст (ҳамкори дигар онро сохт), вале аз ҷустуҷӯи ҳамин lead
    // намоён нест — ва маҳз ин ҷо корбар бояд паёми фаҳмо гирад, на «хато».
    await crmApi.createInterest({
      contact: lead.contact,
      unit: candidate.unit.id,
      opportunity: deal.id,
      note: "e2e: аввалин",
    });

    // *** КАФОЛАТИ ВОҚЕИИ МАҲСУЛОТ ***
    // Экран дубликатро УМУМАН пешниҳод намекунад: сервер дар худи ҷавоби
    // мутобиқат `can_create_interest=false` медиҳад, зеро барои ин объект дар
    // доираи ҳамин lead/deal аллакай таваҷҷуҳи фаъол ҳаст
    // (`_units_with_active_interest` ҳам `lead`-ро ва ҳам `opportunity__lead`-ро
    // мебинад). Тугма ғайрифаъол мемонад ва сабабро дар `title` мегӯяд — ин аз
    // «пахш кун ва 409 бигир» беҳтар аст. Spec-и қаблӣ маҳз ҳамон 409-и аз UI
    // ДАСТНОРАСРО интизор буд ва абадан дар интизори тугмаи фаъол мемонд.
    await openMatching(authedPage, lead.id);
    const card = authedPage.getByTestId(`crm-match-unit-${candidate.unit.id}`);
    await expect(card).toBeVisible();
    const addButton = card.getByTestId("crm-action-create-interest");
    await expect(addButton).toBeDisabled();
    await expect(addButton).toHaveAttribute(
      "title",
      tg("crm.matching.action.addInterestBlocked")
    );

    // Ва ҳимоя ДУҚАБАТА аст: клиенти кӯҳна, ки ба ҳар ҳол дархост мефиристад,
    // аз сервер маҳз ҳамон коди доменро мегирад — ҳамонеро, ки барояш дар
    // `crm.errors.*` матни тайёр ҳаст.
    const duplicate = await crmApi.raw("POST", "/api/v1/crm/unit-interests/", {
      contact: lead.contact,
      unit: candidate.unit.id,
      opportunity: deal.id,
      interest_level: "interested",
    });
    expect(duplicate.status, duplicate.text).toBe(409);
    expect(CrmApi.errorCode(duplicate)).toBe("duplicate_unit_interest");
    expect(TG_CRM.duplicateUnitInterest).not.toBe("");
  });
});
