// Таҳлили CSV-и воридоти буҷет — функсияҳои СОФ, бе DOM ва бе шабака.

import { describe, expect, it } from "vitest";
import {
  BUDGET_IMPORT_COLUMNS,
  buildImportRows,
  hasCostCodeColumn,
  parseCsv,
  suggestMapping,
} from "../csv";

describe("parseCsv", () => {
  it("сарлавҳа ва сатрҳоро бо ҷудокунандаи вергул мешиносад", () => {
    const parsed = parseCsv("cost_code,description,amount\n01,Бетон,85000.00\n");
    expect(parsed.headers).toEqual(["cost_code", "description", "amount"]);
    expect(parsed.rows).toEqual([["01", "Бетон", "85000.00"]]);
  });

  it("ҷудокунандаи нуқтавергулро аз сатри сарлавҳа муайян мекунад", () => {
    const parsed = parseCsv("cost_code;amount\n01;85000,00");
    expect(parsed.headers).toEqual(["cost_code", "amount"]);
    expect(parsed.rows).toEqual([["01", "85000,00"]]);
  });

  it("нохунакҳо ва вергули дохилиро нигоҳ медорад", () => {
    const parsed = parseCsv('cost_code,description\n01,"Бетон, М300"');
    expect(parsed.rows[0]).toEqual(["01", "Бетон, М300"]);
  });

  it("нохунаки дукарата ба як нохунак табдил меёбад", () => {
    const parsed = parseCsv('a\n"он ""калон"" аст"');
    expect(parsed.rows[0]).toEqual(['он "калон" аст']);
  });

  it("сатри холии охири файлро намепартояд ба ҳисоб", () => {
    const parsed = parseCsv("cost_code\n01\n\n");
    expect(parsed.rows).toEqual([["01"]]);
  });

  it("BOM-и Excel-ро аз номи сутуни аввал тоза мекунад", () => {
    const parsed = parseCsv("﻿cost_code,amount\n01,1.00");
    expect(parsed.headers[0]).toBe("cost_code");
  });
});

describe("suggestMapping", () => {
  it("танҳо мутобиқати ДАҚИҚро пешниҳод мекунад", () => {
    const mapping = suggestMapping(["Cost Code", "Нарх", "amount"]);
    expect(mapping[0]).toBe("cost_code");
    // «Нарх» ҳадс зада намешавад — сутуни хатои бесадо аз ҳама бадтар аст.
    expect(mapping[1]).toBe("");
    expect(mapping[2]).toBe("amount");
  });

  it("як сутуни backend-ро ду маротиба пайваст намекунад", () => {
    const mapping = suggestMapping(["amount", "amount"]);
    expect(mapping[0]).toBe("amount");
    expect(mapping[1]).toBe("");
  });

  it("ҳамаи сутунҳои маълуми backend-ро мешиносад", () => {
    const mapping = suggestMapping([...BUDGET_IMPORT_COLUMNS]);
    expect(Object.values(mapping)).toEqual([...BUDGET_IMPORT_COLUMNS]);
  });
});

describe("buildImportRows", () => {
  it("танҳо сутунҳои пайвастшударо мефиристад ва ячейкаи холиро мепартояд", () => {
    const parsed = parseCsv("cost_code,skip,amount\n01,x,\n02,y,5.00");
    const mapping = { 0: "cost_code", 1: "", 2: "amount" } as const;
    expect(buildImportRows(parsed, { ...mapping })).toEqual([
      { cost_code: "01" },
      { cost_code: "02", amount: "5.00" },
    ]);
  });

  it("бе сутуни `cost_code` воридот омода нест", () => {
    expect(hasCostCodeColumn({ 0: "amount" })).toBe(false);
    expect(hasCostCodeColumn({ 0: "cost_code" })).toBe(true);
  });
});
