// §27.6 — фармоиши харид (PO).
//
// submit -> approve (аз номи ТАСДИҚКУНАНДА) -> issue; пас аз issue таҳрири
// мустақим 422 мегирад (`ensure_order_editable`) ва тағйир ТАНҲО тавассути
// amendment бо сабаб меравад — snapshot-и пеш/баъдро сервер месозад ва
// ҷамъҳоро аз нав ҳисоб мекунад.

import { PROCUREMENT_API, expect, firstOf, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("purchase order", () => {
  test("drives a PO through submit, approve and issue, then amends it", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const supplier = await p6.approvedSupplier();

    const draft = await p6.createPurchaseOrder(supplier.id, warehouse.id, [
      { material: material.id, quantity: "50", unit: unit.id, unit_price: "10.0000" },
    ]);
    expect(draft.status).toBe("draft");
    expect(draft.number).toMatch(/^PO-\d{4}-\d{6}$/);
    // 50 × 10 — ҷамъ server-ҳисоб.
    expect(Number(draft.total_amount)).toBeCloseTo(500);

    const submitted = await p6.submitPurchaseOrder(draft);
    expect(submitted.status).toBe("submitted");
    const approved = await p6.approvePurchaseOrderAsApprover(submitted);
    expect(approved.status).toBe("approved");
    const issued = await p6.issuePurchaseOrder(approved);
    expect(issued.status).toBe("issued");
    expect(issued.issued_at).not.toBeNull();

    // Таҳрири мустақими фармоиши issued — 422 бо коди фаҳмо.
    const directEdit = await p6.raw(
      "PATCH",
      `${PROCUREMENT_API}/purchase-orders/${issued.id}/`,
      { delivery_terms: "e2e: кӯшиши таҳрир", expected_version: issued.row_version }
    );
    expect(directEdit.status).toBe(422);
    expect(p6ErrorCodeOf(directEdit.text), directEdit.text).toBe("business_rule_violation");

    // Amendment — роҳи расмии тағйир: сабаб + тағйири сатр, ҷамъ аз нав.
    const line = firstOf(issued.lines, "po.lines");
    const amended = await p6.amendPurchaseOrder(issued, {
      lines: [{ id: line.id, quantity: "60" }],
    });
    expect(amended.amendment.sequence).toBe(1);
    expect(amended.order.status).toBe("issued");
    // 60 × 10 — сервер ҷамъро аз рӯи сатри тағйирёфта аз нав ҳисоб кард.
    expect(Number(amended.order.total_amount)).toBeCloseTo(600);
    expect(amended.order.amendments).toHaveLength(1);
  });

  test("rejects an amendment on a draft order and requires a reason", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const supplier = await p6.approvedSupplier();
    const draft = await p6.createPurchaseOrder(supplier.id, warehouse.id, [
      { material: material.id, quantity: "5", unit: unit.id, unit_price: "2.0000" },
    ]);

    // Amendment танҳо барои фармоиши ISSUED аст.
    const amendDraft = await p6.raw(
      "POST",
      `${PROCUREMENT_API}/purchase-orders/${draft.id}/amend/`,
      { expected_version: draft.row_version, reason: "e2e", header: {}, lines: [] }
    );
    expect(amendDraft.status).toBe(422);
    expect(p6ErrorCodeOf(amendDraft.text), amendDraft.text).toBe("business_rule_violation");

    // Фармоиши бе сатр пешниҳод намешавад.
    const emptyOrder = await p6.createPurchaseOrder(supplier.id, warehouse.id, []);
    const submitEmpty = await p6.raw(
      "POST",
      `${PROCUREMENT_API}/purchase-orders/${emptyOrder.id}/submit/`,
      { expected_version: emptyOrder.row_version }
    );
    expect(submitEmpty.status).toBe(422);
    expect(p6ErrorCodeOf(submitEmpty.text), submitEmpty.text).toBe(
      "purchase_order_transition_invalid"
    );
  });
});
