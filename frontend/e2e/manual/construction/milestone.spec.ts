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
  tg,
} from "../../support/construction";

test.describe("construction milestones", () => {
  test("creates a critical milestone and reaches it", async ({ constructionApi, authedPage }) => {
    const projectId = await constructionApi.projectId();
    await constructionApi.ensureSchedule(projectId);

    const milestone = await constructionApi.createMilestone(projectId);
    expect(milestone.is_critical).toBe(true);
    expect(milestone.allowed_transitions.length).toBeGreaterThan(0);

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.milestones(projectId));
    await expect(constructionHeading(authedPage).first()).toBeVisible();

    /*
      *** ЧАРО ФИЛТРИ ҲОЛАТ, ВА ЧАРО ДУ КӮШИШИ ПЕШИН ХАТО БУДАНД ***

      Ин тест дар иҷроҳои пурра НОУСТУВОР буд: «element(s) not found» барои
      коде, ки API маҳз ҳозир бо `201` сохт. Сабаб ҷамъшавии маълумоти худи
      маҷмӯа аст — ҳар иҷро як марра месозад ва ҳеҷ гоҳ намебарад.

      Кӯшиши 1 — филтри `is_critical`. Ченкунӣ онро РАД кард: аз 46 марра
      ҲАМА 46-тояш критикианд, зеро маҳз ҳамин тест онҳоро месозад.

      Кӯшиши 2 — гузаштан аз саҳифаҳо. Он ҳам нарасид: тартиб
      `["project", "planned_date", "name"]` аст ва фабрика ба ҲАМА як сана
      (`+30 рӯз`) ва як ном («E2E marra») медиҳад, пас ҷои сатр дар байни
      даҳҳо сатри айнан монанд номуайян аст.

      Чизе, ки ин маррро ЯГОНА мекунад, ҳолати он аст: 46-тои дигар ҳама
      `achieved`-анд (ҳар иҷро гузаришро иҷро мекунад), ва сатри НАВ то
      гузариш ҳолати ибтидоии худро дорад. Пас экран ПЕШ аз гузариш бо
      филтри ҳамон ҳолат санҷида мешавад — рӯйхат ба як сатр меафтад.

      Гузариш пас аз ин иҷро мешавад ва натиҷаи он бо assertion-ҳои API
      баста мемонад.
    */
    const filters = authedPage
      .locator("details")
      .filter({ has: authedPage.locator("#milestone-filter-status") });
    await filters.locator("summary").click();
    await expect(authedPage.locator("#milestone-filter-status")).toBeVisible();
    await authedPage.locator("#milestone-filter-status").selectOption(milestone.status);
    await expect(
      authedPage.getByText(milestone.code, { exact: false }).first(),
      `марраи ${milestone.code} бо ҳолати «${milestone.status}» дар экран нест`
    ).toBeVisible();

    // Ҳадафи гузариш аз ХУДИ рӯйхати иҷозатдодашуда гирифта мешавад.
    const target = milestone.allowed_transitions[0];
    expect(target).toBeTruthy();
    if (target === undefined) return;
    const moved = await constructionApi.changeMilestoneStatus(projectId, milestone, target);
    expect(moved.status).toBe(target);
    expect(moved.row_version).toBeGreaterThan(milestone.row_version);
  });
});
