// Сенария 15 — сохтан ва анҷом додани фаъолият.
//
// Фаъолият ҳамеша аз ҳолати `planned` сар мешавад: `status` ва `outcome` дар
// payload-и сохтан УМУМАН нестанд (`ActivityCreateSerializer`), вагарна касе
// метавонист фаъолияти «аллакай иҷрошуда»-ро як зарба созад. Тест маҳз ҳамин
// қарордодро месанҷад: сохтан -> `planned`, анҷом -> `completed` бо натиҷаи
// ҳатмӣ.

import {
  CRM_ROUTES,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmMutation,
  crmMutationOk,
  crmPickReference,
  crmTable,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  isoInHours,
  test,
  tg,
} from "../../support/crm";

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

    // *** ЧАРО САҲИФАИ РӮЙХАТ, НА `/activities/new` ***
    // Дар CRM фаъолият ва намоиш маршрути «сохтан»-и алоҳида НАДОРАНД ва ин
    // қарори қасдонаи маҳсулот аст: агент онҳоро аз ҷараёни кори худ месозад
    // (рӯйхат, тақвим, саҳифаи тамос), на бо тарк кардани контекст. Барои ҳамин
    // сохтан диалоги ҳамон саҳифа аст. Spec-и қаблӣ ба `/activities/new` мерафт,
    // ки маршрути `[activityId]`-ро мутобиқат мекард ва ҳамеша «Ёфт нашуд»
    // медод — яъне тест ҳеҷ гоҳ формаро намедид.
    await gotoCrm(authedPage, CRM_ROUTES.activities);
    await authedPage.getByRole("button", { name: tg("crm.activities.action.create") }).click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    await crmField(authedPage, "activity", "activity_type").selectOption(callType.id);
    await crmPickReference(authedPage, "crm-activity-contact", {
      search: contact.last_name,
      optionId: contact.id,
    });
    await crmField(authedPage, "activity", "subject").fill(subject);
    await crmField(authedPage, "activity", "scheduled_start").fill(
      isoInHours(24).slice(0, 16)
    );
    await crmField(authedPage, "activity", "scheduled_end").fill(isoInHours(25).slice(0, 16));

    await crmMutationOk(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      "/api/v1/crm/activities/"
    );

    // Диалог сатрро месозад ва рӯйхатро нав мекунад — ID-и он аз худи backend
    // гирифта мешавад, на аз суроға.
    const listed = await crmApi.activities({ search: subject, page_size: 5 });
    const row = listed.results.find((item) => item.subject === subject);
    expect(row, "фаъолияти сохташуда бояд дар backend бошад").toBeTruthy();
    if (row === undefined) return;
    const created = row.id;
    crmApi.trackActivity(created);

    await gotoCrm(authedPage, `${CRM_ROUTES.activities}/${created}`);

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
    //
    // Матн МАҲЗ варианти «филтр ҳеҷ чиз нагузошт» аст, на «ҳанӯз маълумот нест»:
    // саҳифаи фаъолиятҳо ин ду ҳолатро ҷудо мекунад
    // (`crm.activities.empty.filteredTitle` дар назди `.empty.title`), вагарна
    // корбар филтри фаъолро намедид ва фикр мекард маълумот гум шудааст.
    await authedPage.goto(`${CRM_ROUTES.activities}?status=cancelled&search=E2E-НЕСТ-ҲЕҶ-ГОҲ`);
    await expect(
      authedPage.getByText(tg("crm.activities.empty.filteredTitle"))
    ).toBeVisible();
  });
});
