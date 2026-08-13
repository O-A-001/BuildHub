"use client";

// Навори пешрафти ИСТИФОДА — ҳамон компонент барои ҳар метрикаи саҳифаи
// `/platform/usage`.
//
// *** ЧАРО РАНГ ЯГОНА ҲОМИЛИ МАЪНО НЕСТ (§9) ***
// «Аз ҳад гузашт» ҳамеша МАТН дорад ва матн ҳамеша дар DOM меистад — на дар
// `title`, на дар `aria-label`-и танҳо. Корбари камбино, чопи сиёҳу сафед ва
// скриншот дар мессенҷер ҳамон маълумотро мегиранд, ки экрани ранга медиҳад.
//
// *** ЧАРО `role="progressbar"` БО ҲАР ЧОР АТРИБУТ ***
// `aria-valuenow/min/max` бе `aria-valuetext` рақами хом медиҳанд («24»), ки
// барои скринридер бемаъно аст. `aria-valuetext` ҳамон ҷумларо мегӯяд, ки
// корбари бино мебинад («24 аз 50»).
//
// *** ЧАРО ИН ҶО ҲЕҶ `parseFloat` НЕСТ ***
// `used` ва `limit` ҳарду `IntegerField`-и backend мебошанд (`user_count`,
// `project_count`, `plan.limits[...]`) — ҳеҷ сатри `Decimal` дар ин роҳ
// нест. Ҳисоби фоиз танҳо барои ДАРОЗИИ навор аст ва ҳеҷ гоҳ ҳамчун рақами
// намоишӣ чоп намешавад.

import React from "react";
import type { PlatformUsageMetricCell } from "@buildhub/types";

export interface UsageBarProps {
  /** Матни намоёни метрика (масалан «Корбарон»). */
  label: string;
  cell: PlatformUsageMetricCell;
  /** `t` ҳамчун проп меояд, то компонент ба контексти забон вобаста набошад. */
  t: (key: string) => string;
}

/** Ҳолати сатр — се ҳолати ҶУДО, ки матни худро доранд. */
type CellState = "unknown" | "unlimited" | "within" | "over";

function stateOf(cell: PlatformUsageMetricCell): CellState {
  if (cell.limit === undefined) return "unknown";
  if (cell.limit === null) return "unlimited";
  return cell.used > cell.limit ? "over" : "within";
}

/**
 * Фоизи пуршавӣ (0–100) — ТАНҲО барои дарозии навор.
 *
 * `limit === 0` ҳолати «тамоман манъ» аст ва тақсим ба сифр медод: ҳар
 * истифодаи ғайрисифр фавран 100% мешавад, сифр — 0%.
 */
function fillPercent(used: number, limit: number): number {
  if (limit <= 0) return used > 0 ? 100 : 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

export function UsageBar({ label, cell, t }: UsageBarProps): React.ReactElement {
  const state = stateOf(cell);

  if (state === "unknown") {
    return (
      <div className="usage-cell">
        <span className="usage-label">{label}</span>
        <span className="usage-value">{cell.used}</span>
        <span className="usage-note" title={t("platform.usage.unknownLimitHint")}>
          {t("platform.usage.unknownLimit")}
        </span>
      </div>
    );
  }

  if (state === "unlimited") {
    // Навор ҚАСДАН кашида НАМЕШАВАД: навори холии бе маъно хонандаро ба
    // «0% истифода шуд» мебурд, дар ҳоле ки ҳад умуман вуҷуд надорад.
    return (
      <div className="usage-cell">
        <span className="usage-label">{label}</span>
        <span className="usage-value">{cell.used}</span>
        <span className="usage-note">{t("platform.usage.unlimited")}</span>
      </div>
    );
  }

  const limit = cell.limit as number;
  const percent = fillPercent(cell.used, limit);
  const summary = `${cell.used} ${t("platform.usage.of")} ${limit}`;

  return (
    <div className="usage-cell">
      <span className="usage-label">{label}</span>
      <div
        className={state === "over" ? "usage-bar over" : "usage-bar"}
        role="progressbar"
        aria-label={label}
        aria-valuenow={cell.used}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuetext={summary}
      >
        <span className="usage-bar-fill" style={{ width: `${percent}%` }} />
      </div>
      {/* Матн ҲАМЕША дар DOM аст — ниг. docstring-и модул. */}
      <span className="usage-value">{summary}</span>
      <span className="usage-note">
        {state === "over" ? t("platform.usage.overLimit") : t("platform.usage.withinLimit")}
      </span>
    </div>
  );
}
