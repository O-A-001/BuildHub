"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверӣ — ҳамон нақшаи `QualityTable`.
//
// Дар телефон сатр ба «корт» табдил меёбад: CSS-и муштарак `thead`-ро пинҳон
// мекунад ва ҳар ячейка номи худро аз `.bhe-cell-label` мегирад. Сарлавҳаи
// болохати часпак ва рақамҳои рост (`data-numeric`) аз `moduleCss("bhe")`.

import type { CSSProperties, ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { equipmentColors, srOnly, useEquipmentSharedStyles } from "../styles";
import { EquipmentSkeleton } from "./primitives";

export interface EquipmentColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  numeric?: boolean;
  width?: number | string;
}

export interface EquipmentTableProps<TRow> {
  columns: ReadonlyArray<EquipmentColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҳатмист. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  /** Сатрро таъкид мекунад (масалан мӯҳлат гузашт). */
  rowTone?: (row: TRow) => string | undefined;
  style?: CSSProperties;
}

export function EquipmentTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  style,
}: EquipmentTableProps<TRow>) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  return (
    <div className="bhe-table-wrap" style={style}>
      <table className="bhe-table">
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
                      <span className="bhe-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <EquipmentSkeleton />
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
                      <span className="bhe-cell-label" aria-hidden="true">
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
            color: equipmentColors.textMuted,
            borderTop: `1px solid ${equipmentColors.border}`,
          }}
        >
          {t("equipment.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface EquipmentPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ: `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function EquipmentPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: EquipmentPaginationProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("equipment.common.page")}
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
          color: equipmentColors.textMuted,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {`${t("equipment.common.showing")}: ${from}–${to} ${t("equipment.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bh-btn bhe-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <IconChevronLeft size={14} />
          {t("equipment.common.previous")}
        </button>
        <span
          style={{ fontSize: 12, color: equipmentColors.textMuted, fontVariantNumeric: "tabular-nums" }}
          aria-live="polite"
        >
          {`${page} ${t("equipment.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn bhe-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("equipment.common.next")}
          <IconChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}
