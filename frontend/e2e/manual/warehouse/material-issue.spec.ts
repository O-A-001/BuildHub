// §27.11 — додани мавод ба лоиҳа: create -> submit -> approve -> issue.
//
// Тасдиқ қарори ИДОРАИ АНБОР аст (`warehouse.manage`) ва аз номи корбари
// дуюм меравад; худи додан балансро тавассути ҳаракати ledger кам мекунад.
// Норасоии захира — 422 `material_issue_insufficient_stock` ва ҳуҷҷат дар
// ҳолати approved мемонад.

import { expect, firstOf, test } from "../../support/procurement";

test.describe("material issue", () => {
  test("issues materials to a project and decreases stock", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "50");

    const created = await p6.createMaterialIssue(warehouse.id, [
      { material: material.id, quantity: "30", unit: unit.id },
    ]);
    expect(created.status).toBe("draft");
    expect(created.number).toMatch(/^ISS-\d{4}-\d{6}$/);

    const submitted = await p6.submitMaterialIssue(created);
    expect(submitted.status).toBe("requested");

    const approved = await p6.approveMaterialIssueAsApprover(submitted);
    expect(approved.status).toBe("approved");

    const issued = await p6.issueMaterials(approved);
    expect(issued.status).toBe("issued");
    expect(Number(firstOf(issued.lines, "issue.lines").issued_quantity)).toBeCloseTo(30);

    // Захира маҳз ба андозаи додашуда кам шуд: 50 − 30 = 20.
    const totals = await p6.stockTotals(warehouse.id, material.id);
    expect(totals.onHand).toBeCloseTo(20);
  });

  test("rejects issuing more than the available stock with 422", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "10");

    const created = await p6.createMaterialIssue(warehouse.id, [
      { material: material.id, quantity: "500", unit: unit.id },
    ]);
    const submitted = await p6.submitMaterialIssue(created);
    const approved = await p6.approveMaterialIssueAsApprover(submitted);

    const rejected = await p6.tryIssueMaterials(approved);
    expect(rejected.status).toBe(422);
    expect(rejected.json?.["error"]).toMatchObject({
      code: "material_issue_insufficient_stock",
    });

    // Ҳуҷҷат approved монд ва баланс дахл нахӯрд.
    const stored = await p6.materialIssue(created.id);
    expect(stored.status).toBe("approved");
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(10);
  });
});
