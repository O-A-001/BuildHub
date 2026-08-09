// §27.8 — over-receipt: аз tolerance зиёд — 422.
//
// Ҳадди `ordered × (1 + tolerance/100)` бар ҶАМЪи ҳамаи GRN-ҳои сатри PO
// санҷида мешавад, на танҳо ҳуҷҷати ҷорӣ — ду GRN-и «дар ҳудуд» якҷоя
// намегузаранд (`services_receiving._check_over_receipt`). Дар танзимоти
// демо tolerance 0% аст.

import { WAREHOUSE_API, expect, firstOf, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("over receipt", () => {
  test("rejects a receipt that exceeds the ordered quantity across all GRNs", async ({ p6 }) => {
    const { material, warehouse, order } = await p6.issuedOrderChain();
    const orderLine = firstOf(order.lines, "order.lines");

    // Қабули якум: 60 аз 100 — дар ҳудуд.
    const first = await p6.createGoodsReceipt(
      warehouse.id,
      [{ material: material.id, quantity_received: "60", order_line: orderLine.id }],
      { order: order.id }
    );
    expect(first.status).toBe("draft");

    // Қабули дуюм: 60 + 60 = 120 > 100 — ҷамъи ҳамаи GRN-ҳо ҳисоб мешавад.
    const over = await p6.raw("POST", `${WAREHOUSE_API}/goods-receipts/`, {
      warehouse: warehouse.id,
      order: order.id,
      lines: [{ material: material.id, quantity_received: "60", order_line: orderLine.id }],
    });
    expect(over.status).toBe(422);
    expect(p6ErrorCodeOf(over.text), over.text).toBe("goods_receipt_over_receipt");

    // GRN-и дуюм умуман сохта нашуд — танҳо ҳуҷҷати якум дар рӯйхат аст.
    const page = await p6.get<{ results: { id: string }[] }>(
      `${WAREHOUSE_API}/goods-receipts/`,
      { order: order.id, page_size: 50 }
    );
    expect(page.results).toHaveLength(1);
    expect(firstOf(page.results, "receipts").id).toBe(first.id);
  });
});
