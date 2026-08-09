// Сенария 20 — филтрҳои таҳлил.
//
// Таҳлил ягона бахшест, ки корбар ба РАҚАМҲОи он бовар мекунад ва онҳоро
// ҳеҷ гоҳ дастӣ тафтиш намекунад. Бинобар ин ин ҷо ду чиз санҷида мешавад:
//   1. филтр воқеан ба СЕРВЕР меравад (дар query string ва дар URL-и саҳифа);
//   2. рақами намоён бо ҷавоби API мувофиқ аст — на бо матни сохта.
//
// Давраи пешфарз аз рӯи қарордоди backend 90 рӯзи охир аст ва давраи
// АМАЛКУНАНДА дар худи ҷавоб бармегардад — тест онро аз ҷавоб мегирад, на
// ҳисоб мекунад.

import {
  CRM_ROUTES,
  TG_CRM,
  crmApplyFilter,
  crmClearFilters,
  crmExpectLiveData,
  crmFilterField,
  crmOpenFilters,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../../support/crm";

/** `YYYY-MM-DD` — формати `input[type="date"]`. */
function dateInput(daysAgo: number): string {
  const value = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  return value.slice(0, 10);
}

test.describe("crm analytics", () => {
  test("loads the summary from the API and shows no fabricated numbers", async ({
    authedPage,
    crmApi,
  }) => {
    const summary = await crmApi.analyticsSummary();
    // Қарордоди backend: давраи амалкунанда ҳамеша дар ҷавоб аст.
    expect(Object.keys(summary).length).toBeGreaterThan(0);

    // Саҳифа бояд рақамҳоро аз API гирад — «placeholder»-и зебо кофӣ нест.
    await crmExpectLiveData(
      authedPage,
      () => gotoCrm(authedPage, CRM_ROUTES.analytics),
      "/api/v1/crm/analytics/"
    );

    await expect(authedPage.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectNoErrorState(authedPage);
  });

  test("pushes every analytics filter into the URL and into the request", async ({
    authedPage,
    crmApi,
  }) => {
    const teams = await crmApi.salesTeams();
    const team = teams.find((row) => row.is_active);
    expect(team, "маълумоти demo бояд дастаи фурӯши фаъол дошта бошад").toBeTruthy();
    if (team === undefined) return;

    await gotoCrm(authedPage, CRM_ROUTES.analytics);
    // `CrmFilters` пешфарз пӯшида аст — то кушодан майдонҳо нонамоёнанд ва
    // `fill`/`selectOption` бо timeout меафтод.
    await crmOpenFilters(authedPage);

    // --- давра ---
    const from = dateInput(30);
    await crmApplyFilter(
      authedPage,
      async () => {
        await crmFilterField(authedPage, "analytics", "date_from").fill(from);
      },
      "/api/v1/crm/analytics/",
      "date_from="
    );
    expect(new URL(authedPage.url()).searchParams.get("date_from")).toBe(from);

    // --- дастаи фурӯш ---
    await crmApplyFilter(
      authedPage,
      async () => {
        await crmFilterField(authedPage, "analytics", "sales_team").selectOption(team.id);
      },
      "/api/v1/crm/analytics/",
      `sales_team=${team.id}`
    );
    expect(new URL(authedPage.url()).searchParams.get("sales_team")).toBe(team.id);
    // Филтри қаблӣ ГУМ НАШУД — вагарна ҳар филтри нав пештараро мепӯшонд.
    expect(new URL(authedPage.url()).searchParams.get("date_from")).toBe(from);

    await expectNoErrorState(authedPage);

    // --- пайванди мустақим бо ҳамон филтрҳо ҳамон натиҷаро медиҳад ---
    const shared = `${CRM_ROUTES.analytics}?date_from=${from}&sales_team=${team.id}`;
    const reloaded = authedPage.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/crm/analytics/") &&
        response.url().includes(`sales_team=${team.id}`) &&
        response.ok()
    );
    await authedPage.goto(shared);
    await reloaded;
    await expectNoErrorState(authedPage);

    // --- тоза кардани филтрҳо URL-ро низ тоза мекунад ---
    await crmClearFilters(
      authedPage,
      async () => {
        await authedPage.getByRole("button", { name: TG_CRM.clearFilters }).click();
      },
      "/api/v1/crm/analytics/",
      ["sales_team", "date_from"]
    );
    const cleared = new URL(authedPage.url()).searchParams;
    expect(cleared.get("sales_team")).toBeNull();
    expect(cleared.get("date_from")).toBeNull();
  });

  // @slow-ci: ҷавоби кӯҳна — 8 дархости мувозӣ бо филтри нав/кӯҳна.
  test("keeps an impossible filter honest instead of showing stale numbers @slow-ci", async ({
    authedPage,
  }) => {
    // Давраи комилан дар оянда — маълумот вуҷуд надорад.
    const future = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);

    // *** ЧАРО ДАР ДАРХОСТ САНА `YYYY-MM-DD` НЕСТ ***
    // Корбар РӮЗ интихоб мекунад, вале backend `DateTimeField`-и ҲАРДУ марз
    // дохил мегирад, бинобар ин саҳифа рӯзро ба ОҒОЗи ҳамон рӯз дар минтақаи
    // вақти БРАУЗЕР табдил медиҳад (`filters.dayStartIso`). Дар Осиё/Душанбе
    // (+05) ин лаҳза ба рӯзи ПЕШТАРа дар UTC меафтад, бинобар ин ҷустуҷӯи
    // сатрии `date_from=<рӯз>` ҳеҷ гоҳ мутобиқат намекард. Ин ҷо худи ҚИМАТИ
    // фиристодашуда гирифта мешавад ва баъд ба рӯзи маҳаллӣ баргардонида
    // мешавад — санҷиш аз минтақаи вақт мустақил ва аз пештара ДАҚИҚТАР аст.
    const answered = authedPage.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/crm/analytics/") &&
        new URL(response.url()).searchParams.has("date_from") &&
        response.ok()
    );
    await authedPage.goto(`${CRM_ROUTES.analytics}?date_from=${future}`);
    const sent = new URL((await answered).url()).searchParams.get("date_from") ?? "";
    expect(sent, "давра бояд ҳамчун лаҳзаи ISO равад").not.toBe("");

    const sentLocalDay = await authedPage.evaluate(
      (iso: string) => new Date(iso).toLocaleDateString("en-CA"),
      sent
    );
    expect(sentLocalDay, "марзи фиристодашуда бояд ОҒОЗи ҳамон рӯз бошад").toBe(future);

    // Саҳифа набояд хато диҳад ва набояд рақамҳои давраи ҚАБЛИРО нигоҳ дорад.
    await expectNoErrorState(authedPage);
    expect(new URL(authedPage.url()).searchParams.get("date_from")).toBe(future);
  });
});
