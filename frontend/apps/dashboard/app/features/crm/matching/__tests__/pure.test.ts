// Тестҳои функсияҳои СОФи домени matching ва unit-interests.
//
// Ин ҷо ҳеҷ компонент render намешавад: ҳамаи ин функсияҳо қарордоди БАРҚИЯИ
// байни backend ва UI-ро иҷро мекунанд ва хатои онҳо ба саҳифаи вайроншуда,
// на ба сатри нодурусти матн меорад.

import { describe, expect, it } from "vitest";
import { normalizeCreated } from "@buildhub/api-client";
import { UNIT_STATUSES, type CrmUnitInterest } from "@buildhub/types";
import { labelled, matchReasonKey, reasonDetail } from "../reasons";
import {
  decodeStatuses,
  decodeWeights,
  encodeStatuses,
  encodeWeights,
  hasUsableWeights,
} from "../searchState";
import { displayPrice } from "../unitFacts";
import { featureCodes } from "../LeadPreferencesPanel";
import { isForceable } from "../../unit-interests/AddInterestDialog";
import { isSnapshotEmpty } from "../../unit-interests/InterestSnapshot";
import { apiError, makeReason, makeUnit } from "./_fixtures";

// --- сабабҳо -----------------------------------------------------------------

/** `t`-и оддии тестӣ: воҳиди масоҳат — ягона калиде, ки `reasonDetail` мехоҳад. */
const translate = (key: string): string =>
  key === "crm.matching.unit.areaUnit" ? "м²" : key;

describe("reasonDetail", () => {
  it("shows exactly the parameters that matter for the code", () => {
    expect(
      reasonDetail(makeReason("price_above", { delta: "5000.00", price: "1.00", currency: "TJS" }), translate)
    ).toBe("5000.00 TJS");
  });

  it("appends the unit of measure where the backend implies one", () => {
    expect(reasonDetail(makeReason("area_below", { delta: "7.50", area: "60.00" }), translate)).toBe(
      "7.50 м²"
    );
  });

  it("never converts money to a number", () => {
    // 17 рақам: `Number("99999999999999999")` дақиқиро гум мекунад.
    const huge = "99999999999999999.99";
    expect(reasonDetail(makeReason("price_in_range", { price: huge, currency: "TJS" }), translate)).toBe(
      `${huge} TJS`
    );
  });

  it("joins the list of missing feature codes", () => {
    expect(
      reasonDetail(
        makeReason("features_partial", { missing: [], missing_text: "balcony, parking" }),
        translate
      )
    ).toBe("balcony, parking");
  });

  it("returns nothing for a reason that carries no number", () => {
    expect(reasonDetail(makeReason("project_mismatch"), translate)).toBe("");
    expect(reasonDetail(makeReason("price_unknown", { currency: "TJS" }), translate)).toBe("");
  });

  it("returns nothing for an unknown code — the server message already has the numbers", () => {
    expect(reasonDetail(makeReason("brand_new_factor", { delta: 5 }), translate)).toBe("");
  });

  it("builds the stable i18n key from the reason code", () => {
    expect(matchReasonKey("price_above")).toBe("crm.matching.reason.price_above");
  });
});

describe("labelled", () => {
  it("joins a translated label with a server value in one place", () => {
    expect(labelled("Ёфт шуд", 12)).toBe("Ёфт шуд: 12");
    expect(labelled("Хол", "63 / 100")).toBe("Хол: 63 / 100");
  });
});

// --- ҳолати ҷустуҷӯ дар URL --------------------------------------------------

describe("decodeStatuses", () => {
  it("keeps only statuses the inventory really has", () => {
    expect(decodeStatuses("available,not_a_status,reserved", UNIT_STATUSES)).toEqual([
      "available",
      "reserved",
    ]);
  });

  it("drops duplicates and empty parts", () => {
    expect(decodeStatuses("available,,available", UNIT_STATUSES)).toEqual(["available"]);
  });

  it("round-trips through the URL", () => {
    const original = ["available", "booked"];
    expect(decodeStatuses(encodeStatuses(original), UNIT_STATUSES)).toEqual(original);
  });
});

describe("decodeWeights", () => {
  it("accepts only the factors the backend declares", () => {
    expect(decodeWeights("price:3,unknown:9,area:1")).toEqual({ price: 3, area: 1 });
  });

  it("rejects negative and non-numeric values", () => {
    expect(decodeWeights("price:-1,area:abc,rooms:2")).toEqual({ rooms: 2 });
  });

  it("round-trips and keeps the declared factor order", () => {
    expect(encodeWeights({ area: 1, price: 3 })).toBe("price:3,area:1");
  });

  it("treats an all-zero set as «nothing to send»", () => {
    // Сервер ҷамъи сифрро бо `zero_total` рад мекунад; UI бояд умуман
    // `weights` нафиристад ва пешфарзи серверро гирад.
    expect(hasUsableWeights({ price: 0, area: 0 })).toBe(false);
    expect(hasUsableWeights({ price: 0, area: 1 })).toBe(true);
  });
});

// --- нархи намоиш ------------------------------------------------------------

describe("displayPrice", () => {
  it("follows the same order the matching engine uses", () => {
    expect(displayPrice(makeUnit({ final_price: "100.00", current_price: "90.00" }))).toBe(
      "100.00"
    );
    expect(
      displayPrice(makeUnit({ final_price: null, current_price: "90.00", base_price: "80.00" }))
    ).toBe("90.00");
    expect(
      displayPrice(makeUnit({ final_price: null, current_price: null, base_price: "80.00" }))
    ).toBe("80.00");
    expect(
      displayPrice(makeUnit({ final_price: null, current_price: null, base_price: null }))
    ).toBeNull();
  });
});

// --- хусусиятҳои дархостшуда -------------------------------------------------

describe("featureCodes", () => {
  it("survives any shape the JSON field may hold", () => {
    expect(featureCodes(["balcony", " parking ", "", 7, null])).toEqual(["balcony", "parking"]);
    expect(featureCodes("balcony")).toEqual([]);
    expect(featureCodes(null)).toEqual([]);
    expect(featureCodes({ balcony: true })).toEqual([]);
  });
});

// --- сиёсати объекти фурӯхта/бойгонишуда -------------------------------------

describe("isForceable", () => {
  it("is true only when the server itself says the refusal can be overridden", () => {
    expect(isForceable(apiError(409, "unit_not_available", {
      unit_id: "u-1",
      status: "sold",
      reason: "unit_closed",
      forceable: true,
      force_permission: "crm_unit_interest.manage",
    }))).toBe(true);
  });

  it("is false for an archived unit — force never helps there", () => {
    expect(isForceable(apiError(409, "unit_not_available", {
      unit_id: "u-1",
      status: "archived",
      reason: "unit_archived",
      forceable: false,
    }))).toBe(false);
  });

  it("is false for validation arrays and for non-API errors", () => {
    const validation = apiError(400, "validation_error", [
      { field: "unit", code: "required", message: "" },
    ]);
    expect(isForceable(validation)).toBe(false);
    expect(isForceable(new Error("network"))).toBe(false);
    expect(isForceable(null)).toBe(false);
  });
});

// --- нусхаи лаҳза ------------------------------------------------------------

describe("isSnapshotEmpty", () => {
  it("recognises the empty JSON default the model may still hold", () => {
    expect(isSnapshotEmpty({}, {})).toBe(true);
    expect(isSnapshotEmpty({ currency: "TJS" }, {})).toBe(false);
    expect(isSnapshotEmpty({}, { number: "101" })).toBe(false);
  });
});

// --- қарордоди ҷавоби сохтани таваҷҷуҳ ---------------------------------------

describe("normalizeCreated", () => {
  const row: CrmUnitInterest = {
    id: "i-1",
    lead: "l-1",
    opportunity: null,
    contact: "c-1",
    unit: "u-1",
    interest_level: "interested",
    source: "manual",
    note: "",
    quoted_price: null,
    quoted_currency: "TJS",
    price_snapshot: {},
    unit_snapshot: {},
    is_primary: false,
    is_active: true,
    rejected_at: null,
    rejection_reason: "",
    created_by: null,
    created_at: "2026-07-01T10:00:00Z",
    updated_at: "2026-07-01T10:00:00Z",
    row_version: 1,
  };

  it("accepts the flat body the view actually returns", () => {
    const result = normalizeCreated({
      ...row,
      warnings: [{ code: "unit_busy", status: "reserved", message: "..." }],
    });
    expect(result.id).toBe("i-1");
    expect(result.warnings).toHaveLength(1);
  });

  it("accepts the wrapped body the OpenAPI schema declares", () => {
    const result = normalizeCreated({ unit_interest: row, warnings: [] });
    expect(result.id).toBe("i-1");
    expect(result.warnings).toEqual([]);
  });

  it("drops malformed warnings instead of rendering broken rows", () => {
    const result = normalizeCreated({ ...row, warnings: [{ code: "x" }, null, "boom"] });
    expect(result.warnings).toEqual([]);
  });

  it("throws a clear error when the body matches neither shape", () => {
    expect(() => normalizeCreated({ detail: "nope" })).toThrow();
    expect(() => normalizeCreated("nope")).toThrow();
  });
});
