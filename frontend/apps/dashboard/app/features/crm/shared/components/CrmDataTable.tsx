"use client";

// Ҷадвали ягонаи рӯйхатҳои CRM — компоненти generic ва ПУРРА презентатсионӣ.
//
// Он ҳеҷ дархост намефиристад ва ҳеҷ ҳолати домен надорад: сатрҳо, сутунҳо,
// тартиб ва интихоб ҳама аз берун меоянд, ҳар тағйир ҳамчун сигнал ба боло
// меравад (`onOrderingChange`, `onSelectionChange`).
//
// ТАРТИБ бо қарордоди DRF ифода мешавад: `"created_at"` = боло, `"-created_at"`
// = поён. Дар frontend ҳеҷ рӯйхати майдонҳо сахткод намешавад — сутун худаш
// мегӯяд, ки `sortable` аст ва кадом `sortField`-ро мефиристад.
//
// МОБИЛӢ: дар экрани то 720px ҷадвал ба КОРТ табдил меёбад (ниг.
// `CRM_SHARED_CSS`): `thead` пинҳон мешавад ва ҳар катак сарлавҳаи худро аз
// `<span class="crm-cell-label">` мегирад. Матни он аз ҳамон `header`-и i18n
// меояд, бинобар ин нусхаи дуюми матн лозим нест. Ҷадвали васеъ дар
// `.crm-table-wrap` бо `overflow-x: auto` мемонад.

import { useEffect, useMemo, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconChevronDown, IconChevronUp, IconClose } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { CrmEmptyState } from "./CrmEmptyState";
import { CrmErrorState } from "./CrmErrorState";
import { CrmSkeleton } from "./CrmLoadingState";
import { checkboxStyle, crmColors, srOnly, useCrmSharedStyles } from "./styles";

/**
 * Checkbox-и «ҳамаро интихоб кардан».
 *
 * `indeterminate` танҳо хосияти DOM аст (атрибути HTML надорад), бинобар ин
 * онро ба таври императивӣ тавассути `ref` гузоштан ЯГОНА роҳи дуруст аст.
 */
function SelectAllCheckbox({
  checked,
  indeterminate,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate: boolean;
  disabled: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (ref.current !== null) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      style={checkboxStyle}
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

export type CrmColumnAlign = "start" | "center" | "end";

export interface CrmColumn<T> {
  /** Калиди устувори React ва пешфарзи `sortField`. */
  key: string;
  /** Сарлавҳаи АЛЛАКАЙ тарҷумашуда. */
  header: string;
  render: (row: T) => ReactNode;
  sortable?: boolean;
  /** Номи майдони `ordering`-и backend, агар аз `key` фарқ кунад. */
  sortField?: string;
  width?: number | string;
  /** Дар мобилӣ комилан пинҳон мешавад (сутуни дуюмдараҷа). */
  hideOnMobile?: boolean;
  align?: CrmColumnAlign;
  /** Сарлавҳаи корти мобилӣ, агар аз `header` кӯтоҳтар лозим бошад. */
  mobileLabel?: string;
}

export interface CrmDataTableProps<T> {
  columns: ReadonlyArray<CrmColumn<T>>;
  rows: readonly T[];
  /** Калиди устувори сатр — одатан `row.id`. */
  rowKey: (row: T) => string;
  /** Тавсифи ҷадвал барои screen reader (`<caption>`-и ноаён). */
  caption?: string;

  loading?: boolean;
  skeletonRows?: number;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  onRetry?: () => void;

  /** `ordering`-и ҷорӣ дар шакли DRF (`"-created_at"`). */
  ordering?: string | null;
  onOrderingChange?: (ordering: string) => void;

  /** Интихоби сатрҳо фаъол мешавад, танҳо агар ҳар ду prop дода шаванд. */
  selectedIds?: readonly string[];
  onSelectionChange?: (ids: string[]) => void;
  /** Сатрҳое, ки интихоб намешаванд (масалан бойгонӣ). */
  isRowSelectable?: (row: T) => boolean;
  /** Номи дастрас барои checkbox-и сатр (масалан номи контакт). */
  rowLabel?: (row: T) => string;

  emptyTitle?: string;
  emptyHint?: string;
  /** Тугмаи амал дар ҳолати холӣ. */
  emptyAction?: ReactNode;
  /** `true` = «натиҷа нест» (филтр), `false` = «ҳанӯз маълумот нест». */
  filtered?: boolean;

  /** Сатри поёнӣ (ҷамъбаст). Мустақиман ба `<tfoot>` меафтад. */
  footer?: ReactNode;
  style?: CSSProperties;
}

function alignOf(align: CrmColumnAlign | undefined): CSSProperties["textAlign"] {
  if (align === "end") return "right";
  if (align === "center") return "center";
  return "left";
}

/**
 * Сутуни рост-ҳамсаф сутуни РАҚАМӢ аст (маблағ, фоиз, шумора): `data-numeric`
 * ба CSS-и муштарак мегӯяд, ки рақамҳоро tabular ва рост нишон диҳад, то
 * сутуни маблағ дар ҳар сатр дақиқ ҳамсаф бошад.
 */
function numericOf(align: CrmColumnAlign | undefined): "1" | undefined {
  return align === "end" ? "1" : undefined;
}

/** Нишонаи тартиб — танҳо визуалӣ; ҳолат дар `aria-sort`-и `<th>` аст. */
function SortMark({ state }: { state: "ascending" | "descending" | "none" }) {
  if (state === "ascending") return <IconChevronUp size={14} />;
  if (state === "descending") return <IconChevronDown size={14} />;
  return <IconChevronDown size={14} style={{ color: crmColors.borderStrong }} />;
}

export function CrmDataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  error = null,
  onRetry,
  ordering,
  onOrderingChange,
  selectedIds,
  onSelectionChange,
  isRowSelectable,
  rowLabel,
  emptyTitle,
  emptyHint,
  emptyAction,
  filtered = false,
  footer,
  style,
}: CrmDataTableProps<T>) {
  const { t } = useLocale();
  useCrmSharedStyles();

  const selectable = selectedIds !== undefined && onSelectionChange !== undefined;
  const selectedSet = useMemo(() => new Set(selectedIds ?? []), [selectedIds]);

  const columnCount = columns.length + (selectable ? 1 : 0);

  const selectableRows = useMemo(
    () => rows.filter((row) => (isRowSelectable ? isRowSelectable(row) : true)),
    [rows, isRowSelectable]
  );
  const pageIds = useMemo(() => selectableRows.map(rowKey), [selectableRows, rowKey]);
  const selectedOnPage = pageIds.filter((id) => selectedSet.has(id)).length;
  const allOnPageSelected = pageIds.length > 0 && selectedOnPage === pageIds.length;

  const toggleRow = (id: string, checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedSet);
    if (checked) next.add(id);
    else next.delete(id);
    onSelectionChange([...next]);
  };

  const togglePage = (checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedSet);
    for (const id of pageIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    onSelectionChange([...next]);
  };

  const sortStateOf = (field: string): "ascending" | "descending" | "none" => {
    if (ordering === field) return "ascending";
    if (ordering === `-${field}`) return "descending";
    return "none";
  };

  const toggleSort = (field: string) => {
    if (!onOrderingChange) return;
    onOrderingChange(ordering === field ? `-${field}` : field);
  };

  const showSkeleton = loading && rows.length === 0 && error === null;
  const showEmpty = !loading && rows.length === 0 && error === null;

  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      {/* Эълони боркунӣ барои screen reader — скелет худаш «хомӯш» аст. */}
      <span role="status" aria-live="polite" style={srOnly}>
        {loading ? t("crm.common.loading") : ""}
      </span>

      {selectable && selectedSet.size > 0 ? (
        <div
          className="row"
          style={{
            gap: 10,
            padding: "6px 8px 6px 12px",
            border: `1px solid ${crmColors.border}`,
            borderRadius: 8,
            background: crmColors.accentSoft,
            borderLeft: `3px solid ${crmColors.accent}`,
            fontSize: 13,
          }}
        >
          <span aria-live="polite" style={{ fontWeight: 600, color: crmColors.accentText }}>
            {t("crm.common.selected")}: {selectedSet.size}
          </span>
          <button
            type="button"
            className="bh-btn crm-focusable"
            data-variant="ghost"
            data-size="sm"
            onClick={() => onSelectionChange?.([])}
          >
            <IconClose size={14} />
            {t("crm.common.clearSelection")}
          </button>
        </div>
      ) : null}

      <div className="crm-table-wrap">
        <table
          className="crm-table"
          aria-busy={loading ? true : undefined}
          style={{ opacity: loading && rows.length > 0 ? 0.6 : 1 }}
        >
          {caption ? <caption style={srOnly}>{caption}</caption> : null}

          <thead>
            <tr>
              {selectable ? (
                <th scope="col" style={{ width: 36 }}>
                  <SelectAllCheckbox
                    checked={allOnPageSelected}
                    indeterminate={selectedOnPage > 0 && !allOnPageSelected}
                    disabled={pageIds.length === 0}
                    label={t("crm.common.selectAll")}
                    onChange={togglePage}
                  />
                </th>
              ) : null}

              {columns.map((column) => {
                const field = column.sortField ?? column.key;
                const state = column.sortable ? sortStateOf(field) : undefined;
                const canSort = Boolean(column.sortable && onOrderingChange);
                return (
                  <th
                    key={column.key}
                    scope="col"
                    className={column.hideOnMobile ? "crm-col-hide-mobile" : undefined}
                    aria-sort={state}
                    data-numeric={numericOf(column.align)}
                    style={{ width: column.width, textAlign: alignOf(column.align) }}
                  >
                    {canSort ? (
                      <button
                        type="button"
                        className="crm-focusable"
                        onClick={() => toggleSort(field)}
                        title={t("crm.common.sort")}
                        style={{
                          border: 0,
                          background: "transparent",
                          padding: 0,
                          font: "inherit",
                          color: state === "none" ? "inherit" : crmColors.text,
                          letterSpacing: "inherit",
                          textTransform: "inherit",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          cursor: "pointer",
                          borderRadius: 4,
                        }}
                      >
                        <span>{column.header}</span>
                        <SortMark state={state ?? "none"} />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {error !== null ? (
              <tr>
                <td colSpan={columnCount}>
                  <CrmErrorState compact message={error} onRetry={onRetry} />
                </td>
              </tr>
            ) : null}

            {showSkeleton
              ? Array.from({ length: Math.max(1, skeletonRows) }, (_unused, index) => (
                  <tr key={`skeleton-${index}`} aria-hidden="true">
                    {selectable ? (
                      <td>
                        <CrmSkeleton width={16} height={16} />
                      </td>
                    ) : null}
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={column.hideOnMobile ? "crm-col-hide-mobile" : undefined}
                      >
                        <CrmSkeleton width={index % 2 === 0 ? "80%" : "60%"} />
                      </td>
                    ))}
                  </tr>
                ))
              : null}

            {showEmpty ? (
              <tr>
                <td colSpan={columnCount}>
                  <CrmEmptyState
                    compact
                    variant={filtered ? "noResults" : "empty"}
                    title={emptyTitle}
                    hint={emptyHint}
                    action={emptyAction}
                  />
                </td>
              </tr>
            ) : null}

            {rows.map((row) => {
              const id = rowKey(row);
              const rowSelectable = selectable && (isRowSelectable ? isRowSelectable(row) : true);
              return (
                <tr
                  key={id}
                  data-row-id={id}
                  data-selected={selectable && selectedSet.has(id) ? "true" : undefined}
                >
                  {selectable ? (
                    <td>
                      <span className="crm-cell-label">{t("crm.common.select")}</span>
                      <input
                        type="checkbox"
                        style={checkboxStyle}
                        checked={selectedSet.has(id)}
                        disabled={!rowSelectable}
                        aria-label={rowLabel ? rowLabel(row) : t("crm.common.select")}
                        onChange={(event) => toggleRow(id, event.target.checked)}
                      />
                    </td>
                  ) : null}

                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={column.hideOnMobile ? "crm-col-hide-mobile" : undefined}
                      data-numeric={numericOf(column.align)}
                      style={{ textAlign: alignOf(column.align) }}
                    >
                      <span className="crm-cell-label">
                        {column.mobileLabel ?? column.header}
                      </span>
                      <span className="crm-cell-value">{column.render(row)}</span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>

          {footer ? (
            <tfoot>
              <tr>
                <td colSpan={columnCount}>{footer}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </div>
  );
}

export default CrmDataTable;
