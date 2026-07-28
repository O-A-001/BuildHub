// Тестҳои ёрдамчиёни СОФи харитаи воридот.
//
// Ин қоидаҳо нусхаи `services_imports.py` мебошанд ва маҳз онҳо муайян
// мекунанд, ки тугмаи «Оғоз» фаъол мешавад ё не. Санҷиши онҳо бе render
// имконпазир аст — ва маҳз барои ҳамин функсияҳо соф навишта шудаанд.

import { describe, expect, it } from "vitest";
import {
  SKIP_FIELD,
  canCancelImport,
  duplicateFields,
  fieldsFor,
  formulaRiskColumns,
  hasIdentityColumn,
  identityFieldsFor,
  initialMapping,
  isTerminalImport,
  looksLikeFormula,
  mappedColumnCount,
  toMappingBody,
} from "../mapping";
import { makeImportJob } from "./_support";

describe("initialMapping", () => {
  it("uses the server suggestion for every header", () => {
    const state = initialMapping(makeImportJob());

    expect(state.columns).toEqual({ "ном": SKIP_FIELD, "телефон": "primary_phone" });
    expect(state.overwrite).toEqual([]);
  });

  it("prefers the confirmed mapping over a fresh suggestion", () => {
    const job = makeImportJob({
      column_mapping: { columns: { "ном": "first_name" }, overwrite: ["first_name"] },
    });

    const state = initialMapping(job);

    // Корбар аллакай «ном -> first_name»-ро тасдиқ кардааст; пешниҳоди нав
    // набояд интихоби ӯро пӯшонад.
    expect(state.columns["ном"]).toBe("first_name");
    expect(state.columns["телефон"]).toBe("primary_phone");
    expect(state.overwrite).toEqual(["first_name"]);
  });

  it("keeps unmapped headers as an explicit skip", () => {
    const job = makeImportJob({
      preview: { headers: ["a", "b"], rows: [], suggested_mapping: { columns: {} } },
    });

    expect(initialMapping(job).columns).toEqual({ a: SKIP_FIELD, b: SKIP_FIELD });
  });
});

describe("duplicateFields", () => {
  it("reports a field mapped to two columns", () => {
    expect(duplicateFields({ a: "email", b: "email", c: "first_name" })).toEqual(["email"]);
  });

  it("ignores skipped columns", () => {
    expect(duplicateFields({ a: SKIP_FIELD, b: SKIP_FIELD })).toEqual([]);
  });
});

describe("hasIdentityColumn", () => {
  it("accepts a phone column for contacts", () => {
    expect(hasIdentityColumn({ a: "primary_phone" }, "contacts")).toBe(true);
  });

  it("accepts an email column for contacts", () => {
    expect(hasIdentityColumn({ a: "email" }, "contacts")).toBe(true);
  });

  it("rejects a mapping without phone or email", () => {
    expect(hasIdentityColumn({ a: "first_name", b: "city" }, "contacts")).toBe(false);
  });

  it("uses the lead-specific identity fields", () => {
    // Барои lead майдонҳо `contact_phone`/`contact_email` мебошанд — на
    // `primary_phone`, ки танҳо ба контакт тааллуқ дорад.
    expect(hasIdentityColumn({ a: "primary_phone" }, "leads")).toBe(false);
    expect(hasIdentityColumn({ a: "contact_email" }, "leads")).toBe(true);
  });
});

describe("toMappingBody", () => {
  it("drops skipped columns and unmapped overwrite entries", () => {
    const body = toMappingBody({
      columns: { a: "email", b: SKIP_FIELD, c: "first_name" },
      overwrite: ["first_name", "city"],
    });

    expect(body.columns).toEqual({ a: "email", c: "first_name" });
    // `city` дар харита нест — сервер онро бо `overwrite_unknown` рад мекард.
    expect(body.overwrite).toEqual(["first_name"]);
  });
});

describe("field catalogues", () => {
  it("exposes distinct field sets per target", () => {
    expect(fieldsFor("contacts")).toContain("primary_phone");
    expect(fieldsFor("contacts")).not.toContain("contact_phone");
    expect(fieldsFor("leads")).toContain("contact_phone");
  });

  it("exposes the identity fields per target", () => {
    expect(identityFieldsFor("contacts")).toEqual(["primary_phone", "email"]);
    expect(identityFieldsFor("leads")).toEqual(["contact_phone", "contact_email"]);
  });
});

describe("formula detection", () => {
  it("flags values Excel would treat as a formula", () => {
    expect(looksLikeFormula("=SUM(A1)")).toBe(true);
    expect(looksLikeFormula("+1")).toBe(true);
    expect(looksLikeFormula("-5")).toBe(true);
    expect(looksLikeFormula("@here")).toBe(true);
    expect(looksLikeFormula("Карим")).toBe(false);
    expect(looksLikeFormula("")).toBe(false);
  });

  it("names the columns that carry a risky value", () => {
    const columns = formulaRiskColumns([
      { name: "Карим", note: "=1+1" },
      { name: "@salim", note: "ok" },
    ]);

    expect(columns).toEqual(["name", "note"]);
  });
});

describe("status helpers", () => {
  it("treats every finished status as terminal", () => {
    for (const status of ["completed", "completed_with_errors", "failed", "cancelled", "expired"]) {
      expect(isTerminalImport(status)).toBe(true);
    }
    expect(isTerminalImport("processing")).toBe(false);
    expect(isTerminalImport("ready")).toBe(false);
  });

  it("allows cancelling only before processing starts", () => {
    expect(canCancelImport("ready")).toBe(true);
    expect(canCancelImport("uploaded")).toBe(true);
    // Аз `processing` сервер 409 медиҳад — тугма набояд фаъол бошад.
    expect(canCancelImport("processing")).toBe(false);
    expect(canCancelImport("completed")).toBe(false);
  });
});

describe("mappedColumnCount", () => {
  it("counts only real mappings", () => {
    expect(mappedColumnCount({ a: "email", b: SKIP_FIELD })).toBe(1);
  });
});
