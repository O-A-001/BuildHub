"use client";

// FALLBACK-и маҳаллӣ — ниг. эзоҳи `useQueryState.ts`.
// API айнан ҳамон аст, ки дар вазифа зикр шудааст.

import { useUnitLocale } from "./unitI18n";

const PAGE_SIZES = [25, 50, 100, 200];

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const { t } = useUnitLocale();
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const current = Math.min(Math.max(1, page), pages);
  const firstRow = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const lastRow = Math.min(current * pageSize, total);

  return (
    <div className="row" style={{ justifyContent: "space-between" }}>
      <span className="muted">
        {t("common.showing")} {firstRow}–{lastRow} {t("common.of")} {total}
      </span>
      <div className="row">
        <label className="muted" htmlFor="bh-page-size">
          {t("units.list.perPage")}
        </label>
        <select
          id="bh-page-size"
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          style={{ maxWidth: 90 }}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => onPageChange(current - 1)} disabled={current <= 1}>
          {t("common.previous")}
        </button>
        <span className="muted">
          {t("common.page")} {current} {t("common.of")} {pages}
        </span>
        <button type="button" onClick={() => onPageChange(current + 1)} disabled={current >= pages}>
          {t("common.next")}
        </button>
      </div>
    </div>
  );
}

export default Pagination;
