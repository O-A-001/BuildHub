"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии workforce. Дар экрани танг
// сатр ба корт табдил меёбад ва ҳар ячейка нишонаи матнии худро мегирад;
// ҷадвал ҳамеша дар контейнери `overflow-x: auto` меистад (ҳозирӣ аз телефон!).

import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { WorkforceSkeleton } from "./primitives";
import { numericStyle, workforceColors } from "./styles";

export interface WorkforceColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан ва рақами якхелабар. */
  numeric?: boolean;
  width?: number | string;
}

export interface WorkforceTableProps<TRow> {
  columns: ReadonlyArray<WorkforceColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҳатмист. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  style?: CSSProperties;
}

const cellStyle: CSSProperties = {
  padding: "10px 12px",
  borderBottom: `1px solid ${workforceColors.border}`,
  fontSize: 14,
};

const headStyle: CSSProperties = {
  ...cellStyle,
  fontSize: 12,
  fontWeight: 700,
  color: workforceColors.textMuted,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  borderBottom: `1px solid ${workforceColors.borderStrong}`,
};

export function WorkforceTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  style,
}: WorkforceTableProps<TRow>) {
  const { t } = useLocale();

  return (
    <div className="bhwi-table-wrap" style={style}>
      <table className="bhwi-table">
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
            ? Array.from({ length: skeletonRows }, (_unused, index) => (
                <tr key={`skeleton-${index}`}>
                  {columns.map((column) => (
                    <td key={column.key} style={cellStyle}>
                      <span className="bhwi-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <WorkforceSkeleton />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      style={{
                        ...cellStyle,
                        ...(column.numeric === true ? numericStyle : null),
                        textAlign: column.numeric === true ? "right" : "left",
                      }}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhwi-cell-label" aria-hidden="true">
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
          style={{ margin: "8px 0 0", fontSize: 12, color: workforceColors.textMuted }}
        >
          {t("workforce.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface WorkforcePaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function WorkforcePagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: WorkforcePaginationProps) {
  const { t } = useLocale();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  const buttonStyle: CSSProperties = {
    padding: "6px 14px",
    borderRadius: 8,
    border: `1px solid ${workforceColors.borderStrong}`,
    background: workforceColors.surface,
    cursor: "pointer",
    fontSize: 14,
  };

  return (
    <nav
      aria-label={t("common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 12,
      }}
    >
      <p style={{ margin: 0, fontSize: 13, color: workforceColors.textMuted }}>
        {`${t("common.showing")}: ${from}–${to} ${t("common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bhwi-focusable"
          style={buttonStyle}
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          {t("common.previous")}
        </button>
        <span style={{ fontSize: 13 }} aria-live="polite">
          {`${page} ${t("common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bhwi-focusable"
          style={buttonStyle}
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("common.next")}
        </button>
      </div>
    </nav>
  );
}
