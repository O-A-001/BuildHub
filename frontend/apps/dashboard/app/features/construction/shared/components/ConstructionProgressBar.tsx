"use client";

// Хати пешрафт (`progress_percent`, `planned_progress`, `actual_progress`).
//
// *** ЧАРО ҚИМАТ ҲАМЧУН САТР МЕОЯД ***
// Дар backend ҳамаи фоизҳо `DecimalField(max_digits=5, decimal_places=2)`
// мебошанд ва DRF онҳоро ҳамчун САТР («33.33») мефиристад. Табдили он ба
// `number` ду камбудӣ меорад: (1) 33.33 ба 33.329999999999998 мешавад ва матни
// намоиш аз ҳисоби сервер фарқ мекунад; (2) ҷамъи чанд сатр «100.00»-ро
// намедиҳад. Бинобар ин матн ҲАМЕША аз сатри аслӣ меояд, ва `number` танҳо
// барои БАРИ хат ҳисоб мешавад.
//
// *** §28: ПЕШРАФТ ҲЕҶ ГОҲ ТАНҲО БО РАНГ/ДАРОЗӢ ***
// Компонент `role="progressbar"` бо `aria-valuenow`/`aria-valuemin`/
// `aria-valuemax`/`aria-valuetext` дорад ва фоизро ҳамчун МАТН дар назди хат
// менависад. Реҷаи «танҳо хат» вуҷуд надорад: `showValue={false}` матнро
// танҳо ВИЗУАЛӢ пинҳон мекунад, вале он дар a11y tree мемонад.

import type { CSSProperties } from "react";
import { bhRadius, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  constructionColors,
  progressFillColor,
  progressTone,
  srOnly,
  type ConstructionTone,
} from "../styles";

/**
 * Сатри фоизро ба адад табдил медиҳад — ТАНҲО барои бари хат.
 *
 * `null` вақте бармегардад, ки қимат умуман хонда нашуд: он гоҳ хат холӣ
 * мемонад ва `aria-valuenow` гузошта НАМЕШАВАД (нодуруст будани қимат аз
 * қимати сохта беҳтар аст).
 */
export function parseProgressPercent(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

/** Барои бари хат: 0…100. Қимати берун аз ҳудуд бурида мешавад. */
export function clampPercent(value: number): number {
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

/**
 * Матни намоиши фоиз.
 *
 * Сатри аслӣ бетағйир мемонад («33.33» -> «33.33%»); адад бо ду рақами каср
 * навишта намешавад, зеро backend худаш «100.00» мефиристад ва «100.00%»
 * дар ҷадвал шовқин мекунад.
 */
export function formatPercentText(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number") return `${Number.isInteger(value) ? value : value.toFixed(2)}%`;
  return `${value}%`;
}

export interface ConstructionProgressBarProps {
  /** Фоизи ВОҚЕӢ; сатр аз backend ё адад. */
  value: string | number | null | undefined;
  /**
   * Фоизи НАҚШАВӢ — ҳамчун нишонаи амудӣ дар ҳамон хат.
   *
   * Он маънои «дар ин лаҳза бояд чанд фоиз мебуд»-ро дорад
   * (`ProgressSnapshot.planned_progress`).
   */
  planned?: string | number | null;
  /** Матни номи хат; ҳатмист, вагарна хат барои screen reader беном мемонад. */
  label: string;
  /** Оҳанги ошкоро; пешфарз аз рӯи худи фоиз ҳисоб мешавад. */
  tone?: ConstructionTone;
  /** Матни фоизро ВИЗУАЛӢ пинҳон мекунад (дар a11y tree мемонад). */
  showValue?: boolean;
  /** Сатри иловагӣ дар зери хат (масалан «12 аз 40 м³»). */
  hint?: string;
  height?: number;
  style?: CSSProperties;
}

export function ConstructionProgressBar({
  value,
  planned,
  label,
  tone,
  showValue = true,
  hint,
  height = 8,
  style,
}: ConstructionProgressBarProps) {
  const { t } = useLocale();

  const numeric = parseProgressPercent(value);
  const filled = numeric === null ? 0 : clampPercent(numeric);
  const resolvedTone = tone ?? progressTone(numeric ?? Number.NaN);
  // Шахсияти сохтмон: пуркунии норинҷӣ рӯи трекӣ фурӯрафта; сабз/сурх танҳо
  // барои ҳолати маънодор (ниг. `progressFillColor`).
  const fill = progressFillColor(resolvedTone);

  const plannedNumeric = parseProgressPercent(planned);
  const plannedFilled = plannedNumeric === null ? null : clampPercent(plannedNumeric);

  const text = formatPercentText(value);
  const valueText = text === "" ? t("construction.common.unknown") : text;

  return (
    <div className="stack" data-tone={resolvedTone} style={{ gap: 4, minWidth: 0, ...style }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: 12, color: constructionColors.textMuted }}>{label}</span>
        <span
          style={
            showValue
              ? { ...numericStyle, fontSize: 12, fontWeight: 600, color: constructionColors.text }
              : srOnly
          }
        >
          {valueText}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={label}
        // Қимат танҳо он гоҳ эълон мешавад, ки воқеан хонда шуд.
        aria-valuenow={numeric === null ? undefined : filled}
        aria-valuemin={numeric === null ? undefined : 0}
        aria-valuemax={numeric === null ? undefined : 100}
        aria-valuetext={valueText}
        style={{
          position: "relative",
          height,
          borderRadius: bhRadius.sm,
          background: constructionColors.surfaceSunken,
          boxShadow: `inset 0 0 0 1px ${constructionColors.border}`,
          overflow: "hidden",
        }}
      >
        <span
          aria-hidden="true"
          data-testid="construction-progress-fill"
          style={{
            display: "block",
            height: "100%",
            width: `${filled}%`,
            background: fill,
            borderRadius: bhRadius.xs,
          }}
        />
        {plannedFilled === null ? null : (
          <span
            aria-hidden="true"
            data-testid="construction-progress-planned"
            title={t("construction.common.plannedProgress")}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${plannedFilled}%`,
              width: 2,
              background: constructionColors.text,
            }}
          />
        )}
      </div>

      {plannedFilled === null ? null : (
        // Нишонаи амудӣ `aria-hidden` аст — бе ин сатр қимати нақшавӣ барои
        // screen reader умуман вуҷуд надошт.
        <span style={srOnly}>
          {t("construction.common.plannedProgress")}: {formatPercentText(planned)}
        </span>
      )}

      {hint ? (
        <span className="muted" style={{ fontSize: 12 }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export default ConstructionProgressBar;
