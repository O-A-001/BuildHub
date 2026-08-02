"use client";

// Саҳифабандии дастраси натиҷаҳои ҷустуҷӯ.
//
// Бандҳо истиноди ВОҚЕӢ (`<a href>`) мебошанд: клики миёна/«кушодан дар
// варақаи нав» кор мекунад. Клики оддӣ бо `preventDefault` боздошта мешавад ва
// навигатсия аз тариқи ҳамон механизми URL меравад — саҳифа аз нав бор
// намешавад.

import type { MouseEvent } from "react";

import { SEARCH } from "./messages";
import type { Translate } from "./format";

export interface SearchPaginationProps {
  page: number;
  totalPages: number;
  t: Translate;
  hrefFor: (page: number) => string;
  onNavigate: (page: number) => void;
}

/** Бандҳои намоишӣ: аввал, охир, ҷорӣ ±1; фосилаҳо бо «…». */
export function searchPaginationItems(page: number, totalPages: number): (number | "gap")[] {
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const visible = [...pages]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);

  const items: (number | "gap")[] = [];
  let previous = 0;
  for (const value of visible) {
    if (previous !== 0 && value - previous > 1) items.push("gap");
    items.push(value);
    previous = value;
  }
  return items;
}

export function SearchPagination({
  page,
  totalPages,
  t,
  hrefFor,
  onNavigate,
}: SearchPaginationProps) {
  if (totalPages <= 1) return null;
  const items = searchPaginationItems(page, totalPages);

  const go = (target: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(target);
  };

  return (
    <nav className="search-pagination" aria-label={t(SEARCH.paginationLabel)}>
      <ul>
        <li>
          {page > 1 ? (
            <a href={hrefFor(page - 1)} rel="prev" onClick={go(page - 1)}>
              {t(SEARCH.paginationPrevious)}
            </a>
          ) : (
            <span aria-hidden="true">{t(SEARCH.paginationPrevious)}</span>
          )}
        </li>
        {items.map((item, index) =>
          item === "gap" ? (
            <li key={`gap-${index}`} className="search-pagination-gap">
              <span aria-hidden="true">…</span>
            </li>
          ) : (
            <li key={item}>
              <a
                href={hrefFor(item)}
                aria-current={item === page ? "page" : undefined}
                aria-label={`${t(SEARCH.paginationPage)} ${item}`}
                onClick={go(item)}
              >
                {item}
              </a>
            </li>
          ),
        )}
        <li>
          {page < totalPages ? (
            <a href={hrefFor(page + 1)} rel="next" onClick={go(page + 1)}>
              {t(SEARCH.paginationNext)}
            </a>
          ) : (
            <span aria-hidden="true">{t(SEARCH.paginationNext)}</span>
          )}
        </li>
      </ul>
    </nav>
  );
}
