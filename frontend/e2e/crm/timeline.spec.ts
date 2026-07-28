// Илова ба 22 сенария — лентаи ягонаи рӯйдодҳо (timeline).
//
// Лента ягона ҷоест, ки корбар «чӣ шуд ва кӣ кард»-ро мебинад. Ду шарт:
//   1. рӯйдодҳо ВОҚЕИянд — онҳо аз амалҳои ҳамин тест сар мезананд;
//   2. `event_type` ҳеҷ гоҳ ҳамчун коди хом дида намешавад — барои ҳар код дар
//      `crm.timeline.event.*` матн ҳаст ва маҳз он render мешавад.
//
// Матнҳои интизорӣ аз namespace-и ПУРшудаи `timeline.ts` гирифта шудаанд,
// бинобар ин ин файл ба ягон namespace-и домен вобаста нест.

import {
  CRM_ROUTES,
  TG_CRM,
  crmApplyFilter,
  crmFilterField,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../support/crm";

/** Матни тарҷумашудаи рӯйдодҳо (`packages/i18n/src/crm/timeline.ts`). */
const EVENT_TG = {
  leadCreated: "Lead сохта шуд",
  leadAssigned: "Lead ба иҷрокунанда таъин шуд",
  leadQualified: "Lead тасдиқ шуд",
  leadConverted: "Lead ба deal табдил ёфт",
  dealCreated: "Deal сохта шуд",
} as const;

test.describe("crm timeline", () => {
  test("shows the real events of a lead with translated labels", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Лента") });
    const lead = await crmApi.createLead({ contact: contact.id });
    const userId = await crmApi.firstMemberUserId();

    let current = await crmApi.assignLead(lead.id, userId, lead.row_version);
    current = await crmApi.changeLeadStatus(lead.id, "contacted", current.row_version);
    current = await crmApi.changeLeadStatus(lead.id, "qualified", current.row_version);
    await crmApi.convertLead(lead.id, current.row_version, { title: e2eSuffix("Deal аз лента") });

    // Ҳақиқати сервер: рӯйдодҳо воқеан сабт шудаанд.
    const events = await crmApi.timeline({ lead: lead.id, page_size: 50 });
    expect(events.count).toBeGreaterThan(2);
    const types = events.results.map((row) => row.event_type);
    expect(types).toContain("lead.converted");

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    const feed = authedPage.getByRole("region", { name: TG_CRM.timelineTitle }).first();
    await expect(feed).toBeVisible();

    // Матни ТАРҶУМАШУДА, на коди хом.
    await expect(feed.getByText(EVENT_TG.leadConverted).first()).toBeVisible();
    await expect(feed.getByText(EVENT_TG.leadQualified).first()).toBeVisible();
    await expect(feed.getByText(EVENT_TG.leadAssigned).first()).toBeVisible();
    for (const raw of ["lead.converted", "lead.qualified", "lead.assigned"]) {
      await expect(feed.getByText(raw, { exact: true })).toHaveCount(0);
    }

    await expectNoErrorState(authedPage);
  });

  test("filters the timeline by event type through the API", async ({ authedPage, crmApi }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Филтр") });
    const lead = await crmApi.createLead({ contact: contact.id });
    const userId = await crmApi.firstMemberUserId();
    await crmApi.assignLead(lead.id, userId, lead.row_version);

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${contact.id}`);
    const feed = authedPage.getByRole("region", { name: TG_CRM.timelineTitle }).first();
    await expect(feed).toBeVisible();
    await expect(feed.getByText(EVENT_TG.leadCreated).first()).toBeVisible();

    await crmApplyFilter(
      authedPage,
      async () => {
        await crmFilterField(authedPage, "timeline", "event_type").selectOption("lead.assigned");
      },
      "/api/v1/crm/timeline/",
      "event_type=lead.assigned"
    );

    await expect(feed.getByText(EVENT_TG.leadAssigned).first()).toBeVisible();
    await expect(feed.getByText(EVENT_TG.leadCreated)).toHaveCount(0);
  });

  test("shows an explicit empty state for a contact with no events", async ({
    authedPage,
    crmApi,
  }) => {
    // Контакти тоза: ба ғайр аз худи сохтани он ҳеҷ рӯйдод нест.
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Хомӯш") });

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${contact.id}`);
    const feed = authedPage.getByRole("region", { name: TG_CRM.timelineTitle }).first();
    await expect(feed).toBeVisible();

    // Ё рӯйдоди «Тамос сохта шуд», ё ҳолати ошкорои «ҳанӯз рӯйдод нест» —
    // вале ҳеҷ гоҳ ҷои холии бемаънӣ.
    const created = feed.getByText("Тамос сохта шуд");
    const empty = feed.getByText("Ҳанӯз ҳеҷ рӯйдод нест");
    await expect(created.or(empty).first()).toBeVisible();
  });
});
