"use client";

// Қисми ГРАФИКИИ диаграмма — сутунҳои SVG-и худӣ.
//
// *** ИН БЛОК МАЪЛУМОТИ РАСМӢ НЕСТ ***
// Он комилан `aria-hidden` аст. Маълумоти расмии ҳар диаграмма ҶАДВАЛи
// `AnalyticsTable` мебошад, ки ҳамеша дар паҳлӯи он render мешавад. Диаграмма
// барои корбари screen reader, барои корбари фарқнакунандаи ранг ва барои
// экрани хеле хурд ҳеҷ маъное надорад — бинобар ин он ҳеҷ гоҳ ягона манбаи
// маълумот намешавад. Пинҳон кардани ҷадвал дар `<details>` низ рад шуд: ҳолати
// пӯшида мазмунро аз дарахти дастрасӣ мебарорад ва ҳамон камбудӣ бармегардад.
//
// *** ЧАРО ДАР SVG МАТН НЕСТ ***
// Матни дохили `viewBox` ҳамроҳи контейнер миқёс мешавад: дар экрани васеъ хеле
// калон, дар танг — хонданашаванда. Ғайр аз ин, ҷустуҷӯи браузер ва тарҷумонҳо
// бо матни SVG бад кор мекунанд. Барои ҳамин ном ва қимат матни ОДДИИ HTML
// мебошанд, ва SVG танҳо як `rect` дорад. Маҳз барои росткунҷаи бе ҳошия ва бе
// матн `preserveAspectRatio="none"` бехатар аст — он ҳеҷ чизро таҳриф намекунад.
//
// ЯГОН КИТОБХОНАИ ДИАГРАММА илова карда намешавад — талаботи қатъии лоиҳа.

import type { CSSProperties, ReactNode } from "react";
import { crmColors } from "../shared";
import { chartColor, chartTrackStyle } from "./styles";

export interface AnalyticsChartRow {
  /** Калиди устувори React. */
  key: string;
  /** Номи АЛЛАКАЙ тарҷумашуда. */
  label: string;
  /** Қимати АЛЛАКАЙ форматшуда. */
  value: ReactNode;
  /** 0..1 — ТАНҲО барои дарозии сутун. Ҳеҷ гоҳ ба корбар нишон дода намешавад. */
  ratio: number;
}

/** Таносубро ба фоизи бехатари CSS табдил медиҳад (ҳеҷ `NaN`, ҳеҷ манфӣ). */
export function widthPercent(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return Math.min(100, ratio * 100);
}

/** Як сутуни график — SVG-и худӣ, бе ягон китобхона. */
export function ChartBar({
  ratio,
  color,
  centered = false,
}: {
  ratio: number;
  color: string;
  centered?: boolean;
}) {
  const width = widthPercent(ratio);
  const x = centered ? (100 - width) / 2 : 0;
  return (
    <svg
      className="crm-analytics-track"
      viewBox="0 0 100 14"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={chartTrackStyle}
    >
      <rect x={x} y="0" width={width} height="14" fill={color} />
    </svg>
  );
}

export interface ChartBarsProps {
  rows: readonly AnalyticsChartRow[];
  /** Сутунҳо аз марказ — намуди «воронка». */
  centered?: boolean;
  style?: CSSProperties;
}

/**
 * Сутунҳои диаграмма.
 *
 * Тамоми блок аз дарахти дастрасӣ хориҷ мешавад: ҳамон маълумот дар ҷадвали
 * ҳамсоя бо матн ҳаст, ва такрори он барои screen reader танҳо садо мебуд.
 */
export function ChartBars({ rows, centered = false, style }: ChartBarsProps) {
  if (rows.length === 0) return null;
  return (
    <div aria-hidden="true" className="stack" style={{ gap: 6, ...style }}>
      {rows.map((row, index) => (
        <div key={row.key} className="crm-analytics-row">
          <span style={{ fontSize: 13, color: crmColors.text, minWidth: 0 }}>{row.label}</span>
          <ChartBar ratio={row.ratio} color={chartColor(index)} centered={centered} />
          <span style={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{row.value}</span>
        </div>
      ))}
    </div>
  );
}

export default ChartBars;
