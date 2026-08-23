"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии платформаи SaaS — ҳамон намунаи
// `WorkforceTable`-и Phase 8 бо синфҳои `bhsa-`-и худи модул (нусхабардорӣ, на
// import: қоидаи истиқлолияти домен).
//
// Дар экрани танг сатр ба КОРТ табдил меёбад ва ҳар ячейка нишонаи матнии
// худро мегирад: рӯйхати ҳисобномаҳо аз телефон низ кушода мешавад.

import type { CSSProperties, ReactNode } from "react";
import { useBhUiStyles } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { SaasSkeleton } from "./primitives";
import { saasColors, useSaasSharedStyles } from "./styles";

export interface SaasColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман дида намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface SaasTableProps<TRow> {
  columns: ReadonlyArray<SaasColumn<TRow>>;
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

export function SaasTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  footer,
  style,
}: SaasTableProps<TRow>) {
  const { t } = useLocale();
  // Ҳамаи ранг/ҳошия/сарлавҳаи uppercase аз `moduleCss("bhsa")` меояд.
  useSaasSharedStyles();

  return (
    <div className="bhsa-table-wrap" style={style}>
      <table className="bhsa-table">
        {/*
          `<caption>` ВИЗУАЛӢ пинҳон аст, вале дар a11y tree мемонад: ҷадвали
          беном барои корбари экранхон танҳо як тӯдаи ячейка буд.
        */}
        <caption
          style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}
        >
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={{ width: column.width }}
                data-numeric={column.numeric === true ? "1" : undefined}
                data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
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
                    <td
                      key={column.key}
                      data-numeric={column.numeric === true ? "1" : undefined}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhsa-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <SaasSkeleton />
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
                      <span className="bhsa-cell-label" aria-hidden="true">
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
        <p role="status" style={{ margin: 0, padding: "8px 12px", fontSize: 12, color: saasColors.textMuted }}>
          {t("saas.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface SaasPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function SaasPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: SaasPaginationProps) {
  const { t } = useLocale();
  useBhUiStyles();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("saas.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 4,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: saasColors.textMuted }}>
        {`${t("saas.common.showing")}: ${from}–${to} ${t("saas.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bh-btn bhsa-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          {t("saas.common.previous")}
        </button>
        <span style={{ fontSize: 12, color: saasColors.textMuted }} aria-live="polite">
          {`${page} ${t("saas.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn bhsa-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("saas.common.next")}
        </button>
      </div>
    </nav>
  );
}
