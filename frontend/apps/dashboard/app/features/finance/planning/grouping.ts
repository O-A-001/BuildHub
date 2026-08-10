// Гурӯҳбандии сатрҳои буҷет аз рӯи коди хароҷот — функсияҳои СОФ.
//
// *** ЧАРО ИН ҶО ҲЕҶ ҶАМЪ НЕСТ ***
// Гурӯҳ танҳо сатрҳоро ҶОЙ БА ҶОЙ мекунад ва ШУМОРАи онҳоро медиҳад. Ҷамъи
// маблағ ҳисоб намешавад: ҷамъи ҳақиқӣ дар сарлавҳаи буҷет (`total_budget`,
// `grand_total`) аз СЕРВЕР меояд, ва ҷамъи дуюми браузерӣ ҳатман рӯзе бо он
// фарқ мекард (яклухт, захира, round-и Decimal).

import type { BudgetLine, CostCodeTreeNode } from "@buildhub/types";
import { flattenCostCodes } from "../hooks";

export interface BudgetLineGroup {
  costCodeId: string;
  /** `код — ном`, ё сатри холӣ агар дарахт ҳанӯз бор нашуда бошад. */
  label: string;
  lines: BudgetLine[];
}

/** `id -> "код — ном"` аз дарахти сервер. */
export function costCodeLabels(nodes: readonly CostCodeTreeNode[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const flat of flattenCostCodes(nodes)) {
    map.set(flat.id, flat.name === "" ? flat.code : `${flat.code} — ${flat.name}`);
  }
  return map;
}

/**
 * Сатрҳоро аз рӯи `cost_code` гурӯҳ мекунад.
 *
 * Тартиби гурӯҳҳо ҳамон тартибест, ки сервер сатрҳоро дод (`sort_order`) —
 * тартиби нави алифбоӣ рӯйхати корбарро бесабаб мешуфт.
 */
export function groupBudgetLines(
  lines: readonly BudgetLine[],
  labels: ReadonlyMap<string, string>
): BudgetLineGroup[] {
  const groups: BudgetLineGroup[] = [];
  const index = new Map<string, BudgetLineGroup>();

  for (const line of lines) {
    const existing = index.get(line.cost_code);
    if (existing !== undefined) {
      existing.lines.push(line);
      continue;
    }
    const group: BudgetLineGroup = {
      costCodeId: line.cost_code,
      label: labels.get(line.cost_code) ?? "",
      lines: [line],
    };
    index.set(line.cost_code, group);
    groups.push(group);
  }

  return groups;
}
