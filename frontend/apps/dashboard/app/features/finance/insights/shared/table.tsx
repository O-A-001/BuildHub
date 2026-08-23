"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии молия — нусхаи қабати insights
// (ниг. шарҳи `./styles.ts`). Дар экрани танг сатр ба корт табдил меёбад ва
// ҳар ячейка нишонаи матнии худро мегирад; ҷадвал ҳамеша дар контейнери
// `overflow-x: auto` меистад.
//
// Намуд пурра аз CSS-и `moduleCss("bhfi")` меояд (сарлавҳаи часпаки uppercase,
// ҳошияҳо, hover, сутуни рақамӣ ба рост бо рақамҳои ҳамбар): ин ҷо танҳо
// сохтор ва аломатҳо.

import type { CSSProperties, ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { FinanceSkeleton } from "./primitives";
import { financeColors, srOnly, useFinanceSharedStyles } from "./styles";

export interface FinanceColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан ва рақами якхелабар (пул ва миқдор). */
  numeric?: boolean;
  width?: number | string;
}

export interface FinanceTableProps<TRow> {
  columns: ReadonlyArray<FinanceColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҳатмист. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  rowTone?: (row: TRow) => string | undefined;
  /** Сатри ҷамъбаст (`<tfoot>`) — рақамҳои СЕРВЕР, на ҷамъи клиентӣ. */
  footer?: ReactNode;
  style?: CSSProperties;
}

export function FinanceTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  footer,
  style,
}: FinanceTableProps<TRow>) {
  const { t } = useLocale();
  useFinanceSharedStyles();

  return (
    <div className="bhfi-table-wrap" style={style}>
      <table className="bhfi-table">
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
            ? Array.from({ length: skeletonRows }, (_unused, index) => (
                <tr key={`skeleton-${index}`}>
                  {columns.map((column) => (
                    <td key={column.key}>
                      <span className="bhfi-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <FinanceSkeleton />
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
                      <span className="bhfi-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <span>{column.render(row)}</span>
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
        {footer}
      </table>
      {loading && rows.length > 0 ? (
        <p
          role="status"
          style={{ margin: 0, padding: "8px 12px", fontSize: 12, color: financeColors.textMuted }}
        >
          {t("finance.common.loadingNumbers")}
        </p>
      ) : null}
    </div>
  );
}

export interface FinancePaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function FinancePagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: FinancePaginationProps) {
  const { t } = useLocale();
  useFinanceSharedStyles();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 10,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: financeColors.textMuted }}>
        {`${t("common.showing")}: ${from}–${to} ${t("common.of")} ${count}`}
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
          {t("common.previous")}
        </button>
        <span
          style={{ fontSize: 12, color: financeColors.textMuted, fontVariantNumeric: "tabular-nums" }}
          aria-live="polite"
        >
          {`${page} ${t("common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("common.next")}
          <IconChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}
