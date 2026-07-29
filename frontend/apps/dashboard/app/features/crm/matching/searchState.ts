// Ҳолати ҷустуҷӯи matching дар URL — кодкунӣ ва декодкунии СОФ.
//
// ЧАРО ДАР URL. Ҷустуҷӯи интихобшуда (лоиҳа, бино, ҳолатҳо, вазнҳо) натиҷаи
// кори агент аст: ӯ онро ба ҳамкор мефиристад, дар ҷадвали худ нигоҳ медорад
// ва баъди навсозии саҳифа интизор аст, ки ҳамон рӯйхатро бинад. `useQueryState`
// танҳо `string | number | boolean` мегирад, бинобар ин рӯйхат ва харитаи
// вазнҳо ба ЯК сатр печонида мешаванд.
//
// ҲАМАИ ФУНКСИЯҲО СОФАНД ва бе React санҷида мешаванд. Декодкунӣ ҳеҷ гоҳ хато
// НАМЕПАРТОЯД: сатри вайрони URL (дасти корбар, пайванди кӯҳна) набояд саҳифаро
// шиканад ё ба сервер қимати бемаъно фиристад — қимати номаълум хомӯшона филтр
// мешавад ва майдон ба ҳолати пешфарз бармегардад.

import { CRM_MATCH_FACTORS, type CrmMatchFactor, type CrmMatchWeights } from "@buildhub/types";

/** Ҷудокунандаи рӯйхати ҳолатҳо дар URL. */
const LIST_SEPARATOR = ",";
/** Ҷудокунандаи ҷуфтҳои вазн ва ҷудокунандаи «ном:қимат». */
const PAIR_SEPARATOR = ",";
const KEY_VALUE_SEPARATOR = ":";

/** Ҳадди бехатарии вазн — ҳимоя аз сатри бемаънои URL, на қоидаи домен. */
const MAX_WEIGHT = 1000;

function isFactor(value: string): value is CrmMatchFactor {
  return (CRM_MATCH_FACTORS as readonly string[]).includes(value);
}

// --- ҳолатҳои объект ---------------------------------------------------------
/** Рӯйхати ҳолатҳо -> сатри URL. Тартиб нигоҳ дошта мешавад. */
export function encodeStatuses(statuses: readonly string[]): string {
  return statuses.join(LIST_SEPARATOR);
}

/**
 * Сатри URL -> рӯйхати ҳолатҳо.
 *
 * `allowed` рӯйхати ҳолатҳои МАЪЛУМи объект аст (`UNIT_STATUSES`-и Phase 2).
 * Қимати берун аз он партофта мешавад: вагарна дархост бо хатои 400-и сервер
 * бармегашт ва корбар сабабро намефаҳмид. Такрор низ нест мешавад.
 */
export function decodeStatuses(raw: string, allowed: readonly string[]): string[] {
  if (raw === "") return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(LIST_SEPARATOR)) {
    const value = part.trim();
    if (value === "" || seen.has(value) || !allowed.includes(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

// --- вазнҳо ------------------------------------------------------------------
/**
 * Вазнҳо -> сатри URL (`price:3,area:1`).
 *
 * Тартиб ҳамон тартиби `CRM_MATCH_FACTORS` аст, то ду ҷустуҷӯи якхела ҳамеша
 * ҳамон URL-ро диҳанд ва муқоисаи пайвандҳо осон бошад.
 */
export function encodeWeights(weights: CrmMatchWeights): string {
  const parts: string[] = [];
  for (const factor of CRM_MATCH_FACTORS) {
    const value = weights[factor];
    if (value === undefined) continue;
    parts.push(`${factor}${KEY_VALUE_SEPARATOR}${value}`);
  }
  return parts.join(PAIR_SEPARATOR);
}

/**
 * Сатри URL -> вазнҳо.
 *
 * Омили номаълум, қимати ғайрирақамӣ ва қимати манфӣ хомӯшона партофта
 * мешаванд — ҳар кадоми онҳо аз сервер `validation_error` мегирифт.
 */
export function decodeWeights(raw: string): CrmMatchWeights {
  if (raw === "") return {};
  const weights: CrmMatchWeights = {};
  for (const pair of raw.split(PAIR_SEPARATOR)) {
    const index = pair.indexOf(KEY_VALUE_SEPARATOR);
    if (index === -1) continue;
    const factor = pair.slice(0, index).trim();
    const rawValue = pair.slice(index + 1).trim();
    if (!isFactor(factor) || rawValue === "") continue;
    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0 || value > MAX_WEIGHT) continue;
    weights[factor] = value;
  }
  return weights;
}

/**
 * Оё ин маҷмӯи вазнҳо ба сервер фиристода мешавад?
 *
 * Ҷамъи сифр аз сервер `validation_error` (`zero_total`) мегирад, зеро махраҷи
 * формула сифр мешуд. Дар чунин ҳолат UI умуман `weights` намефиристад ва
 * сервер вазнҳои пешфарзи худро мегирад — ин рафтори интизоршаванда аст, на
 * хато. Худи ҳисоби «ҷамъ» ин ҷо такрори мантиқи домен НЕСТ: он танҳо ба
 * саволи «оё чизе барои фиристодан ҳаст?» ҷавоб медиҳад.
 */
export function hasUsableWeights(weights: CrmMatchWeights): boolean {
  let total = 0;
  for (const factor of CRM_MATCH_FACTORS) {
    const value = weights[factor];
    if (value !== undefined) total += value;
  }
  return total > 0;
}
