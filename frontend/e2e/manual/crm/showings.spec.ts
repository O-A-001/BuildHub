// Сенария 16 — таъин, тасдиқ ва анҷоми намоиши объект.
//
// Занҷири ҳолат: `scheduled` -> `confirmed` -> `completed`. Ҳеҷ як қадам дар
// frontend ҳисоб карда намешавад — ҳар қадам ПЕШ аз пахши тугма аз
// `GET /crm/showings/{id}/allowed-actions/` тасдиқ мешавад, то ҳангоми тағйири
// матритсаи backend тест ихтилофи ҚАРОРДОДро нишон диҳад, на «тугма нест»-ро.

import type { Page } from "@playwright/test";
import {
  CRM_ROUTES,
  DEMO,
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

/**
 * ISO-и UTC -> қимати `datetime-local` дар минтақаи вақти БРАУЗЕР.
 *
 * *** ЧАРО ҲИСОБ ДАР ХУДИ САҲИФА ***
 * `<input type="datetime-local">` қиматро ҳамчун вақти МАҲАЛЛӢ мефаҳмад ва
 * форма онро маҳз бо минтақаи вақти браузер ба ISO бармегардонад. Варианти
 * қаблӣ танҳо 16 аломати аввали ISO-и UTC-ро мебурид, яъне соати UTC-ро ҳамчун
 * соати маҳаллӣ мегузошт: дар `Asia/Dushanbe` (ниг. `playwright.config.ts`) ин
 * ҳар намоишро 5 СОАТ ақиб мебурд. Барои сенарияи БАРХӮРД ин марговар буд —
 * ду намоише, ки бояд ба ҳам мерасиданд, дар ду фосилаи комилан ҷудо меафтоданд
 * ва сервер ҳақ ба ҷониб буд, ки огоҳӣ надод; тест танҳо аз ҳисоби сатрҳои
 * тасодуфии иҷроҳои қаблӣ гоҳ-гоҳ сабз мешуд.
 *
 * Ҳисоб дар худи саҳифа мешавад, то минтақаи вақт аз ҶОИ ВОҚЕИИ он гирифта
 * шавад — на дар spec такрор карда шавад ва на аз минтақаи Node вобаста бошад.
 */
function localInput(page: Page, iso: string): Promise<string> {
  return page.evaluate((value: string) => {
    const pad = (part: number): string => String(part).padStart(2, "0");
    const at = new Date(value);
    return (
      `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` +
      `T${pad(at.getHours())}:${pad(at.getMinutes())}`
    );
  }, iso);
}

test.describe("crm showings", () => {
  test("schedules, confirms and completes a showing", async ({ authedPage, crmApi }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Намоиш") });
    const unit = await crmApi.availableUnit(3);

    const start = isoInHours(48);
    const end = isoInHours(49);

    // Намоиш — мисли фаъолият — маршрути «сохтан»-и алоҳида НАДОРАД: он аз
    // саҳифаи рӯйхат (ё аз экрани интихоби объект) ҳамчун ДИАЛОГ сохта мешавад,
    // то агент контекстро гум накунад. Ниг. шарҳи муфассал дар `activities.spec`.
    await gotoCrm(authedPage, CRM_ROUTES.showings);
    await authedPage.getByRole("button", { name: tg("crm.showings.action.create") }).click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();

    await crmPickReference(authedPage, "crm-showing-contact", {
      search: contact.last_name,
      optionId: contact.id,
    });
    await crmPickReference(authedPage, "crm-showing-unit", {
      search: unit.number,
      optionId: unit.id,
    });
    await crmField(authedPage, "showing", "scheduled_start").fill(
      await localInput(authedPage, start)
    );
    await crmField(authedPage, "showing", "scheduled_end").fill(
      await localInput(authedPage, end)
    );
    await crmField(authedPage, "showing", "meeting_location").fill("Дафтари фурӯш, E2E");

    await crmMutationOk(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      "/api/v1/crm/showings/"
    );

    const listed = await crmApi.showings({ unit: unit.id, page_size: 5 });
    const row = listed.results.find((item) => item.contact === contact.id);
    expect(row, "намоиши сохташуда бояд дар backend бошад").toBeTruthy();
    if (row === undefined) return;
    const created = row.id;
    crmApi.trackShowing(created);

    await gotoCrm(authedPage, `${CRM_ROUTES.showings}/${created}`);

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
    await gotoCrm(authedPage, CRM_ROUTES.showings);
    await authedPage.getByRole("button", { name: tg("crm.showings.action.create") }).click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    await crmPickReference(authedPage, "crm-showing-contact", {
      search: contact.last_name,
      optionId: contact.id,
    });
    await crmPickReference(authedPage, "crm-showing-unit", {
      search: unit.number,
      optionId: unit.id,
    });
    await crmField(authedPage, "showing", "assigned_agent").selectOption(agentId);
    await crmField(authedPage, "showing", "scheduled_start").fill(
      await localInput(authedPage, start)
    );
    await crmField(authedPage, "showing", "scheduled_end").fill(
      await localInput(authedPage, end)
    );

    const second = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      "/api/v1/crm/showings/"
    );

    // Backend бархӯрдро ё ҳамчун ОГОҲӢ (201 + `warnings`) ё ҳамчун хатои сахт
    // (409, вақте `strict`) бармегардонад. Ҳарду ҳолат бояд БА КОРБАР дида
    // шаванд — саҳифаи хомӯш ин ҷо камбудист.
    expect([201, 409]).toContain(second.status);

    if (second.status === 409) {
      // Реҷаи сахт: намоиш сохта НАШУД ва диалог сабабро ошкоро мегӯяд.
      await expect(authedPage.getByRole("alert").first()).toBeVisible();
      expect(new URL(authedPage.url()).pathname).toBe(CRM_ROUTES.showings);
      return;
    }

    // Реҷаи огоҳӣ: намоиш сохта шуд, вале корбар бояд огоҳ шавад.
    const conflicting = await crmApi.showings({ unit: unit.id, page_size: 10 });
    for (const item of conflicting.results) crmApi.trackShowing(item.id);
    // Огоҳии бархӯрд (`agent_schedule_overlap`) дар `warnings[]`-и ҷавоб меояд
    // бо матни ТАЙЁРи сервер — маҳз он ба корбар нишон дода мешавад.
    expect(second.body).toContain("agent_schedule_overlap");
    // Матни намоён аз i18n меояд, на аз `message`-и сервер: `showingWarningText`
    // аввал калиди `crm.showings.warning.<code>`-ро месанҷад ва танҳо ҳангоми
    // коди НОМАЪЛУМ ба матни хоми backend бармегардад.
    await expect(
      authedPage.getByText(tg("crm.showings.warning.agent_schedule_overlap"))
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
