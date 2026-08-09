// §27.13 — интиқоли байнианборӣ: ҷуфти атомии dispatch/receive.
//
// `POST /warehouse/transfers/` ду ҳаракати ҷуфт месозад ва ҳарду фавран пост
// мешаванд (transfer_out + transfer_in) — ё ҳарду, ё ҳеҷ кадом. Интиқол ба
// ХУДИ ҳамон анбор 422 `stock_transfer_invalid` (reason=self_transfer).

import { WAREHOUSE_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("stock transfer", () => {
  test("moves stock between warehouses as an atomic out/in pair", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const source = await p6.createWarehouse();
    const destination = await p6.createWarehouse({ warehouse_type: "site" });
    await p6.seedStock(source.id, material.id, "20");

    const movements = await p6.transfer(source.id, destination.id, [
      { material: material.id, quantity: "8", unit: unit.id },
    ]);
    // Ҷуфти пурра: содирот аз манбаъ ва воридот ба таъинот, ҳарду posted.
    expect(movements.map((m) => `${m.movement_type}:${m.status}`).sort()).toEqual([
      "transfer_in:posted",
      "transfer_out:posted",
    ]);

    expect((await p6.stockTotals(source.id, material.id)).onHand).toBeCloseTo(12);
    expect((await p6.stockTotals(destination.id, material.id)).onHand).toBeCloseTo(8);
  });

  test("rejects a self-transfer with 422 and moves nothing", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "10");

    const rejected = await p6.raw("POST", `${WAREHOUSE_API}/transfers/`, {
      source_warehouse: warehouse.id,
      destination_warehouse: warehouse.id,
      lines: [{ material: material.id, quantity: "1", unit: unit.id }],
    });
    expect(rejected.status).toBe(422);
    expect(p6ErrorCodeOf(rejected.text), rejected.text).toBe("stock_transfer_invalid");

    // Ҳеҷ ҳаракате пост нашуд — баланс дар ҷояш.
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(10);
  });
});
