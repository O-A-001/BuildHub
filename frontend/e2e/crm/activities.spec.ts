// Сенария 15 — сохтан ва анҷом додани фаъолият.
//
// Фаъолият ҳамеша аз ҳолати `planned` сар мешавад: `status` ва `outcome` дар
// payload-и сохтан УМУМАН нестанд (`ActivityCreateSerializer`), вагарна касе
// метавонист фаъолияти «аллакай иҷрошуда»-ро як зарба созад. Тест маҳз ҳамин
// қарордодро месанҷад: сохтан -> `planned`, анҷом -> `completed` бо натиҷаи
// ҳатмӣ.

import {
  CRM_ROUTES,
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

const ACTIVITY_DETAIL = new RegExp(`${CRM_ROUTES.activities}${UUID_TAIL.source}`);

test.describe("crm activities", () => {
  test("creates a planned activity and then completes it with an outcome", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Фаъолият") });
    const types = await crmApi.activityTypes();
    const callType = types.find((row) => row.code === "call" && row.is_active) ?? types[0];
    expect(callType, "луғати навъҳои фаъолият бояд пур бошад").toBeTruthy();
    if (callType === undefined) return;

    const subject = e2eSuffix("Занги E2E");

    await gotoCrm(authedPage, `${CRM_ROUTES.activities}/new`);
    await crmFormReady(authedPage);

    await crmField(authedPage, "activity", "activity_type").selectOption(callType.id);
    await crmField(authedPage, "activity", "contact").selectOption(contact.id);
    await crmField(authedPage, "activity", "subject").fill(subject);
    await crmField(authedPage, "activity", "scheduled_start").fill(
      isoInHours(24).slice(0, 16)
    );
    await crmField(authedPage, "activity", "scheduled_end").fill(isoInHours(25).slice(0, 16));

    const created = await crmSaveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/activities/",
      ACTIVITY_DETAIL
    );
    crmApi.trackActivity(created);

    // Фаъолияти нав ҳамеша `planned` аст — ҳеҷ роҳи сохтани «иҷрошуда» нест.
    const planned = await crmApi.activity(created);
    expect(planned.status).toBe("planned");
    expect(planned.subject).toBe(subject);
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(subject);

    // --- анҷом ---
    let completeRequests = 0;
    authedPage.on("request", (request) => {
      if (request.url().includes(`/activities/${created}/complete/`)) completeRequests += 1;
    });

    await crmAction(authedPage, "complete").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    // `outcome` ҲАТМист. Талабот ин ҷо ҲАМЧУН РАФТОР санҷида мешавад, на ҳамчун
    // тарзи иҷро: тугма метавонад ғайрифаъол бошад ё хатои inline диҳад — вале
    // дархости холӣ ҲЕҶ ГОҲ набояд ба сервер равад. `force` тафтиши
    // actionability-ро мегузаронад, то тугмаи ғайрифаъол низ пахш шавад.
    await crmField(authedPage, "activity", "outcome").fill("");
    await crmDialogConfirm(authedPage).click({ force: true });
    expect(completeRequests, "натиҷаи холӣ набояд ба сервер равад").toBe(0);
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    await crmField(authedPage, "activity", "outcome").fill("Муштарӣ ҷавоб дод, вохӯрӣ таъин шуд");
    const completed = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/activities/${created}/complete/`
    );
    expect(completed.status, completed.body).toBe(200);

    const stored = await crmApi.activity(created);
    expect(stored.status).toBe("completed");
    expect(stored.row_version).toBeGreaterThan(planned.row_version);

    // Баъди анҷом сервер `complete`-ро дигар пешниҳод намекунад.
    await expect(crmAction(authedPage, "complete")).toHaveCount(0);
  });

  test("prevents a double submit of the completion dialog", async ({ authedPage, crmApi }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Дубл") });
    const types = await crmApi.activityTypes();
    const type = types[0];
    expect(type).toBeTruthy();
    if (type === undefined) return;

    const activity = await crmApi.createActivity({
      activity_type: type.id,
      contact: contact.id,
      subject: e2eSuffix("Дукарата"),
      scheduled_start: isoInHours(30),
      scheduled_end: isoInHours(31),
    });

    let posts = 0;
    authedPage.on("request", (request) => {
      if (request.url().includes(`/activities/${activity.id}/complete/`)) posts += 1;
    });

    await gotoCrm(authedPage, `${CRM_ROUTES.activities}/${activity.id}`);
    await crmAction(authedPage, "complete").click();
    await crmField(authedPage, "activity", "outcome").fill("e2e: як дархост");

    const answered = authedPage.waitForResponse((response) =>
      response.url().includes(`/activities/${activity.id}/complete/`)
    );
    // `dblclick` ду пахши пайдарпайро БЕ тафтиши миёнаравии actionability
    // мефиристад — маҳз ҳамон чизе, ки корбари бесабр мекунад.
    await crmDialogConfirm(authedPage).dblclick();
    await answered;

    expect(posts, "тугмаи тасдиқ набояд ду дархост фиристад").toBe(1);
    expect((await crmApi.activity(activity.id)).status).toBe("completed");
  });

  test("lists activities with live data and an explicit empty state", async ({
    authedPage,
    crmApi,
  }) => {
    const total = await crmApi.activities({ page_size: 1 });
    expect(total.count, "маълумоти demo бояд фаъолият дошта бошад").toBeGreaterThan(0);

    await gotoCrm(authedPage, CRM_ROUTES.activities);
    await expect(crmTable(authedPage)).toBeVisible();
    await expectNoErrorState(authedPage);

    // Ҳолати холӣ бо филтри дидаву дониста ғайриимкон санҷида мешавад.
    await authedPage.goto(`${CRM_ROUTES.activities}?status=cancelled&search=E2E-НЕСТ-ҲЕҶ-ГОҲ`);
    await expect(authedPage.getByText(TG_CRM.noResults)).toBeVisible();
  });
});
