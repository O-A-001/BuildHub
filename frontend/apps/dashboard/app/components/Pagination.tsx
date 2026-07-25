"use client";

// Идоракунии саҳифабандии такрористифодашаванда ва дастрас (a11y).
//
// * ҳамаи матнҳо аз i18n мегиранд (`useT`);
// * тугмаҳои ғайрифаъол воқеан `disabled` мешаванд (на танҳо хира);
// * саҳифаи ҷорӣ бо `aria-current="page"` нишон дода мешавад;
// * хулосаи «аз ... то ... аз ...» `aria-live="polite"` дорад, то screen reader
//   баъди тағйири саҳифа онро эълон кунад.

import { useId, useMemo } from "react";
import { formatDecimal } from "@buildhub/i18n";
import { useT } from "./i18nExtra";

export const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50, 100];

export interface PaginationProps {
  /** Саҳифаи ҷорӣ, аз 1 сар мешавад. */
  page: number;
  pageSize: number;
  /** Шумораи умумии сабтҳо (`count`-и `Paginated<T>`). */
  count: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  /** Ҳангоми боркунӣ ҳама тугмаҳо баста мешаванд. */
  disabled?: boolean;
}

type PageItem = { kind: "page"; value: number } | { kind: "gap"; key: string };

/** Рӯйхати тугмаҳо: 1 ... n-1 [n] n+1 ... охирин. */
function buildPageItems(current: number, total: number): PageItem[] {
  const shown = new Set<number>([1, total, current - 1, current, current + 1]);
  const pages = [...shown].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);

  const items: PageItem[] = [];
  let previous = 0;
  for (const value of pages) {
    if (previous && value - previous > 1) items.push({ kind: "gap", key: `gap-${previous}` });
    items.push({ kind: "page", value });
    previous = value;
  }
  return items;
}

export default function Pagination({
  page,
  pageSize,
  count,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  disabled = false,
}: PaginationProps) {
  const { t, locale } = useT();
  const selectId = useId();

  const totalPages = Math.max(1, Math.ceil(count / Math.max(1, pageSize)));
  const current = Math.min(Math.max(1, page), totalPages);
  const items = useMemo(() => buildPageItems(current, totalPages), [current, totalPages]);

  const from = count === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(count, current * pageSize);
  const num = (value: number) => formatDecimal(locale, String(value), 0);

  return (
    <nav className="row" aria-label={t("pagination.label")} style={{ justifyContent: "space-between" }}>
      <p className="muted" aria-live="polite" style={{ margin: 0 }}>
        {t("common.showing")}: {num(from)}–{num(to)} {t("common.of")} {num(count)}
      </p>

      <div className="row" style={{ gap: 6 }}>
        <button
          type="button"
          onClick={() => onPageChange(current - 1)}
          disabled={disabled || current <= 1}
          aria-label={t("common.previous")}
        >
          {t("common.previous")}
        </button>

        {items.map((item) =>
          item.kind === "gap" ? (
            <span key={item.key} className="muted" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item.value}
              type="button"
              onClick={() => onPageChange(item.value)}
              disabled={disabled}
              aria-current={item.value === current ? "page" : undefined}
              aria-label={`${t("common.page")} ${num(item.value)}`}
              style={
                item.value === current
                  ? { fontWeight: 700, borderColor: "#2563eb", color: "#2563eb" }
                  : undefined
              }
            >
              {num(item.value)}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(current + 1)}
          disabled={disabled || current >= totalPages}
          aria-label={t("common.next")}
        >
          {t("common.next")}
        </button>
      </div>

      {onPageSizeChange && (
        <div className="row" style={{ gap: 6 }}>
          <label htmlFor={selectId} className="muted">
            {t("pagination.pageSize")}
          </label>
          <select
            id={selectId}
            value={String(pageSize)}
            disabled={disabled}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            style={{ maxWidth: 90 }}
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {num(size)}
              </option>
            ))}
          </select>
        </div>
      )}
    </nav>
  );
}
