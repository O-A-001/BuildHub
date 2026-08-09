// §27.22 — қабули мол аз БРАУЗЕРи мобилӣ.
//
// GRN-и draft тавассути API сохта мешавад; дар viewport-и телефон анбордор
// тугмаҳои ВОҚЕИИ receive ва post-ро пахш мекунад — ҳар қадам ба ҷавоби
// воқеии mutation баста аст (`p6Mutation`), на ба вақт. Матни тугмаҳо
// ҲАМЕША аз `@buildhub/i18n` бо калид.

import {
  WAREHOUSE_ROUTES,
  expect,
  firstOf,
  gotoP6WithData,
  p6Mutation,
  test,
  tg,
} from "../../support/procurement";

test.use({ viewport: { width: 390, height: 844 } });

test.describe("mobile receiving", () => {
  test("receives and posts a GRN from a phone browser", async ({ authedPage, p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const draft = await p6.createGoodsReceipt(warehouse.id, [
      { material: material.id, quantity_received: "7" },
    ]);

    await gotoP6WithData(
      authedPage,
      WAREHOUSE_ROUTES.receipt(draft.id),
      `/api/v1/warehouse/goods-receipts/${draft.id}/`
    );
    // Саҳифаи мобилӣ набояд ба таври уфуқӣ scroll шавад.
    const fits = await authedPage.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    );
    expect(fits, "саҳифаи мобилӣ набояд уфуқӣ scroll шавад").toBe(true);

    // Қабул: тугмаи воқеӣ, ҷавоби воқеии POST …/receive/.
    const received = await p6Mutation(
      authedPage,
      () =>
        authedPage
          .getByRole("button", { name: tg("warehouse.receiving.action.receive") })
          .click(),
      "/receive/"
    );
    expect(received.status, received.body).toBe(200);

    // Пост: пас аз навсозии ҳолат тугмаи post пайдо мешавад.
    const posted = await p6Mutation(
      authedPage,
      () =>
        authedPage.getByRole("button", { name: tg("warehouse.receiving.action.post") }).click(),
      "/post/"
    );
    expect(posted.status, posted.body).toBe(200);

    // Натиҷаи воқеӣ дар backend: ҳуҷҷат posted ва захира афзуд.
    const stored = await p6.goodsReceipt(draft.id);
    expect(stored.status).toBe("posted");
    expect(Number(firstOf(stored.lines, "grn.lines").quantity_accepted)).toBeCloseTo(7);
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(7);
  });

  test("renders the receipts list with a real document on mobile", async ({ authedPage, p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const draft = await p6.createGoodsReceipt(warehouse.id, [
      { material: material.id, quantity_received: "3" },
    ]);

    await gotoP6WithData(authedPage, WAREHOUSE_ROUTES.receipts, "/api/v1/warehouse/goods-receipts/");
    // Рақами ВОҚЕИИ ҳуҷҷат, ки ҳамин тест сохт, дар рӯйхат намоён аст.
    await expect(authedPage.getByText(draft.number).first()).toBeVisible();
  });
});
