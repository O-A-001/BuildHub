"use client";

// Маълумоти объект барои корт, ҷадвал ва муқоиса — ЯК сарчашма.
//
// Ҳамаи қиматҳо аз худи ҷавоби matching (`UnitListSerializer`) гирифта
// мешаванд; ҳеҷ дархости иловагӣ ба `/units/{id}/` фиристода намешавад.
//
// Номи лоиҳа ва бино дар ин ҷавоб НЕСТ (танҳо UUID), бинобар ин онҳо аз
// луғати саҳифа тавассути `UnitLookups` дода мешаванд — саҳифа онҳоро ба ҳар
// ҳол барои филтрҳо бор мекунад.

import { hasTranslation, type Locale } from "@buildhub/i18n";
import type { DecimalString, UnitListItem } from "@buildhub/types";

/** Номҳои маълуми лоиҳа ва бино; сатри холӣ = ҳанӯз маълум нест. */
export interface UnitLookups {
  projectName: (id: string) => string;
  buildingName: (id: string) => string;
}

/**
 * Нархи АМАЛКУНАНДАи объект барои намоиш.
 *
 * Тартиби интихоб айнан ҳамон аст, ки `matching._unit_price` истифода мебарад
 * (`final_price` -> `current_price` -> `base_price`). Ин такрори ҲИСОБ нест —
 * ҳеҷ хол ин ҷо ҳисоб намешавад; ин танҳо кафолат медиҳад, ки агент дар корт
 * ҳамон нархро бинад, ки муҳаррик бо буҷа муқоиса кардааст. Дар акси ҳол
 * сабаби «нарх аз буҷа зиёд аст» дар назди рақами дигар меистод.
 */
export function displayPrice(unit: UnitListItem): DecimalString | null {
  return unit.final_price ?? unit.current_price ?? unit.base_price ?? null;
}

/**
 * Матни enum-и инвентар (`finishing`, `viewType`) аз луғати ПОЯи i18n.
 *
 * Ин калидҳо аз Phase 2 мебошанд ва берун аз namespace-и CRM зиндагӣ
 * мекунанд, бинобар ин `hasTranslation` санҷида мешавад: коди нави backend
 * набояд ҳамчун калиди хом («viewType.terrace») дар экран пайдо шавад.
 */
export function inventoryEnumLabel(
  locale: Locale,
  prefix: "finishing" | "viewType",
  code: string,
  translateKey: (key: string) => string
): string {
  if (code === "") return "";
  const key = `${prefix}.${code}`;
  return hasTranslation(locale, key) ? translateKey(key) : "";
}
