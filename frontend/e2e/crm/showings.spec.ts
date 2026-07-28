// Сенария 16 — таъин, тасдиқ ва анҷоми намоиши объект.
//
// Занҷири ҳолат: `scheduled` -> `confirmed` -> `completed`. Ҳеҷ як қадам дар
// frontend ҳисоб карда намешавад — ҳар қадам ПЕШ аз пахши тугма аз
// `GET /crm/showings/{id}/allowed-actions/` тасдиқ мешавад, то ҳангоми тағйири
// матритсаи backend тест ихтилофи ҚАРОРДОДро нишон диҳад, на «тугма нест»-ро.

import {
  CRM_ROUTES,
  DEMO,
  TG_CRM,
  UUID_TAIL,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmFormReady,
  crmMutation,
  crmSaveAndOpen,
  crmTable,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  isoInHours,
  test,
} from "../support/crm";

const SHOWING_DETAIL = new RegExp(`${CRM_ROUTES.showings}${UUID_TAIL.source}`);

/** `datetime-local` формати `YYYY-MM-DDTHH:mm` мехоҳад, на ISO-и пурра. */
function localInput(iso: string): string {
  return iso.slice(0, 16);
}

test.describe("crm showings", () => {
  test("schedules, confirms and completes a showing", async ({ authedPage, crmApi }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Намоиш") });
    const unit = await crmApi.availableUnit(3);

    const start = isoInHours(48);
    const end = isoInHours(49);

    await gotoCrm(authedPage, `${CRM_ROUTES.showings}/new`);
    await crmFormReady(authedPage);

    await crmField(authedPage, "showing", "contact").selectOption(contact.id);
    await crmField(authedPage, "showing", "unit").selectOption(unit.id);
    await crmField(authedPage, "showing", "scheduled_start").fill(localInput(start));
    await crmField(authedPage, "showing", "scheduled_end").fill(localInput(end));
    await crmField(authedPage, "showing", "meeting_location").fill("Дафтари фурӯш, E2E");

    const created = await crmSaveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/showings/",
      SHOWING_DETAIL
    );
    crmApi.trackShowing(created);

    // Намоиши нав ҳамеша `scheduled` аст: `status` дар payload-и сохтан нест.
    let stored = await crmApi.showing(created);
    expect(stored.status).toBe("scheduled");
    expect(stored.contact).toBe(contact.id);
    expect(stored.unit).toBe(unit.id);
    await expect(authedPage.getByText(unit.number).first()).toBeVisible();

    // --- тасдиқ ---
    await crmAction(authedPage, "confirm").click();
    const confirmed = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/showings/${created}/confirm/`
    );
    expect(confirmed.status, confirmed.body).toBe(200);
    stored = await crmApi.showing(created);
    expect(stored.status).toBe("confirmed");

    // --- анҷом ---
    await crmAction(authedPage, "complete").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    await crmField(authedPage, "showing", "outcome").fill(
      "Муштарӣ объектро дид ва ба банд омода аст"
    );
    const completed = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/showings/${created}/complete/`
    );
    expect(completed.status, completed.body).toBe(200);

    stored = await crmApi.showing(created);
    expect(stored.status).toBe("completed");
    expect(stored.row_version).toBeGreaterThan(1);

    // Ҳолати ниҳоӣ: тасдиқ ва анҷом дигар пешниҳод намешаванд.
    await expect(crmAction(authedPage, "confirm")).toHaveCount(0);
    await expect(crmAction(authedPage, "complete")).toHaveCount(0);
  });

  test("warns about a schedule conflict instead of silently double-booking", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Бархӯрд") });
    const unit = await crmApi.availableUnit(4);
    const agentId = await crmApi.firstMemberUserId();

    const start = isoInHours(72);
    const end = isoInHours(73);
    await crmApi.createShowing({
      contact: contact.id,
      unit: unit.id,
      assigned_agent: agentId,
      scheduled_start: start,
      scheduled_end: end,
      agent_comment: "e2e: намоиши аввал",
    });

    // Ҳамон агент, ҳамон вақт — backend бояд ин ҳолатро ошкор кунад.
    await gotoCrm(authedPage, `${CRM_ROUTES.showings}/new`);
    await crmFormReady(authedPage);
    await crmField(authedPage, "showing", "contact").selectOption(contact.id);
    await crmField(authedPage, "showing", "unit").selectOption(unit.id);
    await crmField(authedPage, "showing", "assigned_agent").selectOption(agentId);
    await crmField(authedPage, "showing", "scheduled_start").fill(localInput(start));
    await crmField(authedPage, "showing", "scheduled_end").fill(localInput(end));

    const second = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/showings/"
    );

    // Backend бархӯрдро ё ҳамчун ОГОҲӢ (201 + `warnings`) ё ҳамчун хатои сахт
    // (409, вақте `strict`) бармегардонад. Ҳарду ҳолат бояд БА КОРБАР дида
    // шаванд — саҳифаи хомӯш ин ҷо камбудист.
    expect([201, 409]).toContain(second.status);

    if (second.status === 409) {
      // Реҷаи сахт: намоиш сохта НАШУД ва саҳифа сабабро ошкоро мегӯяд.
      await expect(authedPage.getByRole("alert").first()).toBeVisible();
      expect(new URL(authedPage.url()).pathname).toBe(`${CRM_ROUTES.showings}/new`);
      return;
    }

    // Реҷаи огоҳӣ: намоиш сохта шуд, вале корбар бояд огоҳ шавад.
    await authedPage.waitForURL(SHOWING_DETAIL);
    const created = new URL(authedPage.url()).pathname.split("/").pop() ?? "";
    expect(created).not.toBe("");
    crmApi.trackShowing(created);
    // Огоҳии бархӯрд (`agent_schedule_overlap`) дар `warnings[]`-и ҷавоб меояд
    // бо матни ТАЙЁРи сервер — маҳз он ба корбар нишон дода мешавад.
    expect(second.body).toContain("agent_schedule_overlap");
    await expect(
      authedPage.getByText("Агент дар ин фосилаи вақт намоиши дигар дорад.")
    ).toBeVisible();
  });

  test("lists demo showings with dictionary labels instead of raw codes", async ({
    authedPage,
    crmApi,
  }) => {
    const showings = await crmApi.showings({ page_size: 5, ordering: "-scheduled_start" });
    expect(showings.count, "маълумоти demo бояд намоиш дошта бошад").toBeGreaterThan(0);

    await gotoCrm(authedPage, CRM_ROUTES.showings);
    await expect(crmTable(authedPage)).toBeVisible();
    await expectNoErrorState(authedPage);

    // Ҳолати намоиш ҳеҷ гоҳ ҳамчун коди хом набояд дида шавад.
    for (const raw of ["scheduled", "confirmed", "completed", "no_show"]) {
      await expect(authedPage.getByText(raw, { exact: true })).toHaveCount(0);
    }

    // Маркери устувори sid дар маълумот ҳаст — ин исботи маълумоти детерминистӣ.
    const demo = await crmApi.showings({ search: DEMO.showing, page_size: 5 });
    expect(demo.count).toBeGreaterThan(0);
  });
});
