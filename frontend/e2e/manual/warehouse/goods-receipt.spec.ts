// §27.7 — қабули мол (GRN) аз PO бо санҷиши сифат.
//
// GRN аз PO -> receive (require_inspection) -> inspect (қисми failed ба
// QUARANTINE меравад) -> post -> захира ТАНҲО ба андозаи accepted меафзояд
// (миқдори рад ҳеҷ гоҳ ба ledger намедарояд) -> PO partially_delivered.
// Ҳамаи рақамҳо аз occupied services_receiving: over-receipt ҷамъи ТАМОМИ
// GRN-ҳо, пост танҳо аз ҳолатҳои received/accepted/partially_accepted.

import { WAREHOUSE_API, expect, firstOf, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("goods receipt", () => {
  test("receives, inspects and posts a GRN; only accepted stock enters the ledger", async ({
    p6,
  }) => {
    const { material, warehouse, order } = await p6.issuedOrderChain();
    const orderLine = firstOf(order.lines, "order.lines");
    const location = await p6.createLocation(warehouse.id);

    // GRN аз PO: 60 меояд, бо партия ва ҷойгир.
    const draft = await p6.createGoodsReceipt(
      warehouse.id,
      [
        {
          material: material.id,
          quantity_received: "60",
          order_line: orderLine.id,
          location: location.id,
          batch_number: `B-${order.number}`,
        },
      ],
      { order: order.id }
    );
    expect(draft.status).toBe("draft");
    expect(draft.number).toMatch(/^GRN-\d{4}-\d{6}$/);

    const received = await p6.receiveGoodsReceipt(draft, true);
    expect(received.status).toBe("inspection_pending");

    // Санҷиш: 50 гузашт, 10 афтод -> quarantine; ҳуҷҷат partially_accepted.
    const receiptLine = firstOf(received.lines, "grn.lines");
    const inspection = await p6.inspectGoodsReceipt(received, [
      {
        receipt_line_id: receiptLine.id,
        quantity_passed: "50",
        quantity_failed: "10",
        reason: "e2e: нуқсон",
        quarantine: true,
      },
    ]);
    expect(inspection.status).toBe("partial");
    expect(firstOf(inspection.lines, "inspection.lines").quarantine).toBe(true);

    const inspected = await p6.goodsReceipt(draft.id);
    expect(inspected.status).toBe("partially_accepted");
    expect(Number(firstOf(inspected.lines, "grn.lines").quantity_accepted)).toBeCloseTo(50);
    expect(Number(firstOf(inspected.lines, "grn.lines").quantity_rejected)).toBeCloseTo(10);

    const posted = await p6.postGoodsReceipt(inspected);
    expect(posted.status).toBe("posted");
    expect(posted.movement).not.toBeNull();

    // Захира ТАНҲО 50-и қабулшуда — 10-и радшуда ба available надаромад.
    const totals = await p6.stockTotals(warehouse.id, material.id);
    expect(totals.onHand).toBeCloseTo(50);
    expect(totals.available).toBeCloseTo(50);

    // PO аз рӯи ҷамъҳои воқеӣ partially_delivered шуд (50 аз 100).
    const refreshedOrder = await p6.purchaseOrder(order.id);
    expect(refreshedOrder.status).toBe("partially_delivered");
    expect(Number(firstOf(refreshedOrder.lines, "po.lines").received_quantity)).toBeCloseTo(50);
  });

  test("receives without inspection and blocks double post with 409", async ({ p6 }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();

    const draft = await p6.createGoodsReceipt(warehouse.id, [
      { material: material.id, quantity_received: "15" },
    ]);
    // Бе inspection қабул пурра ҳисобида мешавад: accepted = received.
    const received = await p6.receiveGoodsReceipt(draft);
    expect(received.status).toBe("received");
    expect(Number(firstOf(received.lines, "grn.lines").quantity_accepted)).toBeCloseTo(15);

    const posted = await p6.postGoodsReceipt(received);
    expect(posted.status).toBe("posted");
    expect((await p6.stockTotals(warehouse.id, material.id)).onHand).toBeCloseTo(15);

    // Пости такрорӣ бо версияи ДУРУСТ — 409: эҳтимолан ҳуҷҷати нодуруст.
    const doublePost = await p6.raw(
      "POST",
      `${WAREHOUSE_API}/goods-receipts/${posted.id}/post/`,
      { expected_version: posted.row_version }
    );
    expect(doublePost.status).toBe(409);
    expect(p6ErrorCodeOf(doublePost.text), doublePost.text).toBe("goods_receipt_already_posted");
  });
});
