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
  crmOpenFilters,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
  tg,
  tgTimelineEvent,
} from "../../support/crm";

/**
 * Матни тарҷумашудаи рӯйдодҳо — АЗ ХУДИ i18n, аз рӯи `event_type`-и backend.
 *
 * Маҳз ҳамин ҷуфтшавӣ («коди backend -> калиди i18n») он чизест, ки тест
 * месанҷад: агар барои коде матн набошад, `tgTimelineEvent` фавран хато медиҳад
 * ва камбудӣ ҳамчун камбудии ЛУҒАТ дида мешавад, на ҳамчун «унсур ёфт нашуд».
 */
const EVENT_TG = {
  contactCreated: tgTimelineEvent("contact.created"),
  leadCreated: tgTimelineEvent("lead.created"),
  leadAssigned: tgTimelineEvent("lead.assigned"),
  leadQualified: tgTimelineEvent("lead.qualified"),
  leadConverted: tgTimelineEvent("lead.converted"),
  dealCreated: tgTimelineEvent("opportunity.created"),
} as const;

/**
 * Хронология вкладкаи ҶУДОГОНА аст, на қисми саҳифаи тафсилот.
 *
 * `LeadShell`/`ContactShell` танҳо истиноди «Хронология»-ро нишон медиҳанд, ва
 * `CrmTimeline` маҳз дар маршрути `/timeline` render мешавад. Spec-и қаблӣ
 * лентаро дар решаи тафсилот меҷуст ва ҳамеша меафтод.
 */
const timelineOfLead = (leadId: string): string => `${CRM_ROUTES.leads}/${leadId}/timeline`;
const timelineOfContact = (contactId: string): string =>
  `${CRM_ROUTES.contacts}/${contactId}/timeline`;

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

    await gotoCrm(authedPage, timelineOfLead(lead.id));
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

    await gotoCrm(authedPage, timelineOfContact(contact.id));
    const feed = authedPage.getByRole("region", { name: TG_CRM.timelineTitle }).first();
    await expect(feed).toBeVisible();
    await expect(feed.getByText(EVENT_TG.leadCreated).first()).toBeVisible();

    // Панели филтрҳо `<details>`-и ПӮШИДА аст: майдонҳо дар DOM ҳастанд, вале
    // то кушодан нонамоён мемонанд ва ҳар `selectOption` бо timeout меафтад.
    await crmOpenFilters(authedPage);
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

    await gotoCrm(authedPage, timelineOfContact(contact.id));
    const feed = authedPage.getByRole("region", { name: TG_CRM.timelineTitle }).first();
    await expect(feed).toBeVisible();

    // Ё рӯйдоди «Тамос сохта шуд», ё ҳолати ошкорои «рӯйдод нест» — вале ҳеҷ
    // гоҳ ҷои холии бемаънӣ. Матни холӣ аз ДОМЕН меояд: саҳифаи контакт ба
    // `CrmTimeline` `emptyTitle={t("crm.contacts.timeline.empty")}` медиҳад ва
    // фолбэки умумии `crm.timeline.empty` дар ин ҷо ҳеҷ гоҳ дида намешавад.
    const created = feed.getByText(EVENT_TG.contactCreated);
    const empty = feed.getByText(tg("crm.contacts.timeline.empty"));
    await expect(created.or(empty).first()).toBeVisible();
  });
});
