"use client";

// Идоракунии саҳифабандии такрористифодашаванда ва дастрас (a11y).
//
// * ҳамаи матнҳо аз i18n мегиранд (`useT`);
// * тугмаҳои ғайрифаъол воқеан `disabled` мешаванд (на танҳо хира);
// * саҳифаи ҷорӣ бо `aria-current="page"` нишон дода мешавад — ва бо шакл:
//   плейти графитӣ бо матни сафед, на танҳо бо ранг (§28);
// * хулосаи «аз ... то ... аз ...» `aria-live="polite"` дорад, то screen reader
//   баъди тағйири саҳифа онро эълон кунад.

import { useId, useMemo } from "react";
import { formatDecimal } from "@buildhub/i18n";
import { IconChevronLeft, IconChevronRight, bhColors, useBhUiStyles } from "@buildhub/ui";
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
  useBhUiStyles();
  const { t, locale } = useT();
  const selectId = useId();

  const totalPages = Math.max(1, Math.ceil(count / Math.max(1, pageSize)));
  const current = Math.min(Math.max(1, page), totalPages);
  const items = useMemo(() => buildPageItems(current, totalPages), [current, totalPages]);

  const from = count === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(count, current * pageSize);
  const num = (value: number) => formatDecimal(locale, String(value), 0);

  return (
    <nav
      aria-label={t("pagination.label")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px 16px",
      }}
    >
      <p className="muted" aria-live="polite" style={{ margin: 0, fontSize: 12 }}>
        {t("common.showing")}: {num(from)}–{num(to)} {t("common.of")} {num(count)}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          onClick={() => onPageChange(current - 1)}
          disabled={disabled || current <= 1}
          aria-label={t("common.previous")}
        >
          <IconChevronLeft size={14} />
          {t("common.previous")}
        </button>

        {items.map((item) =>
          item.kind === "gap" ? (
            <span
              key={item.key}
              className="muted"
              aria-hidden="true"
              style={{ padding: "0 4px", fontSize: 12 }}
            >
              …
            </span>
          ) : (
            <button
              key={item.value}
              type="button"
              className="bh-btn"
              data-variant={item.value === current ? "dark" : "ghost"}
              data-size="sm"
              onClick={() => onPageChange(item.value)}
              disabled={disabled}
              aria-current={item.value === current ? "page" : undefined}
              aria-label={`${t("common.page")} ${num(item.value)}`}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {num(item.value)}
            </button>
          )
        )}

        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          onClick={() => onPageChange(current + 1)}
          disabled={disabled || current >= totalPages}
          aria-label={t("common.next")}
        >
          {t("common.next")}
          <IconChevronRight size={14} />
        </button>
      </div>

      {onPageSizeChange && (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label htmlFor={selectId} style={{ fontSize: 12, color: bhColors.textMuted }}>
            {t("pagination.pageSize")}
          </label>
          <select
            id={selectId}
            value={String(pageSize)}
            disabled={disabled}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            style={{ width: "auto", minWidth: 76 }}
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
