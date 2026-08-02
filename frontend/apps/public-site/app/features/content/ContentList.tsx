// Рӯйхати мазмун бо филтри рубрика ва саҳифабандӣ.
//
// Компонент СЕРВЕРӢ аст: маълумот дар SSR гирифта мешавад, ҳолати филтр дар
// URL зиндагӣ мекунад ва ҳар тағйир навигатсияи муқаррарии Next аст. Барои ин
// бахш `useState` лозим нест — филтрҳо чанд ва оддианд, ва пайванди воқеӣ
// (`<a>`) ҳам барои crawler ва ҳам барои корбари бе JS кор мекунад.

import Link from "next/link";

import type { Translate } from "./format";
import { CNT, sortKey } from "./messages";
import { ContentCard } from "./ContentCard";
import { ContentEmptyState } from "./ContentStates";
import { CONTENT_SORTS, type ContentListResponse } from "./types";

export interface ContentListProps {
  data: ContentListResponse;
  locale: string;
  prefix: string;
  /** Роҳи базавии бахш бе префикс, масалан `/tg/news`. */
  basePath: string;
  activeCategory: string | null;
  activeSort: string;
  t: Translate;
}

/** URL-и бахш бо параметрҳои додашуда — қимати пешфарз дар URL намемонад. */
function sectionHref(
  basePath: string,
  params: { category?: string | null; sort?: string; page?: number },
): string {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function ContentList({
  data,
  locale,
  prefix,
  basePath,
  activeCategory,
  activeSort,
  t,
}: ContentListProps) {
  const hasCategories = data.categories.length > 0;

  return (
    <section className="cnt-section" aria-label={t(CNT.resultsRegion)}>
      {hasCategories ? (
        <nav className="cnt-filters" aria-label={t(CNT.filterCategory)}>
          <Link
            href={sectionHref(basePath, { sort: activeSort })}
            className="cnt-filter"
            aria-current={activeCategory === null ? "true" : undefined}
          >
            {t(CNT.filterAll)}
          </Link>
          {data.categories.map((category) => (
            <Link
              key={category.slug}
              href={sectionHref(basePath, { category: category.slug, sort: activeSort })}
              className="cnt-filter"
              aria-current={activeCategory === category.slug ? "true" : undefined}
            >
              {category.label}
            </Link>
          ))}
        </nav>
      ) : null}

      <nav className="cnt-sorts" aria-label={t(CNT.filterSort)}>
        {CONTENT_SORTS.map((sort) => (
          <Link
            key={sort}
            href={sectionHref(basePath, { category: activeCategory, sort })}
            className="cnt-sort"
            aria-current={activeSort === sort ? "true" : undefined}
          >
            {t(sortKey(sort))}
          </Link>
        ))}
      </nav>

      <p className="cnt-count" role="status">
        {t(CNT.found)}: <strong>{data.count}</strong>
      </p>

      {data.results.length === 0 ? (
        <ContentEmptyState t={t} />
      ) : (
        <ul className="cnt-grid">
          {data.results.map((item) => (
            <li key={item.public_id} className="cnt-grid-item">
              <ContentCard item={item} locale={locale} prefix={prefix} t={t} />
            </li>
          ))}
        </ul>
      )}

      {data.total_pages > 1 ? (
        <nav className="cnt-pagination" aria-label={t(CNT.paginationLabel)}>
          {data.page > 1 ? (
            <Link
              href={sectionHref(basePath, {
                category: activeCategory,
                sort: activeSort,
                page: data.page - 1,
              })}
              rel="prev"
            >
              {t(CNT.paginationPrevious)}
            </Link>
          ) : null}
          <span className="cnt-pagination-state">
            {t(CNT.paginationPage)} {data.page} {t(CNT.paginationOf)} {data.total_pages}
          </span>
          {data.page < data.total_pages ? (
            <Link
              href={sectionHref(basePath, {
                category: activeCategory,
                sort: activeSort,
                page: data.page + 1,
              })}
              rel="next"
            >
              {t(CNT.paginationNext)}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}

export { sectionHref };
