// §27.1 — давраи ҳаёти таъминкунанда.
//
// create -> submit-for-review -> approve (аз номи ТАСДИҚКУНАНДА, ҷудоии
// вазифа) -> suspend -> reactivate. Матритсаи гузаришҳо дар
// `services_suppliers.TRANSITIONS` аст — ин ҷо ҳамон занҷири воқеӣ бо
// версияҳои optimistic locking пеш меравад.
// Таъминкунандаи БЛОКШУДА ҳуҷҷати нав гирифта наметавонад: RFQ ва PO ҳарду
// 422 `supplier_blocked` медиҳанд (`ensure_supplier_usable`).

import { PROCUREMENT_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("supplier lifecycle", () => {
  test("drives a supplier from draft to approved, suspended and back", async ({ p6 }) => {
    const created = await p6.createSupplier();
    expect(created.status).toBe("draft");
    // Коди SUP-… autogen аст — клиент онро намефиристад.
    expect(created.supplier_code).toMatch(/^SUP-\d{6}$/);

    const pending = await p6.submitSupplierForReview(created);
    expect(pending.status).toBe("pending_review");

    // Тасдиқ аз номи корбари ДУЮМ (self_approval_allowed=false дар танзимот).
    const approved = await p6.approveSupplierAsApprover(pending);
    expect(approved.status).toBe("approved");

    const suspended = await p6.suspendSupplier(approved, "e2e: санҷиши боздошт");
    expect(suspended.status).toBe("suspended");

    // suspended -> approved — реактиватсия тавассути ҳамон action-и approve.
    const reactivated = await p6.reactivateSupplier(suspended);
    expect(reactivated.status).toBe("approved");
  });

  test("requires a reason to suspend a supplier", async ({ p6 }) => {
    const supplier = await p6.approvedSupplier();
    // Боздошт БЕ сабаб рад мешавад (`REASON_REQUIRED` дар services_suppliers).
    const rejected = await p6.raw(
      "POST",
      `${PROCUREMENT_API}/suppliers/${supplier.id}/suspend/`,
      { expected_version: supplier.row_version }
    );
    expect(rejected.status).toBeGreaterThanOrEqual(400);
    expect(rejected.status).toBeLessThan(500);
    // Ҳолат бетағйир монд.
    const stored = await p6.supplier(supplier.id);
    expect(stored.status).toBe("approved");
  });

  test("rejects RFQ and PO for a blocked supplier with 422", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    const blocked = await p6.blockSupplier(await p6.createSupplier());
    expect(blocked.status).toBe("blocked");

    // RFQ бо даъвати таъминкунандаи блокшуда — 422 ва ҲЕҶ сатре сохта намешавад.
    //
    // *** ЧАРО САТРҲОИ ВОҚЕӢ, НА `lines: []` ***
    // Ин ҷо `lines: []` фиристода мешуд ва тест сурх шуд: сарҳад акнун холӣ
    // будани `lines`-ро дар қабати serializer рад мекунад —
    //     400 validation_error · lines.non_field_errors · "This list may not be empty"
    // ва то дарвозаи таъминкунанда умуман намерасад. Ин рафтори ДУРУСТ аст:
    // RFQ бе сатр маъно надорад. Вале он тестро БЕМАЪНО мекард — 422-и
    // интизоршуда ҳеҷ гоҳ рух дода наметавонист ва «блокшуда» санҷида
    // намешуд. Бо сатрҳои дуруст санҷиш маҳз ба он чизе мерасад, ки номаш
    // мегӯяд.
    const rfqRejected = await p6.raw("POST", `${PROCUREMENT_API}/rfqs/`, {
      currency: "TJS",
      lines: [{ material: material.id, quantity: "5", unit: unit.id }],
      suppliers: [blocked.id],
    });
    expect(rfqRejected.status).toBe(422);
    expect(p6ErrorCodeOf(rfqRejected.text), rfqRejected.text).toBe("supplier_blocked");

    // PO-и draft сохта мешавад, вале submit аз дарвозаи usable намегузарад.
    const draft = await p6.createPurchaseOrder(blocked.id, warehouse.id, [
      { material: material.id, quantity: "5", unit: unit.id, unit_price: "1.0000" },
    ]);
    const submitRejected = await p6.raw(
      "POST",
      `${PROCUREMENT_API}/purchase-orders/${draft.id}/submit/`,
      { expected_version: draft.row_version }
    );
    expect(submitRejected.status).toBe(422);
    expect(p6ErrorCodeOf(submitRejected.text), submitRejected.text).toBe("supplier_blocked");
  });
});
