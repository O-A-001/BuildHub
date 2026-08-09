// §27.3 — анбор ва дарахти ҷойгирҳо.
//
// Анбор + ҷойгирҳои лонагӣ (zone -> rack): умқро сервер ҳисоб мекунад.
// Волидайни ҷойгир бояд аз ХУДИ ҳамон анбор бошад — вагарна 400
// (`WarehouseLocationSerializer.validate`).

import { WAREHOUSE_API, expect, test } from "../../support/procurement";

test.describe("warehouse setup", () => {
  test("creates a warehouse with a nested location tree", async ({ p6 }) => {
    const warehouse = await p6.createWarehouse();
    expect(warehouse.status).toBe("active");

    const zone = await p6.createLocation(warehouse.id, { kind: "zone" });
    expect(zone.depth).toBe(1);
    expect(zone.parent).toBeNull();

    const rack = await p6.createLocation(warehouse.id, { kind: "rack", parent: zone.id });
    expect(rack.depth).toBe(2);
    expect(rack.parent).toBe(zone.id);
    expect(rack.warehouse).toBe(warehouse.id);
  });

  test("rejects a location parented to another warehouse", async ({ p6 }) => {
    const first = await p6.createWarehouse();
    const second = await p6.createWarehouse();
    const zone = await p6.createLocation(first.id);

    // Волидайн аз анбори ДИГАР — 400, на сохтани хомӯшона.
    const rejected = await p6.raw("POST", `${WAREHOUSE_API}/locations/`, {
      warehouse: second.id,
      parent: zone.id,
      kind: "rack",
      code: "E2E-CROSS",
    });
    expect(rejected.status).toBe(400);
  });
});
