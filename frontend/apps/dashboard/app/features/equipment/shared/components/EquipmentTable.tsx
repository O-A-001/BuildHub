"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверӣ — ҳамон нақшаи `QualityTable`.
//
// Дар телефон сатр ба «корт» табдил меёбад: CSS-и муштарак `thead`-ро пинҳон
// мекунад ва ҳар ячейка номи худро аз `.bhe-cell-label` мегирад.

import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { equipmentColors } from "../styles";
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

const cellStyle: CSSProperties = {
  padding: "10px 12px",
  borderBottom: `1px solid ${equipmentColors.border}`,
  fontSize: 14,
};

const headStyle: CSSProperties = {
  ...cellStyle,
  fontSize: 12,
  fontWeight: 700,
  color: equipmentColors.textMuted,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  borderBottom: `1px solid ${equipmentColors.borderStrong}`,
};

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

  return (
    <div className="bhe-table-wrap" style={style}>
      <table className="bhe-table">
        <caption
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clipPath: "inset(50%)",
          }}
        >
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={{
                  ...headStyle,
                  textAlign: column.numeric === true ? "right" : "left",
                  width: column.width,
                }}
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
                    <td key={column.key} style={cellStyle}>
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
                      style={{
                        ...cellStyle,
                        textAlign: column.numeric === true ? "right" : "left",
                      }}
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
        <p role="status" style={{ margin: "8px 0 0", fontSize: 12, color: equipmentColors.textMuted }}>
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
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  const buttonStyle: CSSProperties = {
    padding: "6px 14px",
    borderRadius: 8,
    border: `1px solid ${equipmentColors.borderStrong}`,
    background: equipmentColors.surface,
    cursor: "pointer",
    fontSize: 14,
  };

  return (
    <nav
      aria-label={t("equipment.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 12,
      }}
    >
      <p style={{ margin: 0, fontSize: 13, color: equipmentColors.textMuted }}>
        {`${t("equipment.common.showing")}: ${from}–${to} ${t("equipment.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bhe-focusable"
          style={buttonStyle}
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          {t("equipment.common.previous")}
        </button>
        <span style={{ fontSize: 13 }} aria-live="polite">
          {`${page} ${t("equipment.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bhe-focusable"
          style={buttonStyle}
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("equipment.common.next")}
        </button>
      </div>
    </nav>
  );
}
