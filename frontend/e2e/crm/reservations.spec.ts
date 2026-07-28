// Сенария 17 — сохтани банди муваққатӣ (hold).
// Сенария 18 — ихтилофи банди дуюм барои ҳамон объект.
// Сенария 19 — тасдиқи банд.
//
// ИНВАРИАНТИ АСОСИИ ДОМЕН: як объект — як банди ФАЪОЛ
// (`uq_reservation_active_unit`). Маҳз ин сенарияи 18-ро маъно медиҳад ва маҳз
// барои ҳамин ҳар тест объекти ҶУДОГОНА мегирад (`availableUnit(skip)`) —
// вагарна тестҳо якдигарро мешикастанд.
//
// `expected_version` дар `holds/` версияи ОБЪЕКТ аст, на банд: банд ҳанӯз
// вуҷуд надорад, вале объект метавонист дар зери пои клиент тағйир ёбад.

import {
  CRM_ROUTES,
  CrmApi,
  DEMO,
  TG_CRM,
  UUID_TAIL,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmMutation,
  crmRow,
  crmTable,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../support/crm";

const RESERVATION_DETAIL = new RegExp(`${CRM_ROUTES.reservations}${UUID_TAIL.source}`);

test.describe("crm reservations", () => {
  test("places a hold on an available unit and blocks the unit", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Банд") });
    const unit = await crmApi.availableUnit(5);
    expect(unit.status).toBe("available");

    await gotoCrm(authedPage, `${CRM_ROUTES.reservations}/new`);
    await crmField(authedPage, "hold", "unit").selectOption(unit.id);
    await crmField(authedPage, "hold", "contact").selectOption(contact.id);
    await crmField(authedPage, "hold", "duration_hours").fill("48");
    await crmField(authedPage, "hold", "comment").fill("e2e: банди муваққатӣ");

    const held = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/reservations/holds/"
    );
    expect(held.status, held.body).toBe(200);

    await authedPage.waitForURL(RESERVATION_DETAIL);
    const reservationId = new URL(authedPage.url()).pathname.split("/").pop() ?? "";
    expect(reservationId).not.toBe("");
    crmApi.trackReservation(reservationId);

    const stored = await crmApi.reservation(reservationId);
    expect(stored.unit).toBe(unit.id);
    expect(stored.contact).toBe(contact.id);
    expect(stored.hold_expires_at).not.toBeNull();
    await expect(authedPage.getByText(stored.reservation_number)).toBeVisible();

    // Объект воқеан аз бозор бароварда шуд — вагарна ду муштарӣ як хонаро
    // мегирифтанд.
    const blockedUnit = await crmApi.unit(unit.id);
    expect(blockedUnit.status).not.toBe("available");

    // Сервер акнун тасдиқ ва озодкуниро пешниҳод мекунад.
    const actions = await crmApi.reservationAllowedActions(reservationId);
    expect(actions.actions).toContain("confirm");
    expect(actions.actions).toContain("release");
  });

  test("refuses a second hold on the same unit and names the conflict", async ({
    authedPage,
    crmApi,
  }) => {
    const first = await crmApi.createContact({ last_name: e2eSuffix("Аввал") });
    const second = await crmApi.createContact({ last_name: e2eSuffix("Дуюм") });
    const unit = await crmApi.availableUnit(6);

    const hold = await crmApi.createHold({
      unit: unit.id,
      contact: first.id,
      expected_version: unit.row_version,
      duration_hours: 24,
      comment: "e2e: банди аввал",
    });
    expect(hold.status).toBeTruthy();

    // Версияи ТОЗАи объект — вагарна 409 аз рӯи `stale_version` мебуд ва
    // сенария чизи дигарро месанҷид.
    const refreshed = await crmApi.unit(unit.id);

    await gotoCrm(authedPage, `${CRM_ROUTES.reservations}/new`);
    await crmField(authedPage, "hold", "unit").selectOption(unit.id);
    await crmField(authedPage, "hold", "contact").selectOption(second.id);

    const conflict = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/reservations/holds/"
    );
    expect(conflict.status).toBe(409);
    expect(new URL(authedPage.url()).pathname).toBe(`${CRM_ROUTES.reservations}/new`);

    // Паём бояд роҳи ҳалро номбар кунад: банди фаъолро кушоед ё объекти дигар.
    await expect(authedPage.getByText(TG_CRM.unitAlreadyReserved)).toBeVisible();

    // Ҳамон ҷавоб дар сатҳи API низ маҳз ҳамон код аст.
    const raw = await crmApi.rawHold({
      unit: unit.id,
      contact: second.id,
      expected_version: refreshed.row_version,
      duration_hours: 24,
    });
    expect(raw.status).toBe(409);
    expect(CrmApi.errorCode(raw)).toBe("unit_already_reserved");
  });

  test("confirms an active hold and closes the confirm action", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Тасдиқ") });
    const unit = await crmApi.availableUnit(7);
    const hold = await crmApi.createHold({
      unit: unit.id,
      contact: contact.id,
      expected_version: unit.row_version,
      duration_hours: 24,
      comment: "e2e: барои тасдиқ",
    });

    const before = await crmApi.reservationAllowedActions(hold.id);
    expect(before.actions).toContain("confirm");

    await gotoCrm(authedPage, `${CRM_ROUTES.reservations}/${hold.id}`);
    await expect(authedPage.getByText(hold.reservation_number)).toBeVisible();

    await crmAction(authedPage, "confirm").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    const confirmed = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/reservations/${hold.id}/confirm/`
    );
    expect(confirmed.status, confirmed.body).toBe(200);

    const stored = await crmApi.reservation(hold.id);
    expect(stored.status).toBe("confirmed");
    expect(stored.row_version).toBeGreaterThan(hold.row_version);

    // Такрори тасдиқ дигар пешниҳод намешавад ва дар API низ рад мешавад.
    const after = await crmApi.reservationAllowedActions(hold.id);
    expect(after.actions).not.toContain("confirm");
    await expect(crmAction(authedPage, "confirm")).toHaveCount(0);

    const repeat = await crmApi.raw("POST", `/api/v1/reservations/${hold.id}/confirm/`, {
      reason: "e2e: такрор",
      expected_version: stored.row_version,
    });
    expect(repeat.status).toBe(409);
    expect(CrmApi.errorCode(repeat)).toBe("reservation_already_confirmed");
  });

  test("lists demo reservations with their stable numbers", async ({ authedPage, crmApi }) => {
    const demo = await crmApi.reservationByNumber(DEMO.reservation);

    await gotoCrm(authedPage, CRM_ROUTES.reservations);
    await expect(crmTable(authedPage)).toBeVisible();
    await expectNoErrorState(authedPage);

    await expect(crmRow(authedPage, DEMO.reservation)).toBeVisible();
    // Ҳолати банд ҳамчун label, на ҳамчун коди хом.
    for (const raw of ["pending", "active", "confirmed", "released"]) {
      await expect(authedPage.getByText(raw, { exact: true })).toHaveCount(0);
    }

    // Кушодани сатр ба саҳифаи ҳамон банд мебарад.
    await crmRow(authedPage, DEMO.reservation).getByRole("link").first().click();
    await authedPage.waitForURL(`**${CRM_ROUTES.reservations}/${demo.id}`);
    await expect(authedPage.getByText(DEMO.reservation)).toBeVisible();
  });
});
