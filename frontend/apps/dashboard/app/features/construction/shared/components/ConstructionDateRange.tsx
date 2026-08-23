"use client";

// Фосилаи санаҳо: нақша ва воқеият, бо ҳисоби таъхир.
//
// Дар backend ҳамаи ин майдонҳо `DateField` мебошанд, яъне САНАИ ТОЗА бе вақт
// ва бе минтақаи вақт: `"2026-08-14"`.
//
// *** ЧАРО ҲИСОБ БО `Date` НЕСТ ***
// `new Date("2026-08-14")` дар браузер нисфи шаби UTC мешавад. Дар Душанбе
// (UTC+5) `getDate()` ҳамон рӯзро медиҳад, вале дар минтақаи манфӣ (масалан
// UTC-5 дар runner-и CI) — рӯзи ГУЗАШТА. Ҳамин камбудӣ дар Phase 3 тестҳои
// тақвимро дар CI сурх карда буд. Ин ҷо сана ҳамчун СЕ АДАД хонда мешавад ва
// фарқи рӯзҳо аз рӯи тақвими Григорий ҳисоб мегардад — ҳеҷ минтақаи вақт дар
// ҳисоб иштирок намекунад.
//
// *** §28: ТАЪХИР ҲЕҶ ГОҲ ТАНҲО БО РАНГ ***
// Сатри таъхир матни ошкоро дорад («Таъхир: 5 рӯз») ва `role="status"`
// намегирад (он статикист), вале `data-state` барои тест ва CSS мемонад.

import type { CSSProperties } from "react";
import { formatDate } from "@buildhub/i18n";
import { useLocale } from "../../../../locale";
import { constructionColors } from "../styles";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * `"2026-08-14"` -> шумораи рӯзҳо аз давраи Unix.
 *
 * `Date.UTC` ин ҷо бехатар аст: ҳар се қисм ошкоро дода мешаванд ва ҳеҷ
 * табдили минтақаи вақт рух намедиҳад.
 */
export function isoDateToDayNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = ISO_DATE.exec(value.slice(0, 10));
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const stamp = Date.UTC(year, month - 1, day);
  if (Number.isNaN(stamp)) return null;
  // Санаи «2026-02-31» аз тарафи `Date.UTC` ба 3 март «мебарояд». Санҷиши
  // баргардонӣ чунин қиматро рад мекунад — беҳтар аст «сана нест» гӯем, назар
  // ба он ки санаи бегонаро нишон диҳем.
  const back = new Date(stamp);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) {
    return null;
  }
  return Math.floor(stamp / 86_400_000);
}

/** Фарқи рӯзҳо `to - from`; `null` агар яке аз санаҳо хонда нашавад. */
export function dayDiff(from: string | null | undefined, to: string | null | undefined): number | null {
  const a = isoDateToDayNumber(from);
  const b = isoDateToDayNumber(to);
  if (a === null || b === null) return null;
  return b - a;
}

export type ConstructionDateState = "onTime" | "late" | "early" | "unknown";

export interface ConstructionDelay {
  state: ConstructionDateState;
  /** Шумораи рӯзҳои таъхир (мусбат) ё пешдастӣ (мусбат); 0 барои `onTime`. */
  days: number;
}

/**
 * Таъхирро ҳисоб мекунад.
 *
 * ДУ ҲОЛАТИ ФАРҚКУНАНДА:
 *   * кор ТАМОМ шуд (`actualEnd` ҳаст) -> `actualEnd - plannedEnd`;
 *   * кор ҳанӯз давом дорад -> `today - plannedEnd`, вале ТАНҲО агар мӯҳлат
 *     аллакай гузашта бошад. Вагарна «пешдастӣ» эълон мешуд, дар ҳоле ки кор
 *     ҳатто оғоз нашудааст.
 */
export function computeDelay(
  plannedEnd: string | null | undefined,
  actualEnd: string | null | undefined,
  today: string | null | undefined
): ConstructionDelay {
  if (!plannedEnd) return { state: "unknown", days: 0 };

  if (actualEnd) {
    const diff = dayDiff(plannedEnd, actualEnd);
    if (diff === null) return { state: "unknown", days: 0 };
    if (diff > 0) return { state: "late", days: diff };
    if (diff < 0) return { state: "early", days: -diff };
    return { state: "onTime", days: 0 };
  }

  const diff = dayDiff(plannedEnd, today);
  if (diff === null) return { state: "unknown", days: 0 };
  return diff > 0 ? { state: "late", days: diff } : { state: "onTime", days: 0 };
}

export interface ConstructionDateRangeProps {
  plannedStart?: string | null;
  plannedEnd?: string | null;
  actualStart?: string | null;
  actualEnd?: string | null;
  /**
   * Санаи «имрӯз» ҳамчун `"YYYY-MM-DD"` — барои тести ДЕТЕРМИНИСТӢ.
   *
   * Агар дода нашавад, санаи МАҲАЛЛИИ браузер гирифта мешавад: маҳз он чизе,
   * ки корбар дар тақвими худ мебинад.
   */
  today?: string;
  /** Сатри воқеиятро нишон додан (барои ҷадвали танг хомӯш кардан мумкин). */
  showActual?: boolean;
  /** Сатри таъхирро нишон додан. */
  showDelay?: boolean;
  style?: CSSProperties;
}

/** Санаи маҳаллии имрӯз ҳамчун `"YYYY-MM-DD"`. */
export function localToday(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const DELAY_TONE: Readonly<Record<ConstructionDateState, string>> = {
  late: constructionColors.danger,
  early: constructionColors.positive,
  onTime: constructionColors.textMuted,
  unknown: constructionColors.textMuted,
};

export function ConstructionDateRange({
  plannedStart,
  plannedEnd,
  actualStart,
  actualEnd,
  today,
  showActual = true,
  showDelay = true,
  style,
}: ConstructionDateRangeProps) {
  const { locale, t } = useLocale();

  const dash = t("construction.common.noDate");

  const cell = (value: string | null | undefined) =>
    value ? (
      // `<time>` бо `dateTime` — санаи мошинхон ҳатто вақте матн аз рӯи забон
      // формати дигар дорад (`14.08.2026` бар зидди `08/14/2026`).
      <time dateTime={value.slice(0, 10)}>{formatDate(locale, value)}</time>
    ) : (
      <span className="muted">{dash}</span>
    );

  const delay = computeDelay(plannedEnd, actualEnd, today ?? localToday());

  const delayText =
    delay.state === "late"
      ? `${t("construction.common.delay")}: ${delay.days} ${t("construction.common.days")}`
      : delay.state === "early"
        ? `${t("construction.common.ahead")}: ${delay.days} ${t("construction.common.days")}`
        : delay.state === "onTime"
          ? t("construction.common.onTime")
          : "";

  return (
    <div className="stack" data-state={delay.state} style={{ gap: 2, minWidth: 0, ...style }}>
      <span style={{ fontSize: 13 }}>
        <span className="muted" style={{ fontSize: 12 }}>
          {t("construction.common.planned")}:{" "}
        </span>
        {cell(plannedStart)} — {cell(plannedEnd)}
      </span>

      {showActual ? (
        <span style={{ fontSize: 13 }}>
          <span className="muted" style={{ fontSize: 12 }}>
            {t("construction.common.actual")}:{" "}
          </span>
          {cell(actualStart)} — {cell(actualEnd)}
        </span>
      ) : null}

      {showDelay && delayText !== "" ? (
        <span
          data-testid="construction-date-delay"
          style={{ fontSize: 12, fontWeight: 600, color: DELAY_TONE[delay.state] }}
        >
          {delayText}
        </span>
      ) : null}
    </div>
  );
}

export default ConstructionDateRange;
