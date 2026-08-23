"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии серверии МАРКАЗИ ҲУҶҶАТ — ҳамон намунаи
// Phase 8–12 бо синфҳои `bhd-`-и худи модул (нусхабардорӣ, на import: қоидаи
// истиқлолияти домен).
//
// Намуди ҷадвал (сарлавҳаи часпанда, hover, ҳошия, радиус) аз `moduleCss("bhd")`
// меояд — ин ҷо танҳо сохтор ва маъно мемонад. Дар экрани танг сатр ба КОРТ
// табдил меёбад ва ҳар ячейка нишонаи матнии худро мегирад: феҳристи ҳуҷҷат
// нӯҳ сутун дорад ва дар телефон ба рост мебаромад.

import { Fragment, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Button, IconChevronDown, IconChevronUp, bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { DocumentSkeleton } from "./primitives";
import { srOnly, useDocumentStyles } from "./styles";

export interface DocumentColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман дида намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface DocumentTableProps<TRow> {
  columns: ReadonlyArray<DocumentColumn<TRow>>;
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

export function DocumentTable<TRow>({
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
}: DocumentTableProps<TRow>) {
  const { t } = useLocale();
  useDocumentStyles();
  const [expanded, setExpanded] = useState<string | null>(null);

  const expandable = renderDetails !== undefined;
  const columnCount = columns.length + (expandable ? 1 : 0);

  return (
    <div className="bhd-table-wrap" style={style}>
      <table className="bhd-table">
        {/*
          `<caption>` ВИЗУАЛӢ пинҳон аст, вале дар a11y tree мемонад: ҷадвали
          беном барои корбари экранхон танҳо як тӯдаи ячейка буд.
        */}
        <caption style={srOnly}>{caption}</caption>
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
            {expandable ? (
              <th scope="col" style={{ width: 44 }}>
                <span style={srOnly}>{expandLabel ?? t("documents.common.action.open")}</span>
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
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhd-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <DocumentSkeleton />
                    </td>
                  ))}
                  {expandable ? <td /> : null}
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
                          data-numeric={column.numeric === true ? "1" : undefined}
                          data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                        >
                          <span className="bhd-cell-label" aria-hidden="true">
                            {column.header}
                          </span>
                          <span>{column.render(row)}</span>
                        </td>
                      ))}
                      {expandable ? (
                        <td>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="bhd-focusable"
                            aria-expanded={open}
                            icon={open ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                            onClick={() => setExpanded(open ? null : key)}
                          >
                            {open
                              ? (collapseLabel ?? t("documents.common.action.back"))
                              : (expandLabel ?? t("documents.common.action.open"))}
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                    {expandable && open ? (
                      <tr data-row-details={key}>
                        <td colSpan={columnCount} style={{ background: bhColors.surfaceMuted }}>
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
        <p role="status" style={{ margin: 0, padding: "8px 12px", fontSize: 12, color: bhColors.textMuted }}>
          {t("documents.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface DocumentPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function DocumentPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: DocumentPaginationProps) {
  const { t } = useLocale();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("documents.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 4,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: bhColors.textMuted }}>
        {`${t("documents.common.showing")}: ${from}–${to} ${t("documents.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <Button
          variant="secondary"
          size="sm"
          className="bhd-focusable"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          {t("documents.common.previous")}
        </Button>
        <span style={{ fontSize: 12, color: bhColors.textMuted }} aria-live="polite">
          {`${page} ${t("documents.common.of")} ${pageCount}`}
        </span>
        <Button
          variant="secondary"
          size="sm"
          className="bhd-focusable"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("documents.common.next")}
        </Button>
      </div>
    </nav>
  );
}
