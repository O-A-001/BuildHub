// §27.9 — StockItem: танҳо хониш; available = on_hand − reserved.
//
// Баланс кэши ҷамъи ҳаракатҳост — ҳар роҳи навишти мустақим (PATCH/PUT/
// DELETE) маънои «ислоҳи бе ҳуҷҷат»-ро медошт. Ҷавоб 405 аст, на 403:
// ин набудани худи амал аст, на масъалаи иҷозат (`StockItemViewSet`).

import { WAREHOUSE_API, expect, firstOf, test } from "../../support/procurement";

test.describe("stock items", () => {
  test("rejects direct writes to a stock item with 405", async ({ p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "10");

    const page = await p6.stockItems({ warehouse: warehouse.id, material: material.id });
    const item = firstOf(page.results, "stock-items");

    const patched = await p6.raw("PATCH", `${WAREHOUSE_API}/stock-items/${item.id}/`, {
      quantity_on_hand: "999",
      expected_version: item.row_version,
    });
    expect(patched.status).toBe(405);

    const deleted = await p6.raw("DELETE", `${WAREHOUSE_API}/stock-items/${item.id}/`);
    expect(deleted.status).toBe(405);

    // Баланс дар ҷояш монд — навишти мустақим ҳеҷ таъсире надошт.
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(10);
  });

  test("computes available as on_hand minus reserved", async ({ p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "40");

    const before = await p6.stockTotals(warehouse.id, material.id);
    expect(before.onHand).toBeCloseTo(40);
    expect(before.reserved).toBeCloseTo(0);
    expect(before.available).toBeCloseTo(40);

    await p6.createReservation(warehouse.id, material.id, "15");

    const after = await p6.stockTotals(warehouse.id, material.id);
    // on_hand дахл нахӯрд, reserved зиёд шуд — available маҳз фарқи онҳост.
    expect(after.onHand).toBeCloseTo(40);
    expect(after.reserved).toBeCloseTo(15);
    expect(after.available).toBeCloseTo(after.onHand - after.reserved);
  });
});
