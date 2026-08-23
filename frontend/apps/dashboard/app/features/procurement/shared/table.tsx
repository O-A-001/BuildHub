"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии таъминот — ҳамон намунаи
// `QualityTable`-и Phase 5 бо синфҳои `bhp-`-и худи модул. Дар экрани танг
// сатр ба корт табдил меёбад ва ҳар ячейка нишонаи матнии худро мегирад.
//
// Намуд («дафтари ҳисоб»): сарлавҳаи болохати часпак, рақамҳо дар рост бо
// рақамҳои tabular — ҳамааш аз CSS-и `moduleCss("bhp")` меояд, ин ҷо танҳо
// атрибутҳо (`data-numeric`) гузошта мешаванд.

import type { CSSProperties, ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { ProcurementSkeleton } from "./primitives";
import { procurementColors, srOnly, useProcurementSharedStyles } from "./styles";

export interface ProcurementColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface ProcurementTableProps<TRow> {
  columns: ReadonlyArray<ProcurementColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҳатмист. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  rowTone?: (row: TRow) => string | undefined;
  style?: CSSProperties;
}

export function ProcurementTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  style,
}: ProcurementTableProps<TRow>) {
  const { t } = useLocale();
  useProcurementSharedStyles();

  return (
    <div className="bhp-table-wrap" style={style}>
      <table className="bhp-table">
        <caption style={srOnly}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                data-numeric={column.numeric === true ? "1" : undefined}
                style={{ width: column.width }}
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
                      <span className="bhp-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <ProcurementSkeleton />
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
                      <span className="bhp-cell-label" aria-hidden="true">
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
          style={{
            margin: 0,
            padding: "8px 12px",
            fontSize: 12,
            color: procurementColors.textMuted,
            borderTop: `1px solid ${procurementColors.border}`,
          }}
        >
          {t("procurement.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface ProcurementPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function ProcurementPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: ProcurementPaginationProps) {
  const { t } = useLocale();
  useProcurementSharedStyles();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("procurement.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 4,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: 12,
          color: procurementColors.textMuted,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {`${t("procurement.common.showing")}: ${from}–${to} ${t("procurement.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bh-btn bhp-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <IconChevronLeft size={14} />
          {t("procurement.common.previous")}
        </button>
        <span
          style={{ fontSize: 12, color: procurementColors.textMuted, fontVariantNumeric: "tabular-nums" }}
          aria-live="polite"
        >
          {`${page} ${t("procurement.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn bhp-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("procurement.common.next")}
          <IconChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}
