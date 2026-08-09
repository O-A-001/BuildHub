// §27.10 — банд (reservation): reserve -> available кам -> release -> бармегардад.
//
// Банд ҳаракати баланс НЕСТ: on_hand дахл намехӯрад, танҳо reserved зери
// қулф зиёд/кам мешавад (`services_stock.reserve/_spread`). Банди зиёда аз
// available — 422 `stock_insufficient`.

import { WAREHOUSE_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("stock reservation", () => {
  test("reserves and releases stock, moving only the available figure", async ({ p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "30");

    const reservation = await p6.createReservation(warehouse.id, material.id, "20");
    expect(reservation.status).toBe("active");

    const reserved = await p6.stockTotals(warehouse.id, material.id);
    expect(reserved.onHand).toBeCloseTo(30);
    expect(reserved.reserved).toBeCloseTo(20);
    expect(reserved.available).toBeCloseTo(10);

    const released = await p6.releaseReservation(reservation);
    expect(released.status).toBe("released");

    const after = await p6.stockTotals(warehouse.id, material.id);
    expect(after.reserved).toBeCloseTo(0);
    expect(after.available).toBeCloseTo(30);
  });

  test("rejects reserving more than available with 422", async ({ p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "5");

    const rejected = await p6.raw("POST", `${WAREHOUSE_API}/reservations/`, {
      warehouse: warehouse.id,
      material: material.id,
      quantity: "6",
    });
    expect(rejected.status).toBe(422);
    expect(p6ErrorCodeOf(rejected.text), rejected.text).toBe("stock_insufficient");

    // Банди нокомшуда ҳеҷ чизро тағйир надод.
    const totals = await p6.stockTotals(warehouse.id, material.id);
    expect(totals.reserved).toBeCloseTo(0);
    expect(totals.available).toBeCloseTo(5);
  });
});
