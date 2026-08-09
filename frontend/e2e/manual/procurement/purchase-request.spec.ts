// §27.4 — дархости харид (PR).
//
// create бо сатрҳо (ҷамъи `total_estimated`-ро ТАНҲО сервер ҳисоб мекунад) ->
// submit -> approve аз номи ТАСДИҚКУНАНДА -> статус. Дархости бе сатр
// пешниҳод намешавад (`submit_request`: `no_lines`).

import { PROCUREMENT_API, expect, firstOf, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("purchase request", () => {
  test("creates, submits and approves a request with server-side totals", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();

    const created = await p6.createPurchaseRequest([
      { material: material.id, quantity: "100", unit: unit.id, estimated_price: "5.0000" },
    ]);
    expect(created.status).toBe("draft");
    expect(created.number).toMatch(/^PR-\d{4}-\d{6}$/);
    // 100 × 5.0000 — ҷамъро сервер ҳисоб кард, на клиент.
    expect(Number(created.total_estimated)).toBeCloseTo(500);
    expect(firstOf(created.lines, "pr.lines").sourced_quantity).toBe("0.000");

    const submitted = await p6.submitPurchaseRequest(created);
    // Бе сиёсати тасдиқ (policy) submit рост ба `submitted` меравад.
    expect(["submitted", "in_review"]).toContain(submitted.status);

    const approved = await p6.approvePurchaseRequestAsApprover(submitted);
    expect(approved.status).toBe("approved");
  });

  test("rejects submitting a request without lines", async ({ p6 }) => {
    const empty = await p6.createPurchaseRequest([]);
    expect(empty.status).toBe("draft");

    const rejected = await p6.raw(
      "POST",
      `${PROCUREMENT_API}/purchase-requests/${empty.id}/submit/`,
      { expected_version: empty.row_version }
    );
    expect(rejected.status).toBe(422);
    expect(p6ErrorCodeOf(rejected.text), rejected.text).toBe(
      "purchase_request_transition_invalid"
    );
    // Ҳолат бетағйир монд — гузариши нокомшуда чизе нанавишт.
    const stored = await p6.purchaseRequest(empty.id);
    expect(stored.status).toBe("draft");
  });
});
