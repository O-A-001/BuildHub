"use client";

// Диаграммаҳои ХУДИИ модули роҳбарӣ — SVG-и дастӣ, бе ягон китобхона.
//
// *** ЯГОН КИТОБХОНАИ ДИАГРАММА илова карда намешавад — талаботи қатъии
// лоиҳа.*** Ҳамон қарордоди `features/crm/analytics/AnalyticsChart.tsx`
// (Phase 5) ва `features/finance/insights/charts.tsx` (Phase 7) ин ҷо айнан
// такрор мешавад.
//
// *** ДИАГРАММА МАЪЛУМОТИ РАСМӢ НЕСТ (§124) ***
// Ҳар SVG комилан `aria-hidden` аст. Маълумоти расмӣ ҲАМЕША ҷадвали ҳамсоя
// мебошад. Дар Phase 5/7 ин қоида дастӣ риоя мешуд ва ҳар саҳифа метавонист
// онро фаромӯш кунад — бинобар ин ин ҷо `ChartWithTable` пайдо шуд: он
// диаграмма ва `ExecutiveTable`-ро ЯКҶОЯ render мекунад, ва «фаромӯш кардани
// ҷадвал» дигар ғайриимкон аст.
//
// *** ЧАРО ДАР SVG МАТН НЕСТ ***
// Матни дохили `viewBox` ҳамроҳи контейнер миқёс мешавад: дар экрани васеъ
// хеле калон, дар танг — хонданашаванда. Ном ва қимат матни ОДДИИ HTML
// мебошанд.
//
// *** ЧАРО `preserveAspectRatio="none"` ТАНҲО БАРОИ `<rect>` АСТ ***
// Барои росткунҷаи бе ҳошия он ҳеҷ чизро таҳриф намекунад — сутун танҳо дароз
// мешавад. Барои `<polyline>`-и Sparkline он ФОЙДАНОК НЕСТ: хат каҷ ва
// ғафсии он нобаробар мешуд. Дар он ҷо `vector-effect="non-scaling-stroke"`
// истифода мешавад.

import type { CSSProperties, ReactNode } from "react";
import { SERIES_COLORS as BH_SERIES_COLORS, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { ExecutiveTable, type ExecutiveColumn } from "./table";
import {
  RISK_TONES,
  EXECUTIVE_TONES,
  executiveColors,
  useExecutiveSharedStyles,
  type ExecutiveTone,
} from "./styles";
import { EXECUTIVE_NAMESPACES } from "./constants";

// =============================================================================
// 0. Табдил ва миқёс
// =============================================================================

/**
 * Рангҳои силсилаҳо — палитраи ягонаи маҳсулот (графит, норинҷӣ, пӯлод, мос,
 * амбар, шифер): ҳар ченаки ҶУДО ранги ҶУДО дорад.
 */
export const SERIES_COLORS: readonly string[] = BH_SERIES_COLORS;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length] ?? executiveColors.textStrong;
}

/**
 * Сатри `Decimal` -> адади ҳамвор ТАНҲО барои дарозии сутун.
 *
 * *** ЧАРО ИН ҶО `Number` ИҶОЗАТ АСТ, ҲОЛ ОН КИ ПУЛ САТР МЕМОНАД ***
 * Натиҷа танҳо ба геометрия меравад ва ҳеҷ гоҳ ба корбар нишон дода
 * намешавад — ҳеҷ ҷамъ, ҳеҷ муқоисаи молиявӣ аз он сохта намешавад. Ҳар
 * рақами НАМОИШӢ дар паҳлӯи сутун сатри АЙНАН серверист. Сатри нодуруст ба
 * `0` меафтад: диаграмма набояд саҳифаро бишканад.
 */
export function chartValue(value: string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Таносубро ба фоизи бехатари CSS табдил медиҳад (ҳеҷ `NaN`, ҳеҷ манфӣ). */
export function widthPercent(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return Math.min(100, ratio * 100);
}

// =============================================================================
// 1. Сутунҳо
// =============================================================================

export interface ChartBarProps {
  /** 0..1 — ТАНҲО барои дарозии сутун. */
  ratio: number;
  color: string;
  /** Сутун аз МАРКАЗ — намуди «воронка». */
  centered?: boolean;
  height?: number;
}

/** Як сутуни график — SVG-и худӣ, бе ягон китобхона. */
export function ChartBar({ ratio, color, centered = false, height = 14 }: ChartBarProps) {
  const width = widthPercent(ratio);
  const x = centered ? (100 - width) / 2 : 0;
  return (
    <svg
      viewBox="0 0 100 14"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{
        display: "block",
        width: "100%",
        height,
        borderRadius: 3,
        background: executiveColors.surfaceSunken,
      }}
    >
      <rect x={x} y="0" width={width} height="14" fill={color} />
    </svg>
  );
}

export interface ChartRow {
  /** Калиди устувори React. */
  key: string;
  /** Номи АЛЛАКАЙ тарҷумашуда. */
  label: string;
  /** Қимати АЛЛАКАЙ форматшуда. */
  value: ReactNode;
  /** 0..1 — ТАНҲО барои дарозии сутун. */
  ratio: number;
}

export interface ChartBarsProps {
  rows: readonly ChartRow[];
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
  useExecutiveSharedStyles();
  if (rows.length === 0) return null;
  return (
    <div aria-hidden="true" className="stack" style={{ gap: 6, ...style }}>
      {rows.map((row, index) => (
        <div key={row.key} className="bhx-chart-row">
          <span style={{ fontSize: 13, color: executiveColors.text, minWidth: 0 }}>
            {row.label}
          </span>
          <ChartBar ratio={row.ratio} color={seriesColor(index)} centered={centered} />
          <span
            style={{
              fontSize: 13,
              fontVariantNumeric: "tabular-nums",
              color: executiveColors.textStrong,
            }}
          >
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// =============================================================================
// 2. Сутунҳои гурӯҳбандишуда
// =============================================================================

export interface ExecutiveSeries {
  key: string;
  /** Номи АЛЛАКАЙ тарҷумашуда. */
  label: string;
  /** Қиматҳои САТРИИ сервер, ҳамон тартиби `groups`. */
  values: readonly (string | null | undefined)[];
}

export interface ExecutiveGroupedBarsProps {
  /** Номҳои гурӯҳҳо (масалан моҳҳо) — аллакай форматшуда. */
  groups: readonly string[];
  series: readonly ExecutiveSeries[];
  /** Матни намоиши як қимат (ҳамеша сатри сервер + асъор). */
  formatValue: (raw: string | null | undefined) => ReactNode;
  style?: CSSProperties;
}

/**
 * Диаграммаи сутунии гурӯҳбандишуда: як гурӯҳ = як давра, як сутун = як
 * силсила.
 *
 * Миқёс ЯГОНА аст (бузургтарин қимати мутлақи ҲАМАИ силсилаҳо), вагарна се
 * ченак дар се миқёси гуногун чашмро фиреб медоданд ва «пешбинии хурд» назар
 * ба «нақшаи калон» баландтар менамуд. Маҳз ҳамин хато дар Phase 7 баста шуд.
 */
export function ExecutiveGroupedBars({
  groups,
  series,
  formatValue,
  style,
}: ExecutiveGroupedBarsProps) {
  if (groups.length === 0 || series.length === 0) return null;

  let max = 0;
  for (const item of series) {
    for (const raw of item.values) {
      const magnitude = Math.abs(chartValue(raw));
      if (magnitude > max) max = magnitude;
    }
  }

  return (
    <div className="stack" style={{ gap: 14, ...style }}>
      {/* Афсона матнӣ аст — ранг танҳо такрори визуалӣ. */}
      <ul aria-hidden="true" className="bhx-chart-legend">
        {series.map((item, index) => (
          <li key={item.key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: seriesColor(index),
                flex: "0 0 auto",
              }}
            />
            <span style={{ color: executiveColors.textMuted }}>{item.label}</span>
          </li>
        ))}
      </ul>

      <div aria-hidden="true" className="stack" style={{ gap: 10 }}>
        {groups.map((group, groupIndex) => (
          <div key={group} className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: executiveColors.text }}>
              {group}
            </span>
            {series.map((item, seriesIndex) => {
              const raw = item.values[groupIndex];
              const magnitude = Math.abs(chartValue(raw));
              return (
                <div
                  key={item.key}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    gap: 8,
                    alignItems: "center",
                  }}
                >
                  <ChartBar
                    ratio={max === 0 ? 0 : magnitude / max}
                    color={seriesColor(seriesIndex)}
                    height={10}
                  />
                  <span
                    style={{
                      fontSize: 12,
                      fontVariantNumeric: "tabular-nums",
                      color: executiveColors.textMuted,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {formatValue(raw)}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// 3. Sparkline
// =============================================================================

export interface SparklineProps {
  /** Қиматҳои САТРИИ сервер бо тартиби вақт. */
  values: readonly (string | null | undefined)[];
  color?: string;
  height?: number;
  style?: CSSProperties;
}

/**
 * Хати тамоюли хурд.
 *
 * `preserveAspectRatio="none"` ин ҷо ҚАСДАН ГУЗОШТА НАМЕШАВАД: он хатро дар
 * контейнери васеъ таҳриф мекунад (кунҷҳо ҳамвор мешаванд, ғафсии хат
 * нобаробар). Ба ҷои он `vector-effect="non-scaling-stroke"` истифода
 * мешавад — хат ҳамеша ҳамон 1.5px мемонад.
 */
export function Sparkline({ values, color, height = 24, style }: SparklineProps) {
  const numbers = values.map((value) => chartValue(value));
  if (numbers.length < 2) return null;

  let min = numbers[0] ?? 0;
  let max = numbers[0] ?? 0;
  for (const number of numbers) {
    if (number < min) min = number;
    if (number > max) max = number;
  }
  const span = max - min;

  const points = numbers
    .map((number, index) => {
      const x = (index / (numbers.length - 1)) * 100;
      // Хати ҳамвор (span === 0) дар МИЁНА мемонад, на дар поён — вагарна
      // «бе тағйир» ҳамчун «сифр» дида мешуд.
      const normalized = span === 0 ? 0.5 : (number - min) / span;
      const y = 24 - normalized * 24;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox="0 0 100 24"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", width: "100%", height, ...style }}
    >
      <polyline
        points={points}
        fill="none"
        stroke={color ?? executiveColors.textStrong}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// =============================================================================
// 4. Диаграмма + ҷадвал (§124)
// =============================================================================

export interface ChartWithTableProps<TRow> {
  /** Сарлавҳаи блок (ихтиёрӣ). */
  title?: string;
  /** Худи диаграмма — ҳар ҷузъи ин ҷо `aria-hidden` аст. */
  chart: ReactNode;
  columns: ReadonlyArray<ExecutiveColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** `<caption>`-и ҷадвал — ҲАТМИСТ. */
  caption: string;
  footer?: ReactNode;
  loading?: boolean;
  hint?: string;
  style?: CSSProperties;
}

/**
 * Обёркунандае, ки диаграмма ва ҷадвалро ЯКҶОЯ render мекунад.
 *
 * Ҷадвал ҲАМЕША дар DOM аст — ҳатто вақте ки диаграмма холӣ бошад ё умуман
 * `null` баргардонад. Пинҳон кардани он дар `<details>` низ рад шуд: ҳолати
 * пӯшида мазмунро аз дарахти дастрасӣ мебарорад ва ҳамон камбудӣ бармегардад
 * (дарси Phase 5).
 */
export function ChartWithTable<TRow>({
  title,
  chart,
  columns,
  rows,
  rowKey,
  caption,
  footer,
  loading = false,
  hint,
  style,
}: ChartWithTableProps<TRow>) {
  useExecutiveSharedStyles();
  return (
    <div className="stack" data-chart-with-table="1" style={{ gap: 12, ...style }}>
      {title ? (
        <h3 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>{title}</h3>
      ) : null}

      {chart}

      {hint ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {hint}
        </p>
      ) : null}

      <ExecutiveTable
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        caption={caption}
        footer={footer}
        loading={loading}
      />
    </div>
  );
}

// =============================================================================
// 5. Матритсаи хавф (5×5)
// =============================================================================

/** Эҳтимол аз БАЛАНД ба ПАСТ — ҳамон тартибе, ки роҳбар интизор аст. */
export const RISK_LIKELIHOODS = [
  "almost_certain",
  "likely",
  "possible",
  "unlikely",
  "rare",
] as const;

/** Таъсир аз КАМ ба ЗИЁД (аз чап ба рост). */
export const RISK_IMPACTS = ["negligible", "minor", "moderate", "major", "severe"] as const;

export type RiskLikelihood = (typeof RISK_LIKELIHOODS)[number];
export type RiskImpact = (typeof RISK_IMPACTS)[number];

export interface RiskMatrixCell {
  likelihood: string;
  impact: string;
  /** Шумораи хавфҳо дар ин ҳуҷайра — аз СЕРВЕР. */
  count: number;
  /** Сатҳи хавф (`low`/`medium`/`high`/`critical`) — низ аз СЕРВЕР. */
  level?: string | null;
}

export interface RiskMatrixProps {
  cells: readonly RiskMatrixCell[];
  onSelect?: (likelihood: string, impact: string) => void;
  /** Ҳуҷайраи интихобшуда (барои `aria-pressed`). */
  selected?: { likelihood: string; impact: string } | null;
  style?: CSSProperties;
}

/**
 * Матритсаи 5×5-и хавфҳо.
 *
 * *** ЧАРО ИН SVG НЕСТ ***
 * Матритса на «расм», балки МЕНЮИ ФИЛТР аст: ҳар ҳуҷайра клик мешавад ва
 * рӯйхати зериро иваз мекунад. Дар SVG ҳар ҳуҷайра бояд `role="button"` ва
 * коркарди клавиатураи дастӣ мегирифт; grid-и CSS аз `<button>`-ҳои воқеӣ
 * ҳамаи инро ройгон медиҳад: tab, Enter/Space, focus ring ва зуми браузер.
 *
 * *** ЧАРО ҲАР ҲУҶАЙРА МАТН ДОРАД ***
 * §28: мавқеъ ва ранг маъноро надоранд. Ҳар тугма ҳам РАҚАМи матнӣ, ҳам
 * номи эҳтимол/таъсирро дар бар мегирад ва `aria-label`-и пурра дорад.
 * Маҳз барои ҳамин дар <720px матритса ба ЯК сутун мегузарад ва ҳамчун
 * РӮЙХАТ хонда мешавад — ҳеҷ маълумот гум намешавад.
 */
export function RiskMatrix({ cells, onSelect, selected, style }: RiskMatrixProps) {
  const { t } = useLocale();
  useExecutiveSharedStyles();

  const lookup = new Map<string, RiskMatrixCell>();
  for (const cell of cells) lookup.set(`${cell.likelihood}|${cell.impact}`, cell);

  const likelihoodLabel = (code: string): string =>
    t(`${EXECUTIVE_NAMESPACES.riskLikelihood}.${code}`);
  const impactLabel = (code: string): string => t(`${EXECUTIVE_NAMESPACES.riskImpact}.${code}`);

  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.risks.matrixHint")}
      </p>

      <div
        className="bhx-matrix"
        role="group"
        aria-label={t("executive.risks.matrixTitle")}
        data-testid="executive-risk-matrix"
      >
        {RISK_LIKELIHOODS.map((likelihood) =>
          RISK_IMPACTS.map((impact) => {
            const cell = lookup.get(`${likelihood}|${impact}`);
            const count = cell?.count ?? 0;
            const tone: ExecutiveTone =
              cell?.level === null || cell?.level === undefined
                ? "neutral"
                : (RISK_TONES[cell.level] ?? "neutral");
            const palette = EXECUTIVE_TONES[tone];

            const label =
              `${t("executive.risks.likelihood")}: ${likelihoodLabel(likelihood)}, ` +
              `${t("executive.risks.impact")}: ${impactLabel(impact)} — ` +
              `${count} ${t("executive.risks.matrixUnit")}`;

            const isSelected =
              selected?.likelihood === likelihood && selected?.impact === impact;

            return (
              <button
                key={`${likelihood}-${impact}`}
                type="button"
                className="bhx-matrix-cell"
                aria-label={label}
                aria-pressed={isSelected}
                data-likelihood={likelihood}
                data-impact={impact}
                style={{ background: palette.background, borderColor: palette.border }}
                onClick={() => onSelect?.(likelihood, impact)}
              >
                <span
                  aria-hidden="true"
                  style={{ fontSize: 16, fontWeight: 700, color: palette.color }}
                >
                  {count}
                </span>
                <span
                  aria-hidden="true"
                  style={{ fontSize: 11, color: executiveColors.textMuted, lineHeight: 1.3 }}
                >
                  {`${likelihoodLabel(likelihood)} · ${impactLabel(impact)}`}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
