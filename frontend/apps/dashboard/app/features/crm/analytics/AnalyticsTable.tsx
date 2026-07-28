"use client";

// Ҷадвали ҲАҚИҚИИ таҳлил — алтернативаи дастраси ҳар диаграмма.
//
// *** ЧАРО НЕ `CrmDataTable`-и муштарак ***
// Он барои РӮЙХАТ сохта шудааст: сортировка, интихоби сатрҳо, саҳифабандӣ,
// skeleton. Ҳисоботи таҳлил ҳеҷ яке аз онҳоро надорад, вале як чизи ҳатмиро
// талаб мекунад, ки `CrmDataTable` дода наметавонад — ТАЪРИФИ МЕТРИКА дар худи
// сарлавҳаи сутун. Рақами таҳлилӣ бе таъриф хатарнок аст: «конверсия 12 %» бе
// донистани махраҷ ду одамро ба ду хулосаи гуногун меорад.
//
// Таъриф ДУ РОҲ дода мешавад ва ин қасдан аст:
//   * `title` — tooltip барои корбари муш;
//   * матни ноаён дар дохили `<th>` — барои screen reader, зеро `title`-ро
//     баъзе screen reader-ҳо умуман намехонанд ва дар дастгоҳи ламсӣ он умуман
//     кушода намешавад.
//
// `<caption>` ҲАМЕША ҲАСТ ва НАМОЁН аст: он мегӯяд, ки ҷадвал кадом маҷмӯаро
// нишон медиҳад — ин ҳам талаботи дастрасӣ ва ҳам фоидаи оддии хониш аст.
//
// МОБИЛӢ: ҳамон синфҳои `.crm-table` истифода мешаванд, бинобар ин дар экрани
// то 720px ҷадвал ба КОРТ табдил меёбад ва ҳар катак сарлавҳаи худро аз
// `<span class="crm-cell-label">` мегирад — ҳамон рафтори тамоми CRM.

import type { CSSProperties, ReactNode } from "react";
import { crmColors, srOnly, useCrmSharedStyles } from "../shared";

export type AnalyticsAlign = "start" | "end";

export interface AnalyticsTableColumn<T> {
  /** Калиди устувори React ва сарлавҳаи корти мобилӣ. */
  key: string;
  /** Сарлавҳаи АЛЛАКАЙ тарҷумашуда. */
  header: string;
  /** ТАЪРИФИ метрика (аз i18n) — tooltip + матни ноаён. */
  hint?: string;
  align?: AnalyticsAlign;
  /** Сутуни аввал одатан `rowHeader` аст — он `<th scope="row">` мешавад. */
  rowHeader?: boolean;
  render: (row: T) => ReactNode;
}

export interface AnalyticsTableProps<T> {
  /** `<caption>` — тавсифи маҷмӯаи маълумот. */
  caption: string;
  columns: ReadonlyArray<AnalyticsTableColumn<T>>;
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** Сатри ҷамъбаст — мустақиман ба `<tfoot>`. */
  footer?: ReactNode;
  style?: CSSProperties;
}

const CELL: CSSProperties = { padding: "6px 8px", verticalAlign: "top" };

export function AnalyticsTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  footer,
  style,
}: AnalyticsTableProps<T>) {
  useCrmSharedStyles();

  return (
    <div className="crm-table-wrap">
      <table className="crm-table" style={{ fontSize: 13, ...style }}>
        <caption
          style={{
            textAlign: "start",
            color: crmColors.textMuted,
            paddingBottom: 6,
            fontSize: 12,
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
                title={column.hint}
                style={{
                  ...CELL,
                  textAlign: column.align ?? "start",
                  borderBottom: `1px solid ${crmColors.border}`,
                  whiteSpace: "nowrap",
                }}
              >
                {column.header}
                {column.hint ? <span style={srOnly}>. {column.hint}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) =>
                column.rowHeader ? (
                  <th
                    key={column.key}
                    scope="row"
                    style={{
                      ...CELL,
                      textAlign: column.align ?? "start",
                      fontWeight: 500,
                      borderBottom: `1px solid ${crmColors.surfaceMuted}`,
                    }}
                  >
                    <span className="crm-cell-label">{column.header}</span>
                    <span className="crm-cell-value">{column.render(row)}</span>
                  </th>
                ) : (
                  <td
                    key={column.key}
                    style={{
                      ...CELL,
                      textAlign: column.align ?? "start",
                      borderBottom: `1px solid ${crmColors.surfaceMuted}`,
                    }}
                  >
                    <span className="crm-cell-label">{column.header}</span>
                    <span className="crm-cell-value">{column.render(row)}</span>
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
    </div>
  );
}

export default AnalyticsTable;
