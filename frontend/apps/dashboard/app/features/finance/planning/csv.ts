// Таҳлили CSV барои воридоти сатрҳои буҷет — функсияҳои СОФ, бе React.
//
// *** ЧАРО ТАҲЛИЛ ДАР КЛИЕНТ, ВАЛЕ ВАЛИДАТСИЯ ДАР СЕРВЕР ***
// Клиент танҳо файлро ба ҷадвали САТРҲОИ МАТНӢ мешиканад ва сутунҳоро мувофиқи
// интихоби корбар ном мегузорад. Ҳеҷ рақам табдил намеёбад, ҳеҷ коди хароҷот
// ҷустуҷӯ намешавад ва ҳеҷ ҷамъ ҳисоб намешавад — ин корро
// `services_budget.import_lines` мекунад ва ҷавоби он (`BudgetImportReport`)
// ягона манбаи ҳақиқат аст.

/** Сутунҳое, ки backend мешиносад (`services_budget.IMPORT_COLUMNS` + `category`). */
export const BUDGET_IMPORT_COLUMNS = [
  "cost_code",
  "description",
  "quantity",
  "unit",
  "unit_rate",
  "amount",
  "contingency",
  "notes",
  "category",
] as const;

export type BudgetImportColumn = (typeof BUDGET_IMPORT_COLUMNS)[number];

/** Қимати «ин сутун ба сервер намеравад». */
export const IGNORE_COLUMN = "";

export type ColumnMapping = Record<number, BudgetImportColumn | typeof IGNORE_COLUMN>;

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

/** Ҷудокунандаи эҳтимолӣ — аз сатри САРЛАВҲА интихоб мешавад. */
function detectDelimiter(headerLine: string): string {
  const candidates = [";", ",", "\t"];
  let best = ",";
  let bestCount = -1;
  for (const candidate of candidates) {
    const count = headerLine.split(candidate).length - 1;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

/**
 * CSV -> сарлавҳа + сатрҳо.
 *
 * Нохунакҳои дугона дастгирӣ мешаванд (`"a,b"`), ва `""`-и дохилӣ ба як
 * нохунак табдил меёбад — ҳамон қоидаи RFC 4180. Сатри холӣ партофта мешавад:
 * файли Excel қариб ҳамеша бо сатри холӣ тамом мешавад ва он «сатри нодуруст»
 * -и бемаъно медод.
 */
export function parseCsv(text: string): ParsedCsv {
  const clean = text.replace(/^﻿/, "");
  const firstBreak = clean.search(/\r?\n/);
  const headerLine = firstBreak === -1 ? clean : clean.slice(0, firstBreak);
  const delimiter = detectDelimiter(headerLine);

  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;

  const endField = (): void => {
    row.push(field.trim());
    field = "";
  };
  const endRow = (): void => {
    endField();
    if (row.some((cell) => cell !== "")) rows.push(row);
    row = [];
  };

  for (let index = 0; index < clean.length; index += 1) {
    const character = clean[index];

    if (quoted) {
      if (character === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character === delimiter) {
      endField();
      continue;
    }
    if (character === "\n") {
      endRow();
      continue;
    }
    if (character === "\r") continue;
    field += character;
  }
  if (field !== "" || row.length > 0) endRow();

  const headers = rows.shift() ?? [];
  return { headers, rows };
}

/**
 * Харитаи ПЕШНИҲОДӢ: сарлавҳаи файлро бо номи сутуни backend муқоиса мекунад.
 *
 * Мутобиқати дақиқ (баъди `lower`/`trim`/`space -> _`) кофист — ҳадс задани
 * «шояд ин нарх бошад» бесадо сутуни хаторо мепайваст.
 */
export function suggestMapping(headers: readonly string[]): ColumnMapping {
  const known = new Set<string>(BUDGET_IMPORT_COLUMNS);
  const mapping: ColumnMapping = {};
  const used = new Set<string>();

  headers.forEach((header, index) => {
    const normalized = header.trim().toLowerCase().replace(/\s+/g, "_");
    if (known.has(normalized) && !used.has(normalized)) {
      used.add(normalized);
      mapping[index] = normalized as BudgetImportColumn;
      return;
    }
    mapping[index] = IGNORE_COLUMN;
  });

  return mapping;
}

/**
 * Сатрҳои матниро ба bad-и `POST budgets/{id}/import-*` табдил медиҳад.
 *
 * Ячейкаи ХОЛӢ умуман фиристода намешавад: `""` барои `quantity` дар сервер
 * «рақами нодуруст» медод, ҳол он ки маънои корбар «нест» буд.
 */
export function buildImportRows(
  parsed: ParsedCsv,
  mapping: ColumnMapping
): Array<Record<string, string>> {
  return parsed.rows.map((cells) => {
    const row: Record<string, string> = {};
    for (const [indexText, column] of Object.entries(mapping)) {
      if (column === IGNORE_COLUMN) continue;
      const cell = cells[Number(indexText)];
      if (cell === undefined || cell === "") continue;
      row[column] = cell;
    }
    return row;
  });
}

/** Оё ақаллан як сутун ба `cost_code` пайваст шудааст? Бе он импорт бемаъно аст. */
export function hasCostCodeColumn(mapping: ColumnMapping): boolean {
  return Object.values(mapping).includes("cost_code");
}
