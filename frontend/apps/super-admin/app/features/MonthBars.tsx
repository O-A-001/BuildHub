"use client";

// Диаграммаи сутунии моҳона — SVG-и ДАСТӢ, бе ҳеҷ китобхона.
//
// *** ЧАРО ҲЕҶ КИТОБХОНАИ ДИАГРАММА ***
// Қоидаи лоиҳа. Ҳар китобхонаи график даҳҳо килобайт JS ба bundle-и панеле
// меорад, ки рӯзе якчанд бор кушода мешавад, ва ҳамзамон қабати нави
// вобастагиро дар роҳи маълумоти cross-tenant мегузорад. Барои ҳашт қатори
// оддии `{month, count}` ин мубодилаи бад аст.
//
// *** ЧАРО ДИАГРАММА `aria-hidden` АСТ ***
// Дар паҳлӯи ҳар диаграмма ҶАДВАЛИ ҲАТМӢ меистад (қоидаи лоиҳа) ва он
// манбаи ҲАҚИҚАТ мебошад: скринридер маҳз ҷадвалро мехонад. Диаграммаи
// `role="img"` бо `aria-label`-и «дувоздаҳ сутун» ҳеҷ маълумоти иловагӣ
// намедод ва танҳо такрори садоӣ месохт.
//
// *** ЧАРО ҲЕҶ РАҚАМ ГИРД КАРДА НАМЕШАВАД ***
// Ҳамаи қиматҳо `IntegerField`-и backend мебошанд (шумораи сатрҳо). Ин ҷо
// ҳеҷ пул нест ва ҳеҷ гоҳ набояд бошад — `mrr`/`arr` сатри `Decimal`-анд ва
// дар ҷадвали ҷудо, АЙНАН чоп мешаванд.

import React from "react";
import type { PlatformMonthPoint } from "@buildhub/types";

export interface MonthBarsProps {
  points: readonly PlatformMonthPoint[];
  /** Матни холӣ вақте қатор ҳеҷ сатр надорад. */
  emptyLabel: string;
}

/** Баландии майдони расм дар воҳиди `viewBox` (px-и мантиқӣ). */
const CHART_HEIGHT = 120;

/** Паҳнои як сутун бо фосила — `viewBox` ба шумораи сатр мутобиқ мешавад. */
const BAR_WIDTH = 12;
const BAR_GAP = 6;

export function MonthBars({ points, emptyLabel }: MonthBarsProps): React.ReactElement {
  if (points.length === 0) {
    return <p className="muted">{emptyLabel}</p>;
  }

  // Ҳадди боло ҳеҷ гоҳ сифр нест: тақсим ба сифр ҳамаи сутунҳоро `NaN`
  // мекард ва SVG хомӯшона холӣ мемонд.
  const peak = Math.max(1, ...points.map((point) => point.count));
  const width = points.length * (BAR_WIDTH + BAR_GAP);

  return (
    <svg
      className="bhop-chart"
      viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
      preserveAspectRatio="none"
      // Ҷадвали ҳамроҳ манбаи ҳақиқат аст — ниг. docstring-и модул.
      aria-hidden="true"
      focusable="false"
    >
      {points.map((point, index) => {
        const height = Math.round((point.count / peak) * (CHART_HEIGHT - 2));
        return (
          <rect
            key={point.month}
            className="bhop-chart-bar"
            x={index * (BAR_WIDTH + BAR_GAP)}
            y={CHART_HEIGHT - height}
            width={BAR_WIDTH}
            height={height}
          />
        );
      })}
    </svg>
  );
}

export interface MonthSeriesProps extends MonthBarsProps {
  title: string;
  /** Сарлавҳаи сутуни ҚИМАТ дар ҷадвал. */
  valueLabel: string;
  monthLabel: string;
  /** Матни ёрирасон дар зери сарлавҳа (ихтиёрӣ). */
  hint?: string;
}

/**
 * Диаграмма + ҶАДВАЛ дар як блок.
 *
 * Ҷуфт ҳамчун ЯК компонент эълон мешавад, то ҷадвал ҳеҷ гоҳ фаромӯш нашавад:
 * ҳар диаграммаи бе ҷадвал вайронкунии қоидаи лоиҳа мебуд ва танҳо дар
 * review дида мешуд.
 */
export function MonthSeries({
  title,
  hint,
  points,
  emptyLabel,
  monthLabel,
  valueLabel,
}: MonthSeriesProps): React.ReactElement {
  return (
    <div className="bhop-section">
      <h3>{title}</h3>
      {hint !== undefined ? <p className="muted">{hint}</p> : null}
      <MonthBars points={points} emptyLabel={emptyLabel} />
      {points.length > 0 ? (
        <div className="table-wrap">
          {/*
            Номи дастрасии ҷадвал аз `aria-label` меояд, на аз `<caption>`-и
            намоён: сарлавҳаи `<h3>` ҳамон матнро аллакай дар экран дорад ва
            caption-и такрорӣ ҳам чашмро ва ҳам скринридерро ду бор бор
            мекард.
          */}
          <table aria-label={title}>
            <thead>
              <tr>
                <th>{monthLabel}</th>
                <th>{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.month}>
                  <td data-label={monthLabel}>{point.month}</td>
                  <td data-label={valueLabel}>{point.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
