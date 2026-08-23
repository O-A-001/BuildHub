"use client";

// Ҷадвали RESPONSIVE ва саҳифабандии сервер.
//
// *** ЧАРО ҶАДВАЛИ ХУДӢ, НА `CrmDataTable` ***
// `features/crm/shared` матни худро аз калидҳои `crm.*` мегирад ва ба домени
// CRM тааллуқ дорад — ҳамон сарҳаде, ки `features/construction/shared` қасдан
// нашикастааст. Ин ҷадвал ҳамон синфҳои `.bhc-table`-ро истифода мебарад, ки
// `CONSTRUCTION_SHARED_CSS` эълон кардааст.
//
// *** ЧАРО ДАР ТЕЛЕФОН САТР БА КОРТ ТАБДИЛ МЕЁБАД ***
// Нуқс ва санҷиш дар САЙТ, аз телефон, дар дасти прораб пур мешаванд. Ҷадвали
// уфуқии 8-сутуна дар экрани 360px хонданашаванда аст. CSS-и муштарак `thead`-ро
// пинҳон мекунад ва ҳар ячейка номи худро аз `data-label` мегирад — бинобар ин
// ҳар `td` ҲАТМАН нишонаи матнӣ дорад, вагарна дар телефон рақами беном мемонад.

import type { CSSProperties, ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { ConstructionSkeleton, constructionColors, useConstructionSharedStyles } from "../../shared";

export interface QualityColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман render намешавад. */
  hideOnMobile?: boolean;
  /** Ба рост тароз кардан (рақамҳо). */
  numeric?: boolean;
  width?: number | string;
}

export interface QualityTableProps<TRow> {
  columns: ReadonlyArray<QualityColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҲАТМист. */
  caption: string;
  loading?: boolean;
  /** Шумораи сатрҳои скелет ҳангоми боркунии АВВАЛ. */
  skeletonRows?: number;
  /** Сатрро таъкид мекунад (масалан мӯҳлат гузашт). */
  rowTone?: (row: TRow) => string | undefined;
  style?: CSSProperties;
}

export function QualityTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  style,
}: QualityTableProps<TRow>) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  return (
    <div className="bhc-table-wrap" style={style}>
      <table className="bhc-table">
        {/* `caption` визуалӣ пинҳон аст, вале дар a11y tree мемонад. */}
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
                      <span className="bhc-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <ConstructionSkeleton />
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
                      // Сутуни «танҳо-десктоп»: `moduleCss` онро дар экрани
                      // танг пинҳон мекунад — ниг. `shared/styles.ts`.
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      {/* Нишонаи матнӣ танҳо дар реҷаи корт намоён мешавад. */}
                      <span className="bhc-cell-label" aria-hidden="true">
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
            color: constructionColors.textMuted,
            borderTop: `1px solid ${constructionColors.border}`,
          }}
        >
          {t("construction.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface QualityPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/**
 * Саҳифабандии СЕРВЕРӢ.
 *
 * `pageCount` аз `count`-и сервер ҳисоб мешавад, на аз дарозии саҳифаи ҷорӣ:
 * саҳифаи охирин метавонад нопурра бошад ва «Навбатӣ» бармаҳал ғайрифаъол
 * мешуд.
 */
export function QualityPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: QualityPaginationProps) {
  const { t } = useLocale();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("construction.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 12,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
        {`${t("construction.common.showing")}: ${from}–${to} ${t("construction.common.of")} ${count}`}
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
          <IconChevronLeft size={14} />
          {t("construction.common.previous")}
        </button>
        {/* Ҳолати ҷорӣ ҳамчун МАТН — `aria-current` дар тугмаи ғайрифаъол
            барои screen reader кофӣ нест. */}
        <span style={{ fontSize: 12, color: constructionColors.textMuted }} aria-live="polite">
          {`${page} ${t("construction.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("construction.common.next")}
          <IconChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}
