// §27.12 — истеъмол ва баргардонии мавод.
//
// consumption <= issued (инвариант дар `services_issues.create_consumption`);
// return -> захира ба анбор БАРМЕГАРДАД (ҳаракати return_to_warehouse) ва
// ҳуҷҷати додан partially_returned мешавад.

import { WAREHOUSE_API, expect, firstOf, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("consumption and return", () => {
  test("records consumption within the issued quantity and rejects excess", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "40");
    const issue = await p6.issuedMaterialIssue(warehouse.id, [
      { material: material.id, quantity: "25", unit: unit.id },
    ]);
    const issueLine = firstOf(issue.lines, "issue.lines");

    // Истеъмоли дуруст: 10 <= 25.
    const created = await p6.createConsumption(issue.id, [
      { issue_line: issueLine.id, quantity: "10" },
    ]);
    const submitted = await p6.submitConsumption(created);
    expect(submitted.status).toBe("submitted");
    const approved = await p6.approveConsumptionAsApprover(submitted);
    expect(approved.status).toBe("approved");

    // Истеъмоли зиёда аз додашуда — 422, ҳатто дар лаҳзаи create.
    const over = await p6.raw("POST", `${WAREHOUSE_API}/material-consumptions/`, {
      issue: issue.id,
      lines: [{ issue_line: issueLine.id, quantity: "999" }],
    });
    expect(over.status).toBe(422);
    expect(p6ErrorCodeOf(over.text), over.text).toBe("material_consumption_exceeds_issued");
  });

  test("returns issued materials back to stock", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "40");
    const issue = await p6.issuedMaterialIssue(warehouse.id, [
      { material: material.id, quantity: "25", unit: unit.id },
    ]);
    const issueLine = firstOf(issue.lines, "issue.lines");
    // Пас аз додан: 40 − 25 = 15.
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(15);

    const created = await p6.createMaterialReturn(issue.id, warehouse.id, [
      { issue_line: issueLine.id, quantity: "5" },
    ]);
    const approved = await p6.approveMaterialReturnAsApprover(created);
    expect(approved.status).toBe("approved");
    const received = await p6.receiveMaterialReturn(approved);
    expect(received.status).toBe("received");

    // Захира баргашт: 15 + 5 = 20; сатри додан баргардониро сабт кард.
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(20);
    const storedIssue = await p6.materialIssue(issue.id);
    expect(storedIssue.status).toBe("partially_returned");
    expect(
      Number(firstOf(storedIssue.lines, "issue.lines").returned_quantity)
    ).toBeCloseTo(5);
  });
});
