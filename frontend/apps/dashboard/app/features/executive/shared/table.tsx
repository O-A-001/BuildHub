"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии модули роҳбарӣ — ҳамон намунаи
// `WorkforceTable`-и Phase 8 бо синфҳои `bhx-`-и худи модул. Дар экрани танг
// сатр ба корт табдил меёбад ва ҳар ячейка нишонаи матнии худро мегирад.
//
// *** ҶАДВАЛ МАЪЛУМОТИ РАСМИСТ ***
// Ҳар диаграммаи ин модул ҳамсояи ҳатмии худро дар ҳамин ҷадвал дорад
// (ниг. `ChartWithTable` дар `charts.tsx`, §124). Ҷамъ дар `footer` низ аз
// СЕРВЕР меояд — сатри поёнӣ ҳеҷ гоҳ дар клиент ҷамъ намешавад, вагарна
// ҷамъи саҳифа ва ҷамъи ҳисобот фарқ мекарданд.
//
// Намуд пурра аз CSS-и `moduleCss("bhx")` меояд (сарлавҳаи часпаки uppercase,
// ҳошияҳо, hover, сутуни рақамӣ ба рост): ин ҷо танҳо сохтор ва аломатҳо.

import type { CSSProperties, ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { ExecutiveSkeleton } from "./primitives";
import { executiveColors, srOnly, useExecutiveSharedStyles } from "./styles";

export interface ExecutiveColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface ExecutiveTableProps<TRow> {
  columns: ReadonlyArray<ExecutiveColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҲАТМИСТ. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  rowTone?: (row: TRow) => string | undefined;
  /** Сатри поёнӣ (ҷамъи СЕРВЕР) — `<tfoot>`. */
  footer?: ReactNode;
  style?: CSSProperties;
}

export function ExecutiveTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  footer,
  style,
}: ExecutiveTableProps<TRow>) {
  const { t } = useLocale();
  useExecutiveSharedStyles();

  return (
    <div className="bhx-table-wrap" style={style}>
      <table className="bhx-table">
        <caption style={srOnly}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                data-numeric={column.numeric === true ? "1" : undefined}
                style={column.width === undefined ? undefined : { width: column.width }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0
            ? Array.from({ length: skeletonRows }, (_, index) => (
                <tr key={`skeleton-${index}`}>
                  {columns.map((column) => (
                    <td key={column.key}>
                      <span className="bhx-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <ExecutiveSkeleton />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  style={
                    rowTone?.(row) === undefined
                      ? undefined
                      : { boxShadow: `inset 3px 0 0 0 ${rowTone(row)}` }
                  }
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      data-numeric={column.numeric === true ? "1" : undefined}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhx-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <span>{column.render(row)}</span>
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
      {loading && rows.length > 0 ? (
        <p
          role="status"
          style={{ margin: 0, padding: "8px 12px", fontSize: 12, color: executiveColors.textMuted }}
        >
          {t("executive.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface ExecutivePaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function ExecutivePagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: ExecutivePaginationProps) {
  const { t } = useLocale();
  useExecutiveSharedStyles();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("executive.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 10,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: executiveColors.textMuted }}>
        {`${t("executive.common.showing")}: ${from}–${to} ${t("executive.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <IconChevronLeft size={16} />
          {t("executive.common.previous")}
        </button>
        <span
          style={{ fontSize: 12, color: executiveColors.textMuted, fontVariantNumeric: "tabular-nums" }}
          aria-live="polite"
        >
          {`${page} ${t("executive.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("executive.common.next")}
          <IconChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}
