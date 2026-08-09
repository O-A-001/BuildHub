// §27.14 — барӯйхатгирӣ (stock count): freeze -> count -> variance -> approve -> post.
//
// `start` балансҳоро ЗЕРИ ҚУЛФ ба сатрҳо нусха мекунад (freeze), фарқият
// (variance) аз шумориши воқеӣ ҳисоб мешавад ва пости он ТАВАССУТИ ҳамон
// дари ягонаи ҳаракатҳо (adjustment_in/out) меравад — таҳрири мустақими
// баланс ҳеҷ ҷо нест. Тасдиқ аз номи корбари дуюм.

import { expect, firstOf, test } from "../../support/procurement";

test.describe("stock count", () => {
  test("freezes balances, records a variance and posts the adjustment", async ({ p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "12");

    const created = await p6.createStockCount(warehouse.id);
    expect(created.status).toBe("draft");

    // Freeze: snapshot-и балансҳои ҷорӣ ба сатрҳо.
    const started = await p6.startStockCount(created);
    expect(started.status).toBe("in_progress");
    const line = firstOf(started.lines, "count.lines");
    expect(Number(line.snapshot_quantity)).toBeCloseTo(12);

    // Шумориши воқеӣ: 9 — variance бояд −3 шавад.
    const submitted = await p6.submitStockCount(started, [
      { line_id: line.id, counted_quantity: "9" },
    ]);
    expect(submitted.status).toBe("submitted");
    expect(Number(firstOf(submitted.lines, "count.lines").variance)).toBeCloseTo(-3);

    const approved = await p6.approveStockCountAsApprover(submitted);
    expect(approved.status).toBe("approved");

    const posted = await p6.postStockCount(approved);
    expect(posted.status).toBe("posted");

    // Баланс тавассути ҳаракати adjustment ба шумориши воқеӣ баробар шуд.
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(9);
  });
});
