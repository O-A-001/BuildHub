// Пайванди мубодилашавандаи муқоиса: `?ids=slug1,slug2`.
//
// ХАВФИ АСОСӢ ва ҷавоби он: пайванд аз ҳар кас омада метавонад. Ҳеҷ slug аз
// URL «ҳақиқат» ҳисоб намешавад — он танҳо ДАРХОСТИ намоиш аст:
//
//   1. шакли ҳар slug тавассути `normalizeSelectionIds` санҷида мешавад
//      (қимати худсаронаи URL ҳеҷ гоҳ ба дархости API намеафтад);
//   2. шумора то ҳадди муқоиса бурида мешавад;
//   3. худи маълумот аз API-и tenant-и ҶОРӢ гирифта мешавад — slug-и ширкати
//      бегона ё квартираи нашрнашуда танҳо «ёфт нашуд» мешавад ва ХОМӮШОНА
//      партофта мешавад. Ҳеҷ хабари «чунин квартира ҳаст, вале нашр нашуд» —
//      он худаш ихроҷи маълумот мебуд.

import { normalizeSelectionIds } from "../../../lib/storage";

/** Номи параметри URL. */
export const COMPARE_IDS_PARAM = "ids";

/** Ҷудокунандаи рӯйхат дар URL. */
const SEPARATOR = ",";

/** Slug-ҳои эътимоднок аз қимати хоми `?ids=`. */
export function parseCompareIds(raw: string | null, limit: number): string[] {
  if (raw === null || raw.trim() === "") return [];
  return normalizeSelectionIds(
    raw.split(SEPARATOR).map((part) => part.trim()),
    limit,
  );
}

/** Қимати параметр аз рӯйхати slug. */
export function serializeCompareIds(ids: readonly string[]): string {
  return ids.join(SEPARATOR);
}

export interface CompareShareUrlOptions {
  /** Origin-и мутлақ (`https://demo.example`); холӣ -> роҳи нисбӣ. */
  origin: string;
  /** Префикси роҳи tenant (`/c/<slug>` ё холӣ). */
  prefix: string;
  locale: string;
  ids: readonly string[];
}

/** Пайванди мубодила барои маҷмӯи ҷорӣ. */
export function buildCompareShareUrl({
  origin,
  prefix,
  locale,
  ids,
}: CompareShareUrlOptions): string {
  const path = `${prefix}/${locale}/compare`;
  const params = new URLSearchParams({ [COMPARE_IDS_PARAM]: serializeCompareIds(ids) });
  return `${origin}${path}?${params.toString()}`;
}
