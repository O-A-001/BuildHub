// Илова ба 22 сенария — ихтилофи версия (409 `stale_version`).
//
// ЧӢ РӮЙ МЕДИҲАД. Саҳифа сатрро бо `row_version = N` мебинад. Дар ҳамин фосила
// корбари ДИГАР (ин ҷо — дархости мустақими API) сатрро тағйир медиҳад ва
// версия ба N+1 мебарояд. Пешниҳоди кӯҳна бояд:
//   * ҲЕҶ ЧИЗРО нанависад (муҳимтарин шарт);
//   * диалоги фаҳмо диҳад, на хатои хомӯш ё «Хатои дохилӣ»;
//   * роҳи барқарорсозиро пешниҳод кунад («нав кардан»).
//
// ЧАРО МАҲЗ `assign`. Ин ягона амалест, ки бе тағйири маънои сенария версияро
// боло мебарад ва дар ҳар lead-и кушода дастрас аст (`allowed_actions`).

import {
  CRM_ROUTES,
  TG_CRM,
  crmAction,
  crmDialogConfirm,
  crmErrorCodeOf,
  crmField,
  crmMutation,
  expect,
  expectVersionConflictDialog,
  gotoCrm,
  test,
} from "../../support/crm";

test.describe("crm optimistic locking", () => {
  // @slow-ci: stale_version (409) — ихтилофи версия дар зери фишори CPU.
  test("surfaces the version-conflict dialog and writes nothing @slow-ci", async ({
    authedPage,
    crmApi,
  }) => {
    const lead = await crmApi.createLead();
    const members = await crmApi.members();
    const first = members[0];
    expect(first).toBeTruthy();
    if (first === undefined) return;

    // Саҳифа версияи ҶОРИРО мегирад.
    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}`);
    await crmAction(authedPage, "assign").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    await crmField(authedPage, "lead", "assigned_to").selectOption(first.user.id);
    await crmField(authedPage, "lead", "reason").fill("e2e: пешниҳоди кӯҳна");

    // «Корбари дигар» версияро боло мебарад.
    const bumped = await crmApi.assignLead(lead.id, first.user.id, lead.row_version);
    expect(bumped.row_version).toBeGreaterThan(lead.row_version);

    const stale = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/leads/${lead.id}/assign/`
    );
    expect(stale.status).toBe(409);
    expect(crmErrorCodeOf(stale.body), stale.body).toBe("stale_version");

    // Диалоги ихтилоф бо паёми фаҳмо ва роҳи барқарорсозӣ.
    const dialog = await expectVersionConflictDialog(authedPage);
    await expect(dialog.getByRole("button", { name: TG_CRM.reload })).toBeVisible();

    // Версия дар backend ҳамон N+1 монд — пешниҳоди кӯҳна ҳеҷ чиз нанавишт.
    const stored = await crmApi.lead(lead.id);
    expect(stored.row_version).toBe(bumped.row_version);

    // «Нав кардан» маълумоти тозаро мегирад ва диалогро мебандад.
    const reloaded = authedPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/v1/crm/leads/${lead.id}`) &&
        response.request().method() === "GET" &&
        response.ok()
    );
    await dialog.getByRole("button", { name: TG_CRM.reload }).click();
    await reloaded;
    await expect(dialog).toHaveCount(0);
  });

  test("warns about unsaved changes before reloading a conflicted form", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact();
    const lead = await crmApi.createLead({ contact: contact.id });
    const userId = await crmApi.firstMemberUserId();

    await gotoCrm(authedPage, `${CRM_ROUTES.leads}/${lead.id}/edit`);
    // Корбар матн навишт — ин маҳз ҳамон чизест, ки набояд хомӯшона гум шавад.
    const typed = "e2e: матни нигоҳ надошта";
    await crmField(authedPage, "lead", "title").fill(typed);

    await crmApi.assignLead(lead.id, userId, lead.row_version);

    const stale = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      `/api/v1/crm/leads/${lead.id}`
    );
    expect(stale.status).toBe(409);

    const dialog = await expectVersionConflictDialog(authedPage);
    // Огоҳии ОШКОРО дар бораи тағйироти нигоҳ надошта.
    await expect(dialog.getByText(TG_CRM.unsavedChanges)).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: TG_CRM.leaveWithoutSaving })
    ).toBeVisible();

    // «Дар саҳифа мондан» диалогро мебандад ва матни корбарро ДАСТ НАМЕЗАНАД.
    await dialog.getByRole("button", { name: TG_CRM.stayOnPage }).click();
    await expect(dialog).toHaveCount(0);
    await expect(crmField(authedPage, "lead", "title")).toHaveValue(typed);
  });
});
