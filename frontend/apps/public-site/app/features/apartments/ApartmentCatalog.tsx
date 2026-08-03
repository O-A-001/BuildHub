"use client";

// Каталоги хонаҳо — компоненти якҷоякунанда.
//
// МЕЪМОРӢ:
//   * URL манбаи ЯГОНАИ ҳақиқат аст. Ҳеҷ ҳолати дугонаи филтр вуҷуд надорад:
//     ҳар тағйир аввал ба URL меравад, баъд аз URL хонда мешавад. Аз ҳамин
//     сабаб back/forward-и браузер бе ягон коди иловагӣ кор мекунад.
//   * Дархостҳо дар `useApartmentCatalog` мераванд (abort + муҳофизи
//     пайдарпайӣ), ин компонент танҳо ҳолатро ба UI мебарорад.
//   * Ҳеҷ матни сахткодшуда — ҳамааш аз `useTenant().t`.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import {
  useApartmentAnalytics,
  useApartmentCardTracking,
  type ApartmentAnalyticsConfig,
  type ApartmentAnalyticsSource,
} from "../../../lib/analytics";
import { useTenant } from "../../components/TenantProvider";

import { APT } from "./messages";
import { ActiveChips } from "./ActiveChips";
import { CatalogGrid } from "./CatalogGrid";
import { CatalogList } from "./CatalogList";
import { CatalogSkeleton, EmptyState, ErrorState } from "./CatalogStates";
import { FilterDrawer } from "./FilterDrawer";
import { FilterPanel } from "./FilterPanel";
import { Pagination } from "./Pagination";
import { SortSelect } from "./SortSelect";
import { ViewToggle } from "./ViewToggle";
import { pushApartmentUrl } from "./location";
import {
  activeApartmentChips,
  apartmentCatalogUrl,
  changeApartmentQuery,
  clearApartmentFilters,
  parseApartmentQuery,
  removeApartmentChip,
  sanitizeApartmentQueryForRequest,
  serializeApartmentQuery,
  type ApartmentChip,
} from "./query";
import { useApartmentCatalog } from "./useApartmentCatalog";
import { useApartmentFilterOptions } from "./useApartmentFilterOptions";
import type { ApartmentCatalogFetcher, ApartmentFilterOptionsFetcher } from "./api";
import type {
  ApartmentCatalogResponse,
  ApartmentFilterOptions,
  ApartmentQuery,
  ApartmentSort,
  ApartmentView,
} from "./types";

export interface ApartmentCatalogProps {
  /** Маълумоти SSR барои саҳифаи аввал (дархости такрориро нест мекунад). */
  initialData?: ApartmentCatalogResponse | null;
  /** Ҳолати филтрҳое, ки `initialData` ба он мувофиқ аст. */
  initialQuery?: ApartmentQuery | null;
  /**
   * Метадодаи филтрҳо аз SSR (`/apartments/filter-options/`).
   *
   * Ин ЯГОНА манбаи вариантҳои филтр аст. Он ҳатман ҶУДО аз `initialData`
   * меояд: `initialData.filters` филтрҳои ТАТБИҚШУДАРО дорад, на вариантҳоро.
   */
  initialOptions?: ApartmentFilterOptions | null;
  /** Route-и тафсилот (Phase 4.6) — то он вақт кортҳо истиноди мурда надоранд. */
  detailEnabled?: boolean;
  /** Тазриқи дархости каталог — дар тест иваз мешавад. */
  fetcher?: ApartmentCatalogFetcher;
  /** Тазриқи дархости метадода — дар тест иваз мешавад. */
  optionsFetcher?: ApartmentFilterOptionsFetcher;
  /**
   * Навиштани URL-и нав.
   *
   * Пешфарз — API-и модарзодии history (Next `useSearchParams`-ро худаш
   * навсозӣ мекунад). Prop мавҷуд аст, то ҳам тест ва ҳам ҳолатҳои махсус
   * (масалан навигатсияи router) ҲАМОН як роҳи ягонаро истифода баранд.
   */
  onNavigate?: (url: string) => void;
  previewToken?: string | null;
}

export function ApartmentCatalog({
  initialData = null,
  initialQuery = null,
  initialOptions = null,
  detailEnabled = false,
  fetcher,
  optionsFetcher,
  onNavigate = pushApartmentUrl,
  previewToken = null,
}: ApartmentCatalogProps) {
  const { bootstrap, locale, prefix, t } = useTenant();
  const searchParams = useSearchParams();
  const serializedParams = searchParams.toString();

  const query = useMemo(
    () => parseApartmentQuery(new URLSearchParams(serializedParams)),
    [serializedParams],
  );
  const queryRef = useRef(query);
  queryRef.current = query;

  const basePath = `${prefix}/${locale}/apartments`;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);

  /**
   * Метадодаи филтрҳо — дархости ҶУДОГОНА бо давраи ҳаёти худ.
   *
   * Он ТАНҲО вақте аз нав меравад, ки лоиҳа ё бино иваз шавад (филтрҳои
   * вобаста), на ба ҳар тағйири саҳифа/тартиб. Нокомии он каталогро
   * намекушад — панели филтр танҳо бе вариант мемонад.
   */
  const filterOptions = useApartmentFilterOptions({
    locale,
    project: query.project,
    building: query.building,
    initialData: initialOptions,
    ...(optionsFetcher ? { fetcher: optionsFetcher } : {}),
    previewToken,
  });
  const options = filterOptions.data;

  // Рӯйхати валютаҳои tenant дар амал доимист; он аз МЕТАДОДА меояд (блоки
  // `price.currencies`) ва дар ref нигоҳ дошта мешавад, то дархости каталог ба
  // натиҷаи ҳамон дархост вобаста нашавад (ҳалқаи render).
  const currenciesRef = useRef<readonly string[]>(initialOptions?.price.currencies ?? []);
  if (options) currenciesRef.current = options.price.currencies;

  const catalog = useApartmentCatalog({
    locale,
    // Филтри нарх бе валюта ба backend НАМЕРАВАД (§4) — ба ҷои экрани хато
    // корбар хоҳиши интихоби валютаро мебинад.
    query: sanitizeApartmentQueryForRequest(query, currenciesRef.current),
    initialData,
    // ҲАМОН тозакунӣ ба ҳолати SSR ҳам татбиқ мешавад, вагарна калидҳо
    // фарқ мекарданд ва браузер дархости беҳудаи такрориро мефиристод.
    initialQuery:
      initialQuery === null
        ? null
        : sanitizeApartmentQueryForRequest(initialQuery, currenciesRef.current),
    ...(fetcher ? { fetcher } : {}),
    previewToken,
  });

  // --- Қабати рӯйдодҳо (§54) -------------------------------------------------
  //
  // Танзимот АЗ ҲАМОН bootstrap-и Phase 4.1 меояд (`analytics` — allowlist-и
  // backend). Ҳеҷ манбаи нав, ҳеҷ ID-и сахткодшуда. Пешфарз хомӯш аст:
  // `createApartmentAnalytics` худаш муҳит, розигӣ ва provider-ро месанҷад.
  const analyticsConfig: ApartmentAnalyticsConfig = useMemo(
    () => ({ tenantId: bootstrap.tenant.public_id, analytics: bootstrap.analytics }),
    [bootstrap.tenant.public_id, bootstrap.analytics],
  );
  const analytics = useApartmentAnalytics(analyticsConfig);

  // Шумораи ҷории натиҷа барои сатили рӯйдод — тавассути ref, то callback-ҳо
  // ҳангоми ҳар ҷавоби нав аз нав сохта нашаванд.
  const countRef = useRef(0);
  countRef.current = catalog.data?.count ?? 0;

  const navigateTo = useCallback(
    (next: ApartmentQuery) => {
      const url = apartmentCatalogUrl(basePath, next);
      // URL-и якхела -> ҳеҷ сабти нави таърих (вагарна тугмаи back мемурд)
      if (serializeApartmentQuery(next) === serializeApartmentQuery(queryRef.current)) return;
      onNavigate(url);
    },
    [basePath, onNavigate],
  );

  /**
   * Тағйири филтр + рӯйдод.
   *
   * Ба analytics маҳз КАЛИДҲОи patch мераванд — яъне НОМИ филтр («нарх»,
   * «ҷустуҷӯ»), на қимати он. Қиматҳо тамоман аз ин ҷо намегузаранд.
   * `apartment_filter_apply` худ аз худ хомӯш мемонад, агар patch танҳо
   * `sort`/`view`/`page`-ро тағйир диҳад (онҳо рӯйдоди худро доранд).
   */
  const applyFrom = useCallback(
    (source: ApartmentAnalyticsSource, patch: Partial<ApartmentQuery>) => {
      analytics.filterApply({
        source,
        filters: Object.keys(patch),
        resultCount: countRef.current,
      });
      navigateTo(changeApartmentQuery(queryRef.current, patch));
    },
    [analytics, navigateTo],
  );

  const applyPatch = useCallback(
    (patch: Partial<ApartmentQuery>) => applyFrom("filter_panel", patch),
    [applyFrom],
  );

  const applyFromDrawer = useCallback(
    (patch: Partial<ApartmentQuery>) => applyFrom("filter_drawer", patch),
    [applyFrom],
  );

  const clearFrom = useCallback(
    (source: ApartmentAnalyticsSource) => {
      analytics.filterClear({ source, resultCount: countRef.current });
      navigateTo(clearApartmentFilters(queryRef.current));
    },
    [analytics, navigateTo],
  );

  const handleClear = useCallback(() => clearFrom("filter_panel"), [clearFrom]);
  const handleClearFromChips = useCallback(() => clearFrom("active_chips"), [clearFrom]);
  const handleClearFromDrawer = useCallback(() => clearFrom("filter_drawer"), [clearFrom]);

  const handleRemoveChip = useCallback(
    (chip: ApartmentChip) => {
      analytics.filterApply({
        source: "active_chips",
        filters: [String(chip.field)],
        resultCount: countRef.current,
      });
      navigateTo(removeApartmentChip(queryRef.current, chip));
    },
    [analytics, navigateTo],
  );

  const handleSortChange = useCallback(
    (sort: ApartmentSort) => {
      analytics.sortChange({ source: "toolbar", sort, resultCount: countRef.current });
      navigateTo(changeApartmentQuery(queryRef.current, { sort }));
    },
    [analytics, navigateTo],
  );

  const handleViewChange = useCallback(
    (next: ApartmentView) => {
      analytics.viewModeChange({ source: "toolbar", view: next, resultCount: countRef.current });
      navigateTo(changeApartmentQuery(queryRef.current, { view: next }));
    },
    [analytics, navigateTo],
  );

  const handlePage = useCallback(
    (page: number) => {
      navigateTo(changeApartmentQuery(queryRef.current, { page }));
      // Фокус ба ҳудуди натиҷаҳо: корбари клавиатура пас аз гузариши саҳифа
      // набояд аз аввали саҳифа Tab занад.
      resultsRef.current?.focus();
    },
    [navigateTo],
  );

  const chips = activeApartmentChips(query);
  const count = catalog.data?.count ?? 0;
  const totalPages = catalog.data?.total_pages ?? 0;
  // `?? []` дар ҳар render массиви НАВ месохт, бинобар ин `itemsKey`-и поён
  // (useMemo) дар ҳар render аз нав ҳисоб мешуд ва `useApartmentCardTracking`
  // impression-ҳоро бе сабаб reset мекард. useMemo истинодро устувор мекунад.
  const items = useMemo(() => catalog.data?.results ?? [], [catalog.data]);
  const view: ApartmentView = query.view;
  const loading = catalog.status === "loading";

  /**
   * `apartment_catalog_view` — ЯК бор барои ҳар маҷмӯи натиҷаи омода.
   *
   * Калид сериализатсияи детерминистии филтрҳост, бинобар ин re-render,
   * hydration ё ҳамон URL-и такрорӣ рӯйдоди дуюм намедиҳад; иваз шудани
   * филтр/саҳифа — медиҳад. Ҳамон лаҳза хотираи impression тоза мешавад:
   * маҷмӯи нав — намоиши нав.
   */
  const viewedKeyRef = useRef<string | null>(null);
  const serializedQuery = useMemo(() => serializeApartmentQuery(query), [query]);
  useEffect(() => {
    if (catalog.status !== "ready" || catalog.data === null) return;
    if (viewedKeyRef.current === serializedQuery) return;
    viewedKeyRef.current = serializedQuery;
    analytics.resetImpressions();
    analytics.catalogView({
      source: "catalog",
      resultCount: catalog.data.count,
      sort: catalog.data.sort,
      view: catalog.data.view,
    });
  }, [analytics, catalog.status, catalog.data, serializedQuery]);

  // Impression ва пахши кортҳо — делегатсия дар ҳудуди натиҷаҳо (кортҳо худ
  // ҳеҷ prop-и analytics намегиранд).
  const itemsKey = useMemo(
    () => `${serializedQuery}|${items.map((item) => item.public_id).join(",")}`,
    [serializedQuery, items],
  );
  useApartmentCardTracking({
    analytics,
    containerRef: resultsRef,
    source: view === "list" ? "list" : "grid",
    itemsKey,
    resultCount: count,
  });

  return (
    <div className="apt-catalog" data-status={catalog.status}>
      <div className="apt-catalog-toolbar">
        <button
          type="button"
          className="apt-filter-trigger"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          {t(APT.filtersOpen)}
          {chips.length > 0 ? <span className="apt-chip-count"> ({chips.length})</span> : null}
        </button>
        <SortSelect
          sort={query.sort}
          pageSize={query.page_size}
          available={options?.sorts ?? null}
          availablePageSizes={options?.page_sizes ?? null}
          t={t}
          onSortChange={handleSortChange}
          onPageSizeChange={(pageSize) => applyPatch({ page_size: pageSize })}
        />
        <ViewToggle view={view} t={t} onChange={handleViewChange} />
      </div>

      <ActiveChips
        chips={chips}
        options={options}
        query={query}
        t={t}
        onRemove={handleRemoveChip}
        onClear={handleClearFromChips}
      />

      <div className="apt-catalog-layout">
        <aside className="apt-catalog-aside">
          <FilterPanel
            query={query}
            options={options}
            t={t}
            onChange={applyPatch}
            onClear={handleClear}
            hasActiveFilters={chips.length > 0}
          />
        </aside>

        <section
          className="apt-catalog-results"
          aria-label={t(APT.resultsTitle)}
          aria-busy={loading}
          tabIndex={-1}
          ref={resultsRef}
        >
          <p className="apt-count" role="status" aria-live="polite">
            {count} {t(APT.resultsFound)}
          </p>

          {catalog.status === "error" && catalog.error ? (
            <ErrorState error={catalog.error} t={t} onRetry={catalog.reload} />
          ) : loading && catalog.data === null ? (
            <CatalogSkeleton count={query.page_size} t={t} />
          ) : items.length === 0 ? (
            <EmptyState t={t} onClear={handleClear} />
          ) : view === "list" ? (
            <CatalogList
              items={items}
              locale={locale}
              prefix={prefix}
              t={t}
              detailEnabled={detailEnabled}
              caption={t(APT.resultsTitle)}
            />
          ) : (
            <CatalogGrid
              items={items}
              locale={locale}
              prefix={prefix}
              t={t}
              detailEnabled={detailEnabled}
              label={t(APT.resultsTitle)}
            />
          )}

          <Pagination
            page={query.page}
            totalPages={totalPages}
            t={t}
            hrefFor={(page) =>
              apartmentCatalogUrl(basePath, changeApartmentQuery(query, { page }))
            }
            onNavigate={handlePage}
          />
        </section>
      </div>

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        query={query}
        options={options}
        t={t}
        onChange={applyFromDrawer}
        onClear={handleClearFromDrawer}
        hasActiveFilters={chips.length > 0}
        resultCount={count}
      />
    </div>
  );
}
