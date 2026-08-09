// §27.5 — RFQ аз PR, ду нархнома, муқоисаи ШАФФОФ ва award -> PO draft.
//
// Занҷири пурраи sourcing: PR-и тасдиқшуда -> RFQ бо истиноди сатри PR ->
// даъвати ДУ таъминкунанда -> issue -> ду нархнома -> record-response
// (responses_pending -> responses_received) -> comparison (формула ва вазнҳо
// дар ҷавоб, auto_award=false) -> award (интихоби ОДАМ) -> PO-и draft,
// PR fully_sourced, нархномаи мағлуб rejected.

import { expect, firstOf, test } from "../../support/procurement";

test.describe("rfq and award", () => {
  test("runs the full PR -> RFQ -> quotations -> award chain", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const supplierA = await p6.approvedSupplier();
    const supplierB = await p6.approvedSupplier();

    const pr = await p6.approvedPurchaseRequest([
      { material: material.id, quantity: "100", unit: unit.id, estimated_price: "5.0000" },
    ]);
    const prLine = firstOf(pr.lines, "pr.lines");

    // RFQ аз сатри PR — sourcing баъдан маҳз ба ҳамин сатр бармегардад.
    let rfq = await p6.createRfq(
      [{ material: material.id, quantity: "100", unit: unit.id, source_request_line: prLine.id }],
      [supplierA.id, supplierB.id]
    );
    expect(rfq.status).toBe("draft");
    expect(rfq.suppliers).toHaveLength(2);

    rfq = await p6.issueRfq(rfq);
    expect(rfq.status).toBe("issued");
    const rfqLine = firstOf(rfq.lines, "rfq.lines");

    // Ду нархномаи воқеӣ: A арзонтар, B тезтар.
    const quoteA = await p6.createQuotation(
      rfq.id,
      supplierA.id,
      [{ rfq_line: rfqLine.id, unit_price: "4.5000", quantity: "100" }],
      { delivery_days: 5 }
    );
    const quoteB = await p6.createQuotation(
      rfq.id,
      supplierB.id,
      [{ rfq_line: rfqLine.id, unit_price: "4.8000", quantity: "100" }],
      { delivery_days: 3 }
    );

    rfq = await p6.recordRfqResponse(rfq, supplierA.id, quoteA.id);
    expect(rfq.status).toBe("responses_pending");
    rfq = await p6.recordRfqResponse(rfq, supplierB.id, quoteB.id);
    expect(rfq.status).toBe("responses_received");

    // Муқоиса: формула ШАФФОФ, ҳеҷ auto-award.
    const comparison = await p6.comparison(rfq.id);
    expect(comparison.auto_award).toBe(false);
    expect(comparison.formula).toContain("score");
    expect(comparison.formula).toContain("min_total/total");
    expect(Object.keys(comparison.weights).sort()).toEqual(["delivery", "price", "rating"]);
    expect(comparison.rows).toHaveLength(2);
    // Сатрҳо аз рӯи score мураттабанд — беҳтарин дар аввал.
    const best = Number(firstOf(comparison.rows, "comparison.rows").score);
    for (const row of comparison.rows) {
      expect(best).toBeGreaterThanOrEqual(Number(row.score));
    }

    // Award: интихоби одам — сатри нархномаи A.
    const freshQuoteA = await p6.quotation(quoteA.id);
    // 100 × 4.5 — ҷамъи нархномаро ҳам сервер ҳисоб кардааст.
    expect(Number(freshQuoteA.total)).toBeCloseTo(450);
    const award = await p6.awardRfq(rfq, warehouse.id, [
      { quotation_line: firstOf(freshQuoteA.lines, "quoteA.lines").id },
    ]);
    expect(award.rfq.status).toBe("awarded");
    const order = firstOf(award.orders, "award.orders");
    expect(order.status).toBe("draft");
    expect(order.supplier).toBe(supplierA.id);
    expect(Number(order.total_amount)).toBeCloseTo(450);

    // Sourcing ба PR баргашт: сатр пурра sourced, худи PR fully_sourced.
    const sourcedPr = await p6.purchaseRequest(pr.id);
    expect(sourcedPr.status).toBe("fully_sourced");
    expect(Number(firstOf(sourcedPr.lines, "pr.lines").sourced_quantity)).toBeCloseTo(100);

    // Нархномаи бурднок selected, мағлуб ошкоро rejected.
    expect((await p6.quotation(quoteA.id)).status).toBe("selected");
    expect((await p6.quotation(quoteB.id)).status).toBe("rejected");
  });

  test("rejects an award that exceeds the RFQ line quantity", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const supplier = await p6.approvedSupplier();

    let rfq = await p6.issueRfq(
      await p6.createRfq([{ material: material.id, quantity: "10", unit: unit.id }], [supplier.id])
    );
    const rfqLine = firstOf(rfq.lines, "rfq.lines");
    const quote = await p6.createQuotation(rfq.id, supplier.id, [
      { rfq_line: rfqLine.id, unit_price: "2.0000", quantity: "10" },
    ]);
    rfq = await p6.recordRfqResponse(rfq, supplier.id, quote.id);

    const freshQuote = await p6.quotation(quote.id);
    const overAward = await p6.raw(
      "POST",
      `/api/v1/procurement/rfqs/${rfq.id}/award/`,
      p6.withVersion(
        {
          warehouse: warehouse.id,
          // 25 > 10 — ҳимояи over-award (`QuotationAwardInvalid`).
          selections: [
            { quotation_line: firstOf(freshQuote.lines, "quote.lines").id, quantity: "25" },
          ],
        },
        rfq.row_version
      )
    );
    expect(overAward.status).toBe(422);
    // RFQ ҳанӯз awarded нашуд — award-и нокомшуда чизе нанавишт.
    expect((await p6.rfq(rfq.id)).status).toBe("responses_received");
  });
});
