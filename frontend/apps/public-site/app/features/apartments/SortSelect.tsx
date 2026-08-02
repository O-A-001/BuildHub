"use client";

// Интихоби тартиб ва андозаи саҳифа.
//
// Рӯйхати тартибҳо аз ҷавоби backend меояд (allowlist-и §6); агар ҷавоб
// ҳанӯз нарасида бошад, рӯйхати доимии қарордод истифода мешавад — назорати
// ягона дар ду ҷой такрор намешавад.

import { APT } from "./messages";
import { APARTMENT_PAGE_SIZES, APARTMENT_SORTS, type ApartmentSort } from "./types";
import type { Translate } from "./format";

export interface SortSelectProps {
  sort: ApartmentSort;
  pageSize: number;
  available: readonly ApartmentSort[] | null;
  availablePageSizes: readonly number[] | null;
  t: Translate;
  onSortChange: (sort: ApartmentSort) => void;
  onPageSizeChange: (pageSize: number) => void;
}

function isSort(value: string): value is ApartmentSort {
  return (APARTMENT_SORTS as readonly string[]).includes(value);
}

export function SortSelect({
  sort,
  pageSize,
  available,
  availablePageSizes,
  t,
  onSortChange,
  onPageSizeChange,
}: SortSelectProps) {
  const sorts = available && available.length > 0 ? available : APARTMENT_SORTS;
  const sizes =
    availablePageSizes && availablePageSizes.length > 0 ? availablePageSizes : APARTMENT_PAGE_SIZES;

  return (
    <div className="apt-sort">
      <div className="apt-filter-row">
        <label htmlFor="apt-sort">{t(APT.sortLabel)}</label>
        <select
          id="apt-sort"
          name="sort"
          value={sort}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isSort(value)) onSortChange(value);
          }}
        >
          {sorts.map((value) => (
            <option key={value} value={value}>
              {t(`public.apartments.sort.${value}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="apt-filter-row">
        <label htmlFor="apt-page-size">{t(APT.pageSizeLabel)}</label>
        <select
          id="apt-page-size"
          name="page_size"
          value={String(pageSize)}
          onChange={(event) => onPageSizeChange(Number(event.currentTarget.value))}
        >
          {sizes.map((size) => (
            <option key={size} value={String(size)}>
              {size}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
