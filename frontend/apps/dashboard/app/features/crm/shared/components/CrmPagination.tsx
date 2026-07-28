"use client";

// Саҳифабандии CRM.
//
// Ин ПЕЧОНАИ борики `app/components/Pagination.tsx`-и мавҷуда аст, на нусхаи
// дуюм. Он компонент аллакай ҳама чизи лозимаро дорад: `aria-current="page"`,
// хулосаи `aria-live`, тугмаҳои воқеан `disabled` ва интихоби ҳаҷми саҳифа —
// ва тестҳои худро дорад (`components/__tests__/Pagination.test.tsx`).
//
// Печона се чизи хоси CRM илова мекунад:
//   1. кор бо ҷавоби `PaginatedResponse<T>` (`count`) ҳамчун сарчашмаи ягона;
//   2. пинҳон кардани ихтиёрӣ, вақте ҳамагӣ як саҳифа ҳаст;
//   3. ҳаҷмҳои саҳифаи пешфарзи CRM (рӯйхатҳо дарозанд, 10 хеле кам аст).

import Pagination from "../../../../components/Pagination";

/** Ҳаҷмҳои саҳифаи пешфарзи рӯйхатҳои CRM. */
export const CRM_PAGE_SIZE_OPTIONS: readonly number[] = [25, 50, 100];

export interface CrmPaginationProps {
  /** Саҳифаи ҷорӣ, аз 1. */
  page: number;
  pageSize: number;
  /** `count`-и `PaginatedResponse<T>`. */
  count: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  /** Ҳангоми боркунӣ ҳама тугмаҳо баста мешаванд. */
  disabled?: boolean;
  /**
   * Агар ҳамагӣ як саҳифа бошад, чизе render намешавад.
   * Пешфарз `false`: хулосаи «Нишон дода шуд: 1–7 аз 7» худаш маълумоти
   * фоиданок аст ва набудани он корбарро дар бораи филтр ба шубҳа мемонад.
   */
  hideOnSinglePage?: boolean;
}

export function CrmPagination({
  page,
  pageSize,
  count,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = CRM_PAGE_SIZE_OPTIONS,
  disabled = false,
  hideOnSinglePage = false,
}: CrmPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(count / Math.max(1, pageSize)));
  if (hideOnSinglePage && totalPages <= 1) return null;

  return (
    <Pagination
      page={page}
      pageSize={pageSize}
      count={count}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      pageSizeOptions={pageSizeOptions}
      disabled={disabled}
    />
  );
}

export default CrmPagination;
