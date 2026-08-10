// Тестҳои қабати доимиҳо: матритсаи амалҳо, тавсифи огоҳиҳо ва ҷамъи
// ПЕШНАМОИШИ пул. Ҳеҷ React ин ҷо нест — файл маҳз барои ҳамин ҷудо шудааст.

import { describe, expect, it } from "vitest";
import {
  CHANGE_TYPES,
  COST_BASES,
  FINANCE_ALERT_CODES,
  FINANCE_REPORT_SLUGS,
} from "@buildhub/types/src/finance";
import {
  COST_BASIS_DEFAULT,
  COST_FILTER_DEFAULTS,
  FINANCE_ALERT_SPECS,
  changeOrderActionsFor,
  costActionsFor,
  financeRoutes,
  isChangeOrderEditable,
  isCostAllocatable,
  isCostEditable,
  isNegativeDecimal,
  minorToMoney,
  moneyToMinor,
  sumMoneyPreview,
  toQuery,
  transferActionsFor,
} from "../constants";

const ALL = (): boolean => true;
const NONE = (): boolean => false;
const only =
  (...codes: string[]) =>
  (code: string): boolean =>
    codes.includes(code);

describe("ченакҳои ҶУДО", () => {
  it("филтри `basis` ҳеҷ гоҳ холӣ намемонад", () => {
    // Рӯйхати «ҳама ченакҳо» маҳз он ҷоест, ки корбар се сатри як хариди
    // ягонаро бешуурона ҷамъ мекард.
    expect(COST_FILTER_DEFAULTS.basis).toBe(COST_BASIS_DEFAULT);
    expect(COST_FILTER_DEFAULTS.basis).not.toBe("");
    expect(COST_BASES).toContain(COST_FILTER_DEFAULTS.basis);
  });

  it("филтрҳои холӣ ба сервер намераванд, вале ченак меравад", () => {
    const query = toQuery({ ...COST_FILTER_DEFAULTS, project: "prj-1" });
    expect(query).toEqual({ basis: "actual", project: "prj-1" });
    expect(query.status).toBeUndefined();
  });
});

describe("матритсаи амалҳои транзаксияи хароҷот", () => {
  it("`pending` танҳо post дорад, `posted` танҳо reverse", () => {
    expect(costActionsFor("pending", ALL).map((spec) => spec.action)).toEqual(["post"]);
    expect(costActionsFor("posted", ALL).map((spec) => spec.action)).toEqual(["reverse"]);
  });

  it("сатри `reversed` тағйирнопазир аст", () => {
    expect(costActionsFor("reversed", ALL)).toEqual([]);
    expect(isCostEditable("reversed")).toBe(false);
    expect(isCostAllocatable("reversed")).toBe(false);
  });

  it("таҳрир ТАНҲО дар `pending`", () => {
    expect(isCostEditable("pending")).toBe(true);
    expect(isCostEditable("posted")).toBe(false);
  });

  it("сторно сабабро ҲАТМӢ мекунад ва бебозгашт аст", () => {
    const [reverse] = costActionsFor("posted", ALL);
    expect(reverse?.requiresReason).toBe(true);
    expect(reverse?.danger).toBe(true);
  });

  it("бе иҷозат ҳеҷ тугма нест", () => {
    expect(costActionsFor("pending", NONE)).toEqual([]);
  });
});

describe("матритсаи амалҳои интиқол", () => {
  it("тасдиқ ваколати БУҶЕТ мехоҳад, на `manage_cost`", () => {
    // Вагарна ҳамон корманд хароҷотро аз коди пуршуда ба коди озод мебурд.
    const [approve] = transferActionsFor("draft", ALL);
    expect(approve?.permission).toBe("finance.approve_budget");
    expect(transferActionsFor("draft", only("finance.manage_cost"))).toEqual([]);
  });

  it("татбиқ танҳо пас аз тасдиқ", () => {
    expect(transferActionsFor("draft", ALL).map((spec) => spec.action)).toEqual(["approve"]);
    expect(transferActionsFor("approved", ALL).map((spec) => spec.action)).toEqual(["apply"]);
    expect(transferActionsFor("applied", ALL)).toEqual([]);
  });
});

describe("матритсаи амалҳои фармоиши тағйирот", () => {
  it("татбиқ ТАНҲО аз `approved` меояд", () => {
    expect(changeOrderActionsFor("approved", ALL).map((spec) => spec.action)).toContain("apply");
    for (const status of ["draft", "submitted", "under_review", "rejected"] as const) {
      expect(changeOrderActionsFor(status, ALL).map((spec) => spec.action)).not.toContain("apply");
    }
  });

  it("`implemented` ва `cancelled` ҳеҷ амал надоранд — татбиқ ЯК бор аст", () => {
    expect(changeOrderActionsFor("implemented", ALL)).toEqual([]);
    expect(changeOrderActionsFor("cancelled", ALL)).toEqual([]);
  });

  it("татбиқ ваколати ТАСДИҚро мехоҳад, на `manage`", () => {
    // `apply` маҳз он амалест, ки пулро ҳаракат медиҳад.
    const apply = changeOrderActionsFor("approved", ALL).find((spec) => spec.action === "apply");
    expect(apply?.permission).toBe("finance.approve_change_order");
    expect(
      changeOrderActionsFor("approved", only("finance.manage_change_order")).map(
        (spec) => spec.action
      )
    ).toEqual(["cancel"]);
  });

  it("рад ва бекор кардан сабабро ҲАТМӢ мекунанд", () => {
    const submitted = changeOrderActionsFor("submitted", ALL);
    expect(submitted.find((spec) => spec.action === "reject")?.requiresReason).toBe(true);
    expect(submitted.find((spec) => spec.action === "cancel")?.requiresReason).toBe(true);
  });

  it("таҳрир ТАНҲО дар `draft`", () => {
    expect(isChangeOrderEditable("draft")).toBe(true);
    expect(isChangeOrderEditable("approved")).toBe(false);
  });
});

describe("тавсифи огоҳиҳо", () => {
  it("ҳар нӯҳ коди backend тавсифи худро дорад", () => {
    for (const code of FINANCE_ALERT_CODES) {
      expect(FINANCE_ALERT_SPECS[code]).toBeDefined();
      expect(FINANCE_ALERT_SPECS[code].code).toBe(code);
    }
    expect(Object.keys(FINANCE_ALERT_SPECS)).toHaveLength(FINANCE_ALERT_CODES.length);
  });

  it("огоҳии буҷет ба саҳифаи пешбинии ҳамон лоиҳа истинод мекунад", () => {
    const href = FINANCE_ALERT_SPECS.budget_overrun.href({ project_id: "prj-9" });
    expect(href).toBe(financeRoutes.projectForecast("prj-9"));
  });

  it("бе ID истинод сохта намешавад (ҳеҷ `/undefined`)", () => {
    expect(FINANCE_ALERT_SPECS.overdue_invoice.href({})).toBeNull();
    expect(FINANCE_ALERT_SPECS.contract_nearing_limit.href({ contract_id: null })).toBeNull();
  });

  it("хароҷоти тақсимнашуда ба саҳифаи худи мо бо филтри лоиҳа меравад", () => {
    expect(FINANCE_ALERT_SPECS.unallocated_cost.href({ project_id: "prj-2" })).toBe(
      "/finance/costs?project=prj-2"
    );
  });
});

describe("ҷамъи ПЕШНАМОИШИ пул (BigInt, на float)", () => {
  it("сатрро ба тин ва баръакс дуруст мегардонад", () => {
    expect(moneyToMinor("1000.00")).toBe(100000n);
    expect(moneyToMinor("-5.5")).toBe(-550n);
    expect(moneyToMinor("7")).toBe(700n);
    expect(minorToMoney(100000n)).toBe("1000.00");
    expect(minorToMoney(-550n)).toBe("-5.50");
    expect(minorToMoney(5n)).toBe("0.05");
  });

  it("сатри нодурустро рад мекунад, на ба `NaN` табдил медиҳад", () => {
    expect(moneyToMinor("")).toBeNull();
    expect(moneyToMinor("1.234")).toBeNull();
    expect(moneyToMinor("abc")).toBeNull();
    expect(sumMoneyPreview(["1.00", "oops"])).toBeNull();
  });

  it("`0.1 + 0.2` маҳз `0.30` медиҳад — ҳеҷ хатогии float", () => {
    expect(sumMoneyPreview(["0.10", "0.20"])).toBe("0.30");
  });

  it("ҷамъи сатрҳо аз манбаъ гузашта наметавонад — санҷиш имконпазир аст", () => {
    // ИНВАРИАНТ: `Σ allocations ≤ transaction.amount`.
    const source = moneyToMinor("1000.00");
    expect(moneyToMinor(sumMoneyPreview(["600.00", "400.00"]) ?? "")).toBe(source);
    const over = moneyToMinor(sumMoneyPreview(["600.00", "400.01"]) ?? "");
    expect(over === null || source === null ? false : over > source).toBe(true);
  });

  it("тақсими ҚИСМАН иҷозат аст (камтар аз манбаъ)", () => {
    const source = moneyToMinor("1000.00");
    const partial = moneyToMinor(sumMoneyPreview(["250.00"]) ?? "");
    expect(partial === null || source === null ? false : partial < source).toBe(true);
  });
});

describe("аломати рақами Decimal", () => {
  it("`VAC`-и манфиро бе `parseFloat` мешиносад", () => {
    expect(isNegativeDecimal("-50000.00")).toBe(true);
    expect(isNegativeDecimal("0.00")).toBe(false);
    expect(isNegativeDecimal(null)).toBe(false);
  });
});

describe("роҳҳо", () => {
  it("зерсаҳифаҳои лоиҳа ҳамон сохтори меню доранд", () => {
    expect(financeRoutes.projectForecast("p1")).toBe("/finance/projects/p1/forecast");
    expect(financeRoutes.projectCashFlow("p1")).toBe("/finance/projects/p1/cash-flow");
    expect(financeRoutes.changeOrder("c1")).toBe("/finance/change-orders/c1");
  });

  it("каталог ҳамаи даҳ slug-и backend-ро мешиносад", () => {
    expect(FINANCE_REPORT_SLUGS).toHaveLength(10);
    expect(CHANGE_TYPES.length).toBeGreaterThan(0);
  });
});
