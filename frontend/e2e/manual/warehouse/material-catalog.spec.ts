// §27.2 — феҳристи мавод: воҳид, табдили воҳидҳо, мавод, штрих-код.
//
// Калидҳои беназир (коди воҳид, SKU, қимати штрих-код) run-marker доранд;
// дубликат дар доираи ширкат 409 медиҳад (қарордоди `_check_unique` —
// Conflict, на 400-и DRF).

import { WAREHOUSE_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("material catalog", () => {
  test("creates a unit, a conversion, a material and a barcode", async ({ p6 }) => {
    const piece = await p6.createUnit();
    const box = await p6.createUnit({ name: "E2E қуттӣ" });

    // 1 қуттӣ = 10 дона — омили табдилро сервер нигоҳ медорад.
    const conversion = await p6.createUnitConversion(box.id, piece.id, "10");
    expect(Number(conversion.factor)).toBeCloseTo(10);

    const material = await p6.createMaterial(piece.id);
    expect(material.status).toBe("active");
    expect(material.base_unit).toBe(piece.id);

    const barcode = await p6.createBarcode(material.id);
    expect(barcode.material).toBe(material.id);
    expect(barcode.barcode_type).toBe("manual");
  });

  test("rejects duplicate SKU and duplicate barcode with 409", async ({ p6 }) => {
    const { unit, material } = await p6.materialWithUnit();

    // Дубликати SKU дар доираи ширкат — 409.
    const duplicateSku = await p6.raw("POST", `${WAREHOUSE_API}/materials/`, {
      sku: material.sku,
      name: "E2E дубликат",
      base_unit: unit.id,
      status: "active",
    });
    expect(duplicateSku.status).toBe(409);

    // Дубликати қимати штрих-код — низ 409.
    const barcode = await p6.createBarcode(material.id);
    const duplicateBarcode = await p6.raw("POST", `${WAREHOUSE_API}/material-barcodes/`, {
      material: material.id,
      value: barcode.value,
      barcode_type: "manual",
    });
    expect(duplicateBarcode.status).toBe(409);
    expect(p6ErrorCodeOf(duplicateBarcode.text), duplicateBarcode.text).toBe("conflict");
  });
});
