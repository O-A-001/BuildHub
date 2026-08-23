"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии мизи кории муштариён — ҳамон
// намунаи `WorkforceTable`-и Phase 8 бо синфҳои `bhcu-`-и худи модул.
//
// Намуд (ҳошия, сарлавҳаи часпанда, hover, тарозии рақамӣ) аз `moduleCss`
// меояд — ин ҷо танҳо сохтор ва атрибутҳои `data-*`.

import type { CSSProperties, ReactNode } from "react";
import { useCustomersText } from "./labels";
import { CustomersSkeleton } from "./primitives";
import { customersColors, srOnly } from "./styles";

export interface CustomersColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface CustomersTableProps<TRow> {
  columns: ReadonlyArray<CustomersColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҳатмист. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  style?: CSSProperties;
}

export function CustomersTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  style,
}: CustomersTableProps<TRow>) {
  const { ct } = useCustomersText();

  return (
    <div className="bhcu-table-wrap" style={style}>
      <table className="bhcu-table">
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
                      <span className="bhcu-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <CustomersSkeleton />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      data-numeric={column.numeric === true ? "1" : undefined}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhcu-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <span>{column.render(row)}</span>
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
      {loading && rows.length > 0 ? (
        <p
          role="status"
          style={{ margin: 0, padding: "8px 12px", fontSize: 12, color: customersColors.textMuted }}
        >
          {ct("customers.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface CustomersPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function CustomersPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: CustomersPaginationProps) {
  const { ct } = useCustomersText();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={ct("customers.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 4,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: customersColors.textMuted }}>
        {`${ct("customers.common.showing")}: ${from}–${to} ${ct("customers.common.of")} ${count}`}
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
          {ct("customers.common.previous")}
        </button>
        <span
          style={{ fontSize: 12, color: customersColors.textMuted, fontVariantNumeric: "tabular-nums" }}
          aria-live="polite"
        >
          {`${page} ${ct("customers.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {ct("customers.common.next")}
        </button>
      </div>
    </nav>
  );
}
