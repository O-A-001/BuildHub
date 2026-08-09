// §27.21 — ихтилофи версия (409 `stale_version`) дар Phase 6.
//
// Ду хониш, ду навис: актори аввал версияи N-ро мебинад, актори дигар онро
// ба N+1 мебарорад, пешниҳоди кӯҳна бо N бояд 409 гирад ва ҲЕҶ ЧИЗРО
// нанависад. Тег `@slow-ci` дар номи тест: `E2E_CPU_THROTTLE` тирезаи байни
// хондан ва навиштанро васеъ мекунад ва маҳз ҳамин race-ро ошкор менамояд.

import { PROCUREMENT_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("phase 6 optimistic locking", () => {
  test("rejects a stale supplier write with 409 and writes nothing @slow-ci", async ({ p6 }) => {
    // Актори аввал версияи N-ро мебинад.
    const supplier = await p6.createSupplier();
    const staleVersion = supplier.row_version;

    // «Актори дигар» версияро ба N+1 мебарорад (draft -> pending_review).
    const bumped = await p6.submitSupplierForReview(supplier);
    expect(bumped.row_version).toBeGreaterThan(staleVersion);
    expect(bumped.status).toBe("pending_review");

    // Пешниҳоди кӯҳна бо версияи N — 409 `stale_version`.
    const stale = await p6.raw(
      "POST",
      `${PROCUREMENT_API}/suppliers/${supplier.id}/block/`,
      { expected_version: staleVersion, reason: "e2e: пешниҳоди кӯҳна" }
    );
    expect(stale.status).toBe(409);
    expect(p6ErrorCodeOf(stale.text), stale.text).toBe("stale_version");

    // Дар backend ҳамон N+1 ва ҳамон ҳолат монд — навиштани кӯҳна рад шуд.
    const stored = await p6.supplier(supplier.id);
    expect(stored.row_version).toBe(bumped.row_version);
    expect(stored.status).toBe("pending_review");
  });
});
