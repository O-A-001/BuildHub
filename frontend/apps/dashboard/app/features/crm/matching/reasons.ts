"use client";

// Матни сабабҳои мутобиқат.
//
// Сервер ҳар сабабро ҳамчун `{code, params, message}` мефиристад. `code`
// қарордоди УСТУВОР аст, `message` бошад матни ТАЙЁРи тоҷикӣ.
//
// *** ЧАРО МАТН ВА ҚИМАТ ҶУДОАНД ***
// Пакети `@buildhub/i18n` функсияи интерполятсия НАДОРАД, ва тести parity сатри
// дорои `{param}`-ро рад мекунад (вагарна корбар `{delta}`-и ҳалнашударо
// медид). Бинобар ин матни тарҷумашуда ҶУМЛАИ ПУРРА аст, ва қиматҳои рақамии
// сервер ҷудогона, дар охири он, ҳамроҳ карда мешаванд. Ин ҳам аз ҷиҳати
// тартиби калимаҳо бехатар аст (рақам ҳамеша дар охир меистад) ва ҳам ба
// хониш халал намерасонад.
//
// Тартиби интихоби матн:
//   1. `crm.matching.reason.<code>` — агар тарҷума вуҷуд дошта бошад; ба он
//      қиматҳои `params` аз рӯи харитаи поён ҳамроҳ мешаванд;
//   2. вагарна `message`-и сервер — он рақамҳоро аллакай дар худ дорад;
//   3. агар ҳарду холӣ бошанд — «номаълум»-и умумӣ.

import { useCallback } from "react";
import { hasTranslation } from "@buildhub/i18n";
import type { CrmMatchReason } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди i18n-и сабаб. */
export function matchReasonKey(code: string): string {
  return `crm.matching.reason.${code}`;
}

/** Ҷумла + қимат: «Ёфт шуд: 12». Ягона ҷои гузоштани ду нуқта. */
export function labelled(label: string, value: string | number): string {
  return `${label}: ${value}`;
}

/**
 * Кадом параметрҳои сабаб намоиш дода мешаванд ва бо кадом воҳид.
 *
 * Ин ХАРИТАИ НАМОИШ аст, на қоидаи домен: он ба хол ҳеҷ таъсир надорад ва
 * танҳо мегӯяд, ки барои ҳар код кадом рақами сервер маънодор аст. Коди
 * НОМАЪЛУМ дар ин ҷо нест — барои он `message`-и тайёри сервер истифода
 * мешавад, ки рақамҳоро аллакай дар бар мегирад.
 *
 * `unit` калиди i18n-и воҳиди ченак аст (масалан «м²»); барои нарх воҳид
 * худи параметри `currency` мебошад.
 */
interface ReasonDetailSpec {
  params: readonly string[];
  unitKey?: string;
}

const REASON_DETAILS: Readonly<Record<string, ReasonDetailSpec>> = {
  price_in_range: { params: ["price", "currency"] },
  price_above: { params: ["delta", "currency"] },
  price_below: { params: ["delta", "currency"] },
  price_unknown: { params: [] },
  area_in_range: { params: ["area"], unitKey: "crm.matching.unit.areaUnit" },
  area_above: { params: ["delta"], unitKey: "crm.matching.unit.areaUnit" },
  area_below: { params: ["delta"], unitKey: "crm.matching.unit.areaUnit" },
  area_unknown: { params: [] },
  rooms_match: { params: ["rooms"] },
  rooms_more: { params: ["delta"] },
  rooms_fewer: { params: ["delta"] },
  rooms_unknown: { params: [] },
  project_match: { params: [] },
  project_mismatch: { params: [] },
  unit_type_match: { params: [] },
  unit_type_mismatch: { params: [] },
  project_and_type_match: { params: [] },
  floor_in_range: { params: ["floor"] },
  floor_above: { params: ["delta"] },
  floor_below: { params: ["delta"] },
  floor_unknown: { params: [] },
  features_all_match: { params: ["requested_count"] },
  features_partial: { params: ["missing_text"] },
  features_none: { params: ["requested_count"] },
};

/**
 * Қимати як параметр ҳамчун сатр.
 *
 * Маблағ ва масоҳат аз сервер САТРи `Decimal` меоянд ва ҳамон тавр мемонанд —
 * `Number()` барои маблағи калон дақиқиро гум мекунад. Массив (кодҳои
 * хусусиятҳо) бо вергул пайваст мешавад; объект умуман намоиш дода намешавад.
 */
function paramText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((item) => String(item)).join(", ");
  if (typeof value === "object") return "";
  return String(value);
}

/** Қисми рақамии сабаб; сатри холӣ агар барои ин код чизе набошад. */
export function reasonDetail(
  reason: CrmMatchReason,
  translateKey: (key: string) => string
): string {
  const spec = REASON_DETAILS[reason.code];
  if (spec === undefined) return "";

  const parts: string[] = [];
  for (const name of spec.params) {
    const text = paramText(reason.params[name]);
    if (text !== "") parts.push(text);
  }
  if (parts.length === 0) return "";
  if (spec.unitKey !== undefined) parts.push(translateKey(spec.unitKey));
  return parts.join(" ");
}

/** Сабаб дар шакли омодаи намоиш. */
export interface MatchReasonText {
  /** Ҷумлаи тарҷумашуда (ё матни тайёри сервер). */
  text: string;
  /** Қиматҳои сервер; сатри холӣ = барои ин сабаб рақам нест. */
  detail: string;
}

/** `(reason) => {text, detail}` барои забони ҷорӣ. */
export function useMatchReasonText(): (reason: CrmMatchReason) => MatchReasonText {
  const { locale, t } = useLocale();

  return useCallback(
    (reason: CrmMatchReason): MatchReasonText => {
      const key = matchReasonKey(reason.code);
      if (hasTranslation(locale, key)) {
        return { text: t(key), detail: reasonDetail(reason, t) };
      }
      // Коди номаълум: матни сервер рақамҳоро аллакай дар худ дорад, бинобар
      // ин `detail` илова намешавад — вагарна рақам ду бор мебаромад.
      if (reason.message !== "") return { text: reason.message, detail: "" };
      return { text: t("crm.common.unknown"), detail: "" };
    },
    [locale, t]
  );
}
