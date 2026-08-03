// Таърихи маҳаллии ҷустуҷӯ — ТАНҲО дар браузер.
//
// СИЁСАТИ МАЪЛУМОТ (муҳим):
//   * ба СЕРВЕР ҳеҷ чиз намеравад — пурсиши меҳмон метавонад маълумоти шахсӣ
//     дошта бошад ва нигоҳдории он дар backend хатари беасос мебуд;
//   * калид ба tenant баста аст (`bh.public.search.<tenant>`): дар режими
//     path-based ду сайт як origin доранд ва бе ин таърихи ширкати A дар сайти
//     ширкати B пайдо мешуд;
//   * танҳо матни ҶУСТУҶӮ нигоҳ дошта мешавад, БЕ филтр ва БЕ натиҷа: филтрҳо
//     метавонанд шаҳр/нархро дар бар гиранд ва профили корбарро дақиқтар
//     кунанд;
//   * ҳадди сатр ва дарозӣ маҳдуд аст, вагарна як скрипт метавонист Storage-и
//     корбарро пур кунад.
//
// Ҳар амалиёт дар `try/catch` аст: дар режими хусусии Safari ва ҳангоми пур
// будани квота `localStorage` истисно мепартояд, ва саҳифаи ҷустуҷӯ набояд аз
// сабаби таърих аз кор монад.

const KEY_PREFIX = "bh.public.search";

/** Ҳадди сатрҳои таърих. */
export const SEARCH_HISTORY_LIMIT = 8;

/** Ҳадди дарозии як сатр. */
export const SEARCH_HISTORY_MAX_LENGTH = 120;

function storageKey(tenantId: string): string {
  return `${KEY_PREFIX}.${tenantId}`;
}

function readStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, SEARCH_HISTORY_MAX_LENGTH);
}

/** Таърихи ҳамин tenant (навтарин аввал). */
export function readSearchHistory(tenantId: string): string[] {
  const storage = readStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(storageKey(tenantId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const rows: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const value = normalize(item);
      if (value !== "" && !rows.some((row) => row.toLowerCase() === value.toLowerCase())) {
        rows.push(value);
      }
      if (rows.length >= SEARCH_HISTORY_LIMIT) break;
    }
    return rows;
  } catch {
    return [];
  }
}

function write(tenantId: string, rows: string[]): string[] {
  const storage = readStorage();
  if (!storage) return rows;
  try {
    storage.setItem(storageKey(tenantId), JSON.stringify(rows));
  } catch {
    // квота ё режими хусусӣ — таърих хидмати ёрирасон аст, хато пинҳон
    // намешавад: ҳолати дар хотира буда ба ҳар ҳол баргардонида мешавад.
  }
  return rows;
}

/** Пурсишро ба сари таърих мегузорад ва рӯйхати навро бармегардонад. */
export function rememberSearch(tenantId: string, query: string): string[] {
  const value = normalize(query);
  if (value === "") return readSearchHistory(tenantId);
  const existing = readSearchHistory(tenantId).filter(
    (row) => row.toLowerCase() !== value.toLowerCase(),
  );
  return write(tenantId, [value, ...existing].slice(0, SEARCH_HISTORY_LIMIT));
}

/** Як сатрро аз таърих мебарорад. */
export function forgetSearch(tenantId: string, query: string): string[] {
  const value = normalize(query).toLowerCase();
  return write(
    tenantId,
    readSearchHistory(tenantId).filter((row) => row.toLowerCase() !== value),
  );
}

/** Тамоми таърихи ҳамин tenant-ро нест мекунад. */
export function clearSearchHistory(tenantId: string): string[] {
  const storage = readStorage();
  try {
    storage?.removeItem(storageKey(tenantId));
  } catch {
    // ниг. эзоҳи `write`
  }
  return [];
}
