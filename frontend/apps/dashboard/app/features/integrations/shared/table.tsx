"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии МАРКАЗИ ИНТЕГРАТСИЯ — ҳамон
// намунаи Phase 8–11 бо синфҳои `bhin-`-и худи модул (нусхабардорӣ, на import:
// қоидаи истиқлолияти домен).
//
// Дар экрани танг сатр ба КОРТ табдил меёбад ва ҳар ячейка нишонаи матнии
// худро мегирад: журнали таҳвил аксаран аз телефон кушода мешавад, зеро
// ҳодиса шаб рух медиҳад.
//
// *** ЧАРО САТРИ КУШОДАШАВАНДА ДАР ҲАМИН ФАЙЛ АСТ ***
// Журнали таҳвил бе кушодани сатр бефоида аст: payload, сарлавҳаҳо ва порчаи
// ҷавоб дар як ячейка ҷо намешаванд. Гузоштани он ба саҳифа маънои онро дошт,
// ки ҳар ҷадвали оянда механизми худро месозад ва `aria-expanded` дар нисфи
// онҳо фаромӯш мешавад.

import { Fragment, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { IntegrationSkeleton } from "./primitives";
import { integrationColors } from "./styles";

export interface IntegrationColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман дида намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface IntegrationTableProps<TRow> {
  columns: ReadonlyArray<IntegrationColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҲАТМИСТ. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  /**
   * Тафсилоти сатр. Агар дода шавад, ҳар сатр тугмаи кушодан мегирад ва
   * тафсилот дар сатри дуюми `<tbody>` render мешавад.
   */
  renderDetails?: (row: TRow) => ReactNode;
  expandLabel?: string;
  collapseLabel?: string;
  footer?: ReactNode;
  style?: CSSProperties;
}

const cellStyle: CSSProperties = {
  padding: "10px 12px",
  borderBottom: `1px solid ${integrationColors.border}`,
  fontSize: 14,
};

const headStyle: CSSProperties = {
  ...cellStyle,
  fontSize: 12,
  fontWeight: 700,
  color: integrationColors.textMuted,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  borderBottom: `1px solid ${integrationColors.borderStrong}`,
};

export function IntegrationTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  renderDetails,
  expandLabel,
  collapseLabel,
  footer,
  style,
}: IntegrationTableProps<TRow>) {
  const { t } = useLocale();
  const [expanded, setExpanded] = useState<string | null>(null);

  const expandable = renderDetails !== undefined;
  const columnCount = columns.length + (expandable ? 1 : 0);

  return (
    <div className="bhin-table-wrap" style={style}>
      <table className="bhin-table">
        {/*
          `<caption>` ВИЗУАЛӢ пинҳон аст, вале дар a11y tree мемонад: ҷадвали
          беном барои корбари экранхон танҳо як тӯдаи ячейка буд.
        */}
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
                data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
              >
                {column.header}
              </th>
            ))}
            {expandable ? (
              <th scope="col" style={{ ...headStyle, width: 44 }}>
                <span
                  style={{
                    position: "absolute",
                    width: 1,
                    height: 1,
                    overflow: "hidden",
                    clipPath: "inset(50%)",
                  }}
                >
                  {expandLabel ?? t("integrations.deliveries.expand")}
                </span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0
            ? Array.from({ length: skeletonRows }, (_unused, index) => (
                <tr key={`skeleton-${index}`}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      style={cellStyle}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhin-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <IntegrationSkeleton />
                    </td>
                  ))}
                  {expandable ? <td style={cellStyle} /> : null}
                </tr>
              ))
            : rows.map((row) => {
                const key = rowKey(row);
                const open = expanded === key;
                return (
                  // `Fragment` бо калид: сатри асосӣ ва сатри тафсилот ду
                  // унсури ҳамсояи `<tbody>`-анд ва бе калиди умумӣ React
                  // ҳангоми филтр кардан ҳолати кушодаро ба сатри дигар мебурд.
                  <Fragment key={key}>
                    <tr data-row={key}>
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          style={{
                            ...cellStyle,
                            textAlign: column.numeric === true ? "right" : "left",
                          }}
                          data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                        >
                          <span className="bhin-cell-label" aria-hidden="true">
                            {column.header}
                          </span>
                          <span>{column.render(row)}</span>
                        </td>
                      ))}
                      {expandable ? (
                        <td style={cellStyle}>
                          <button
                            type="button"
                            className="bhin-focusable"
                            aria-expanded={open}
                            onClick={() => setExpanded(open ? null : key)}
                          >
                            {open
                              ? (collapseLabel ?? t("integrations.deliveries.collapse"))
                              : (expandLabel ?? t("integrations.deliveries.expand"))}
                          </button>
                        </td>
                      ) : null}
                    </tr>
                    {expandable && open ? (
                      <tr data-row-details={key}>
                        <td
                          colSpan={columnCount}
                          style={{ ...cellStyle, background: integrationColors.surfaceMuted }}
                        >
                          {renderDetails(row)}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
      {loading && rows.length > 0 ? (
        <p
          role="status"
          style={{ margin: "8px 0 0", fontSize: 12, color: integrationColors.textMuted }}
        >
          {t("integrations.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface IntegrationPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function IntegrationPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: IntegrationPaginationProps) {
  const { t } = useLocale();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  const buttonStyle: CSSProperties = {
    padding: "6px 14px",
    borderRadius: 8,
    border: `1px solid ${integrationColors.borderStrong}`,
    background: integrationColors.surface,
    cursor: "pointer",
    fontSize: 14,
  };

  return (
    <nav
      aria-label={t("integrations.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 12,
      }}
    >
      <p style={{ margin: 0, fontSize: 13, color: integrationColors.textMuted }}>
        {`${t("integrations.common.showing")}: ${from}–${to} ${t("integrations.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bhin-focusable"
          style={buttonStyle}
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          {t("integrations.common.previous")}
        </button>
        <span style={{ fontSize: 13 }} aria-live="polite">
          {`${page} ${t("integrations.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bhin-focusable"
          style={buttonStyle}
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("integrations.common.next")}
        </button>
      </div>
    </nav>
  );
}
