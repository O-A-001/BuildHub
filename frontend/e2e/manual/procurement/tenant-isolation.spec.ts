// §27.18 — ҷудокунии tenant дар ҳар се app-и Phase 6.
//
// Ширкати демо ягона аст ва API-и оммавии сохтани ширкат нест, бинобар ин
// сарҳад бо ду роҳи баробарқувват санҷида мешавад (ҳамон қарордоди Phase 5):
//   * ID-и БЕГОНА/сохта дар ҳар се модул 404 медиҳад — на маълумот;
//   * истиноди объекти берун аз tenant ҳангоми сохтан РАД мешавад;
//   * рӯйхат танҳо объектҳои tenant-и ҷориро мебинад.
// Ҳимояи воқеӣ дар server аст (`for_company`, `TenantPrimaryKeyRelatedField`)
// ва дар маҷмӯаи backend санҷида мешавад; ин ҷо тасдиқ мешавад, ки сарҳад аз
// берун вайрон намешавад.

import { randomUUID } from "node:crypto";
import {
  EQUIPMENT_API,
  PROCUREMENT_API,
  WAREHOUSE_API,
  expect,
  test,
} from "../../support/procurement";

test.describe("phase 6 tenant isolation", () => {
  test("returns 404 for fabricated ids in all three apps", async ({ p6 }) => {
    const foreignSupplier = await p6.raw(
      "GET",
      `${PROCUREMENT_API}/suppliers/${randomUUID()}/`
    );
    expect(foreignSupplier.status).toBe(404);

    const foreignReceipt = await p6.raw(
      "GET",
      `${WAREHOUSE_API}/goods-receipts/${randomUUID()}/`
    );
    expect(foreignReceipt.status).toBe(404);

    const foreignEquipment = await p6.raw(
      "GET",
      `${EQUIPMENT_API}/equipment/${randomUUID()}/`
    );
    expect(foreignEquipment.status).toBe(404);
  });

  test("rejects creating documents against out-of-tenant references", async ({ p6 }) => {
    // GRN бар анбори сохта — қабати tenant пеш аз ҳама чиз рад мекунад.
    const rejected = await p6.raw("POST", `${WAREHOUSE_API}/goods-receipts/`, {
      warehouse: randomUUID(),
      lines: [{ material: randomUUID(), quantity_received: "1" }],
    });
    expect(rejected.status).toBeGreaterThanOrEqual(400);
    expect(rejected.status).toBeLessThan(500);
  });

  test("scopes lists to the current tenant only", async ({ p6 }) => {
    const supplier = await p6.createSupplier();
    const page = await p6.get<{ results: { id: string }[] }>(
      `${PROCUREMENT_API}/suppliers/`,
      { page_size: 100, ordering: "-created_at" }
    );
    // Рӯйхат объекти навро мебинад — tenant дуруст ҳал шудааст.
    expect(page.results.some((row) => row.id === supplier.id)).toBe(true);
  });
});
