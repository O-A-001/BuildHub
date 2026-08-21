// §29 — marra: сохтани marra ва расидан ба он (ивази ҳолат).
//
// Ҳолати marra ТАНҲО тавассути `change-status/` иваз мешавад ва матритсаи
// гузариш аз service меояд (`allowed_transitions`) — UI ҳеҷ гоҳ онро ҳисоб
// намекунад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction milestones", () => {
  test("creates a critical milestone and reaches it", async ({ constructionApi, authedPage }) => {
    const projectId = await constructionApi.projectId();
    await constructionApi.ensureSchedule(projectId);

    const milestone = await constructionApi.createMilestone(projectId);
    expect(milestone.is_critical).toBe(true);
    expect(milestone.allowed_transitions.length).toBeGreaterThan(0);

    // Ҳадафи гузариш аз ХУДИ рӯйхати иҷозатдодашуда гирифта мешавад.
    const target = milestone.allowed_transitions[0];
    expect(target).toBeTruthy();
    if (target === undefined) return;
    const moved = await constructionApi.changeMilestoneStatus(projectId, milestone, target);
    expect(moved.status).toBe(target);
    expect(moved.row_version).toBeGreaterThan(milestone.row_version);

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.milestones(projectId));
    await expect(constructionHeading(authedPage).first()).toBeVisible();

    /*
      *** ЧАРО ФИЛТРИ «КАЛИДӢ» ГУЗОШТА МЕШАВАД ***

      Ин ҷо рост дар рӯйхати пурра ҷустуҷӯ мешуд ва тест дар ду иҷрои пурраи
      пайдарпай меафтод: «element(s) not found» барои коде, ки API маҳз ҳозир
      сохт ва `201` дод.

      Сабаб ҷамъшавии маълумот аст, на камбудии маҳсул: ҳар иҷрои ин тест як
      марра месозад ва ҳеҷ гоҳ намебарад. Дар лаҳзаи ченкунӣ як лоиҳаи demo
      **28** марра дошт, ва тартиб `["project", "planned_date", "name"]` аст —
      яъне ҷои сатри нав аз санаи он вобаста аст, на аз вақти сохт. Саҳифаи
      аввал онро дигар намегирифт.

      Худи саҳифа филтри серверии `is_critical` дорад (ниг. сарлавҳаи он) ва
      марраи сохташуда ҚАСДАН критикист — ҳамон assertion-и сатри аввали ин
      тест. Пас филтр ҳам ҷустуҷӯро детерминистӣ мекунад, ҳам роҳи ВОҚЕИИ
      корбарро такрор мекунад.
    */
    // Панели филтрҳо `<details>`-и ПӮШИДА аст (`ConstructionFilters`), пас
    // аввал ҳамон тавре кушода мешавад, ки корбар мекунад.
    const filters = authedPage.locator("details").filter({ has: authedPage.locator("#milestone-filter-critical") });
    await filters.locator("summary").click();
    await expect(authedPage.locator("#milestone-filter-critical")).toBeVisible();
    await authedPage.locator("#milestone-filter-critical").selectOption("true");
    await expect(authedPage.getByText(milestone.code, { exact: false }).first()).toBeVisible();
  });
});
