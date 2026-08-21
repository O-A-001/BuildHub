// §27.17 — рӯйхат ва таҳлили ТАҶҲИЗОТ бо маълумоти воқеӣ.
//
// Рӯйхат таҷҳизоти навсохтаи ҲАМИН тестро нишон медиҳад; таҳлил аз
// endpoint-и собити `/equipment/analytics/` мехонад. Интизорӣ ба ҷавоби
// воқеии GET баста мешавад, на ба вақт.

import {
  EQUIPMENT_ROUTES,
  expect,
  gotoP6WithData,
  p6Heading,
  test,
  tg,
} from "../../support/procurement";

test.describe("equipment dashboards", () => {
  test("renders the equipment list with a real machine", async ({ authedPage, p6 }) => {
    const created = await p6.createEquipment();

    await gotoP6WithData(authedPage, EQUIPMENT_ROUTES.list, "/api/v1/equipment/equipment/");
    // Сарлавҳаи саҳифаи рӯйхат — `equipment.items.title` («Парки таҷҳизот»).
    await expect(p6Heading(authedPage).first()).toContainText(tg("equipment.items.title"));
    /*
      *** ЧАРО ҶУСТУҶӮ, НА НИГОҲ БА САҲИФАИ АВВАЛ ***

      Ин ҷо рост дар рӯйхат ҷустуҷӯ мешуд ва тест дар иҷрои ПУРРАИ маҷмӯа
      меафтод: «element(s) not found» барои коде, ки API маҳз ҳозир сохт.

      Сабаб ҷамъшавии маълумот аст, на камбудии маҳсул: ҳар иҷро як таҷҳизот
      месозад ва ҳеҷ гоҳ намебарад (ченшуда: 29 сатр), тартиб `["code"]` аст,
      ва кодҳои нав (`EQ-MT2W…`) охири алифбо меафтанд — яъне саҳифаи аввал
      онҳоро дигар намегирад. Ҳамон тест ТАНҲО иҷро шуда сабз мешавад, зеро
      он вақт сатр ҳанӯз ба саҳифа мегунҷад.

      Майдони ҷустуҷӯ БЕРУН аз `<details>`-и филтрҳост (ҳамеша намоён) ва
      маҳз ҳамон роҳест, ки корбар барои ёфтани як мошин истифода мебарад.
    */
    await authedPage.locator("#equipment-search").fill(created.code);
    await expect(authedPage.getByText(created.code).first()).toBeVisible();
  });

  test("renders equipment analytics from the live endpoint", async ({ authedPage }) => {
    await gotoP6WithData(authedPage, EQUIPMENT_ROUTES.analytics, "/api/v1/equipment/analytics/");
    await expect(p6Heading(authedPage).first()).toBeVisible();
  });
});
