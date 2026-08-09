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
  type CrmReservationRow,
  DEMO,
  TG_CRM,
  UUID_TAIL,
  crmAction,
  crmApplyFilter,
  crmDialogConfirm,
  crmField,
  crmFiltersReady,
  crmMutation,
  crmPickReference,
  crmRow,
  crmTable,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../../support/crm";

const RESERVATION_DETAIL = new RegExp(`${CRM_ROUTES.reservations}${UUID_TAIL.source}`);

test.describe("crm reservations", () => {
  // @slow-ci: hold — занҷири интихоби объект + mutation дар CPU-и суст.
  test("places a hold on an available unit and blocks the unit @slow-ci", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Банд") });
    const unit = await crmApi.availableUnit(5);
    expect(unit.status).toBe("available");

    await gotoCrm(authedPage, `${CRM_ROUTES.reservations}/new`);
    // Объект ва муштарӣ интихобкунандаи ҶУСТУҶӮӢ доранд, на `<select>`:
    // инвентари ширкат ҳазорҳо сатр аст (ниг. `crmPickReference`).
    await crmPickReference(authedPage, "crm-hold-unit", {
      search: unit.number,
      optionId: unit.id,
    });
    await crmPickReference(authedPage, "crm-hold-contact", {
      search: contact.last_name,
      optionId: contact.id,
    });
    await crmField(authedPage, "hold", "duration_hours").fill("48");
    await crmField(authedPage, "hold", "comment").fill("e2e: банди муваққатӣ");

    const held = await crmMutation(
      authedPage,
      // Тугмаи фиристодан матни ДОМЕН дорад (`crm.reservations.form.submit`),
      // на «Нигоҳ доштан»-и умумӣ — локатор ба коди амал баста мешавад.
      () => crmAction(authedPage, "create-hold").click(),
      "/api/v1/reservations/holds/"
    );
    // `POST /holds/` сатри НАВ месозад — 201 Created. 200 маънои «дархост иҷро
    // шуд, вале чизи нав пайдо нашуд»-ро медод ва идемпотентиро ваъда мекард,
    // ки ин endpoint надорад: дархости дуюм 409 `unit_already_reserved` мегирад.
    expect(held.status, held.body).toBe(201);

    // *** ЧАРО ҚАЙДИ ТОЗАКУНӢ МАҲЗ ИН ҶО ***
    // ID аз БАДАНИ ҷавоб гирифта мешавад, на аз суроға: агар навигатсия дертар
    // афтад, банд аллакай сохта шудааст ва объектро банд нигоҳ медорад. Қайд
    // пеш аз ҳар санҷиши дигар мешавад, то `crmApi.cleanup()` онро дар ҳар
    // ҳолат озод кунад — вагарна ҳар иҷрои ноком як объектро аз бозор мебарорад.
    const created = JSON.parse(held.body) as CrmReservationRow;
    expect(created.id).toBeTruthy();
    crmApi.trackReservation(created.id);

    await authedPage.waitForURL(RESERVATION_DETAIL);
    const reservationId = new URL(authedPage.url()).pathname.split("/").pop() ?? "";
    expect(reservationId).toBe(created.id);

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

  // @slow-ci: ихтилофи банди дуюм (409) — race-и воқеии ду дархост.
  test("refuses a second hold on the same unit and names the conflict @slow-ci", async ({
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
    await crmPickReference(authedPage, "crm-hold-unit", {
      search: unit.number,
      optionId: unit.id,
    });
    await crmPickReference(authedPage, "crm-hold-contact", {
      search: second.last_name,
      optionId: second.id,
    });

    const conflict = await crmMutation(
      authedPage,
      // Тугмаи фиристодан матни ДОМЕН дорад (`crm.reservations.form.submit`),
      // на «Нигоҳ доштан»-и умумӣ — локатор ба коди амал баста мешавад.
      () => crmAction(authedPage, "create-hold").click(),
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

    // Такрори тасдиқ дигар ПЕШНИҲОД намешавад.
    const after = await crmApi.reservationAllowedActions(hold.id);
    expect(after.actions).not.toContain("confirm");
    await expect(crmAction(authedPage, "confirm")).toHaveCount(0);

    // *** ЧАРО ТАКРОР ХАТО НЕСТ, БАЛКИ ИДЕМПОТЕНТ АСТ ***
    // `ReservationViewSet.confirm` қасдан идемпотент аст: банди тасдиқшуда бо
    // дархости такрорӣ ҳамон ҳолатро бо 200 бармегардонад. Ин ҳимояи ВОҚЕИИ
    // домен аз пахши дукаратаи корбар ва аз такрори дархост дар шабакаи ноустувор
    // мебошад — 409 ба ҷои он корбари бегуноҳро метарсонд. Spec-и қаблӣ хатои
    // `reservation_already_confirmed`-ро интизор буд, ки чунин ҳолат ҳеҷ гоҳ
    // намедиҳад. Кафолати воқеӣ ин ҷо санҷида мешавад: такрор ҲЕҶ ЧИЗРО тағйир
    // намедиҳад — на ҳолат, на версия.
    const repeat = await crmApi.raw("POST", `/api/v1/reservations/${hold.id}/confirm/`, {
      reason: "e2e: такрор",
      expected_version: stored.row_version,
    });
    expect(repeat.status, repeat.text).toBe(200);
    const afterRepeat = await crmApi.reservation(hold.id);
    expect(afterRepeat.status).toBe("confirmed");
    expect(afterRepeat.row_version, "такрор набояд версияро боло барад").toBe(stored.row_version);
  });

  test("lists demo reservations with their stable numbers", async ({ authedPage, crmApi }) => {
    const demo = await crmApi.reservationByNumber(DEMO.reservation);

    await gotoCrm(authedPage, CRM_ROUTES.reservations);
    await expect(crmTable(authedPage)).toBeVisible();
    await expectNoErrorState(authedPage);
    await crmFiltersReady(authedPage);

    // *** ЧАРО ҶУСТУҶӮ, НА САҲИФАИ ЯКУМ ***
    // Рӯйхат бо тартиби «нав аввал» меояд ва саҳифа 25 сатр дорад. Ҳар иҷрои
    // E2E бандҳои нав мегузорад, ва озод кардани банд онро аз база НАМЕБАРАД —
    // сатри `released` дар рӯйхат мемонад. Яъне сатрҳои demo бо ҳар иҷро як
    // қадам поёнтар мераванд ва рӯзе аз саҳифаи якум мебароянд: тест на аз
    // камбудии маҳсулот, балки аз ТАРТИБ меафтод. Ҷустуҷӯи воқеӣ тестро аз
    // ҳаҷми база ва аз тартиб комилан ҷудо мекунад.
    await crmApplyFilter(
      authedPage,
      async () => {
        await authedPage.getByRole("search").getByRole("searchbox").fill(DEMO.reservation);
      },
      "/api/v1/reservations/",
      `search=${encodeURIComponent(DEMO.reservation)}`
    );

    // Ҷадвал маҳз ҳамон қадар сатр дорад, ки API дод — ҷустуҷӯи backend
    // мутобиқати ҚИСМӢ аст, бинобар ин шумора аз худи API гирифта мешавад.
    const found = await crmApi.reservations({ search: DEMO.reservation, page_size: 50 });
    expect(found.count).toBeGreaterThan(0);
    await expect(crmTable(authedPage).getByRole("row")).toHaveCount(found.count + 1);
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
