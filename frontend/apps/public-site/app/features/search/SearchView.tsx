"use client";

// Саҳифаи ҷустуҷӯ — компоненти якҷоякунанда.
//
// МЕЪМОРӢ:
//   * URL манбаи ЯГОНАИ ҳақиқат аст. Ҳеҷ ҳолати дугона вуҷуд надорад: ҳар
//     тағйир аввал ба URL меравад, баъд аз URL хонда мешавад. Аз ҳамин сабаб
//     back/forward-и браузер бе ягон коди иловагӣ кор мекунад.
//   * Дархостҳо дар `useSearch` мераванд (таъхир + abort + муҳофизи
//     пайдарпайӣ), ин компонент танҳо ҳолатро ба UI мебарорад.
//   * Таърих ТАНҲО дар браузер аст ва ба tenant баста мешавад.
//   * Ҳеҷ матни сахткодшуда — ҳамааш аз `useTenant().t`.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { useTenant } from "../../components/TenantProvider";

import { SEARCH } from "./messages";
import { SearchBox } from "./SearchBox";
import { SearchFilterDrawer } from "./SearchFilterDrawer";
import { SearchFilterFields } from "./SearchFilterFields";
import { SearchPagination } from "./SearchPagination";
import { SearchResults } from "./SearchResults";
import {
  SearchEmptyState,
  SearchErrorState,
  SearchSkeleton,
  SearchStartState,
} from "./SearchStates";
import { pushSearchUrl } from "./location";
import {
  changeSearchQuery,
  clearSearchFilters,
  hasActiveSearchFilters,
  hasApartmentOnlyFilters,
  isSearchQueryReady,
  parseSearchQuery,
  sanitizeSearchQueryForRequest,
  searchPageUrl,
  serializeSearchQuery,
} from "./query";
import { useSearch } from "./useSearch";
import {
  clearSearchHistory,
  forgetSearch,
  readSearchHistory,
  rememberSearch,
} from "./history";
import type { SearchFetcher } from "./api";
import type { SearchQuery, SearchResponse } from "./types";

export interface SearchViewProps {
  /** Маълумоти SSR барои ҳолати аввал (дархости такрориро нест мекунад). */
  initialData?: SearchResponse | null;
  /** Ҳолате, ки `initialData` ба он мувофиқ аст. */
  initialQuery?: SearchQuery | null;
  /** Тазриқи дархост — дар тест иваз мешавад. */
  fetcher?: SearchFetcher;
  /** Навиштани URL-и нав (дар тест иваз мешавад). */
  onNavigate?: (url: string) => void;
  /** `0` таъхирро хомӯш мекунад (дар тест қулай аст). */
  debounceMs?: number;
}

export function SearchView({
  initialData = null,
  initialQuery = null,
  fetcher,
  onNavigate = pushSearchUrl,
  debounceMs,
}: SearchViewProps) {
  const { bootstrap, locale, prefix, t } = useTenant();
  const searchParams = useSearchParams();
  const serializedParams = searchParams.toString();

  const query = useMemo(
    () => parseSearchQuery(new URLSearchParams(serializedParams)),
    [serializedParams],
  );
  const queryRef = useRef(query);
  queryRef.current = query;

  const basePath = `${prefix}/${locale}/search`;
  const tenantId = bootstrap.tenant.public_id;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [history, setHistory] = useState<readonly string[]>([]);
  const resultsRef = useRef<HTMLElement | null>(null);

  // Таърих ТАНҲО дар браузер вуҷуд дорад — хондани он дар render-и серверӣ
  // ҳам номумкин аст, ҳам hydration mismatch медод.
  useEffect(() => {
    setHistory(readSearchHistory(tenantId));
  }, [tenantId]);

  // Рӯйхати валютаҳо аз ҷавоби охирин гирифта мешавад ва дар ref нигоҳ дошта
  // мешавад, то дархост ба натиҷаи ҳамон дархост вобаста нашавад (ҳалқаи render).
  const currenciesRef = useRef<readonly string[]>([]);

  const controller = useSearch({
    locale,
    // Филтри нарх бе валюта ба backend НАМЕРАВАД — ба ҷои экрани хато корбар
    // хоҳиши интихоби валютаро мебинад.
    query: sanitizeSearchQueryForRequest(query, currenciesRef.current),
    initialData,
    initialQuery:
      initialQuery === null
        ? null
        : sanitizeSearchQueryForRequest(initialQuery, currenciesRef.current),
    ...(fetcher ? { fetcher } : {}),
    ...(debounceMs === undefined ? {} : { debounceMs }),
  });

  const data = controller.data;
  const currency = data?.filters.currency ?? "";
  if (currency !== "" && !currenciesRef.current.includes(currency)) {
    currenciesRef.current = [...currenciesRef.current, currency];
  }

  const navigateTo = useCallback(
    (next: SearchQuery) => {
      if (serializeSearchQuery(next) === serializeSearchQuery(queryRef.current)) return;
      onNavigate(searchPageUrl(basePath, next));
    },
    [basePath, onNavigate],
  );

  const applyPatch = useCallback(
    (patch: Partial<SearchQuery>) => navigateTo(changeSearchQuery(queryRef.current, patch)),
    [navigateTo],
  );

  const handleSubmit = useCallback(
    (value: string) => {
      const next = changeSearchQuery(queryRef.current, { q: value });
      if (isSearchQueryReady(next)) setHistory(rememberSearch(tenantId, next.q));
      navigateTo(next);
    },
    [navigateTo, tenantId],
  );

  const handleClear = useCallback(
    () => navigateTo(clearSearchFilters(queryRef.current)),
    [navigateTo],
  );

  const handlePage = useCallback(
    (page: number) => {
      navigateTo(changeSearchQuery(queryRef.current, { page }));
      // Фокус ба ҳудуди натиҷаҳо: корбари клавиатура пас аз гузариши саҳифа
      // набояд аз аввали саҳифа Tab занад.
      resultsRef.current?.focus();
    },
    [navigateTo],
  );

  const ready = isSearchQueryReady(query);
  const loading = controller.status === "loading";
  const count = data?.count ?? 0;
  const totalPages = data?.total_pages ?? 0;
  const groups = data?.groups ?? [];
  const activeFilters = hasActiveSearchFilters(query);

  return (
    <div className="search-view" data-status={controller.status}>
      <SearchBox
        value={query.q}
        suggestions={data?.suggestions ?? []}
        history={history}
        t={t}
        onSubmit={handleSubmit}
        onRemoveHistory={(value) => setHistory(forgetSearch(tenantId, value))}
        onClearHistory={() => setHistory(clearSearchHistory(tenantId))}
      />

      <div className="search-toolbar">
        <button
          type="button"
          className="search-filters-trigger"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          {t(SEARCH.filtersOpen)}
        </button>
        {hasApartmentOnlyFilters(query) ? (
          // Backend дар ин ҳолат блокҳои дигарро ХОРИҶ мекунад
          // (filter-what-you-can-honor) — бе ин шарҳ нопадид шудани онҳо
          // хатои барнома менамуд.
          <p className="search-scope-note" role="status">
            {t(SEARCH.scopeNote)}
          </p>
        ) : null}
      </div>

      <div className="search-layout">
        <aside className="search-aside" aria-label={t(SEARCH.a11yFilters)}>
          <h2 className="search-aside-title">{t(SEARCH.filtersTitle)}</h2>
          <SearchFilterFields
            query={query}
            currencies={currenciesRef.current}
            t={t}
            onChange={applyPatch}
            idPrefix="search-panel"
          />
          <button
            type="button"
            className="search-clear"
            onClick={handleClear}
            disabled={!activeFilters}
          >
            {t(SEARCH.clearAll)}
          </button>
        </aside>

        <section
          className="search-results-region"
          aria-label={t(SEARCH.a11yResults)}
          aria-busy={loading}
          tabIndex={-1}
          ref={resultsRef}
        >
          <p className="search-count" role="status" aria-live="polite">
            {count} {t(SEARCH.resultsFound)}
          </p>

          {controller.status === "error" && controller.error ? (
            <SearchErrorState error={controller.error} t={t} onRetry={controller.reload} />
          ) : !ready ? (
            <SearchStartState t={t} />
          ) : loading && data === null ? (
            <SearchSkeleton count={5} t={t} />
          ) : count === 0 ? (
            <SearchEmptyState t={t} onClear={handleClear} />
          ) : (
            <SearchResults groups={groups} prefix={prefix} locale={locale} t={t} />
          )}

          <SearchPagination
            page={query.page}
            totalPages={totalPages}
            t={t}
            hrefFor={(page) => searchPageUrl(basePath, changeSearchQuery(query, { page }))}
            onNavigate={handlePage}
          />
        </section>
      </div>

      <SearchFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        query={query}
        currencies={currenciesRef.current}
        t={t}
        onChange={applyPatch}
        onClear={handleClear}
        hasActiveFilters={activeFilters}
        resultCount={count}
      />
    </div>
  );
}
