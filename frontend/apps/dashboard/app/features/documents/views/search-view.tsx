"use client";

// Саҳифаи ҶУСТУҶӮ — `/documents/search` (Phase 13).
//
// *** СЕ ҚАРОРИ ОШКОРИ ИН САҲИФА ***
//
// 1. **ҶУСТУҶӮ МЕТАДАННАРО МЕПӮШОНАД, НА МАЗМУНРО.** `search_vector` дар
//    backend аз `title`, `number`, `filename` ва `owner_label` сохта мешавад.
//    Дар лоиҳа истихроҷи матн аз PDF вуҷуд НАДОРАД. Матни
//    `documents.search.scopeNotice` ин ҳақиқатро дар боли саҳифа мегӯяд —
//    ваъдаи «ҷустуҷӯи мазмун» корбарро соатҳо ба ҷустуҷӯи файле мебурд, ки
//    ҳеҷ гоҳ ёфт намешуд.
//
// 2. **DEBOUNCE 300 мс.** Сарҳад throttle-и ҷудо дорад (`document_search`,
//    60/дақиқа) ва ҳар зарбаи клавиатура як дархост мефиристод: калимаи
//    «шартнома» = ҳашт дархост, ва корбари фаъол ҳадди дақиқаро дар понздаҳ
//    сония пур мекард.
//
// 3. **429 ПАЁМИ ХУДРО ДОРАД.** Он ҳолати ОДДӢ аст, на садама, ва тугмаи
//    «Такрор» дар он ҷо корбарро дар доира мегардонд — ба ҷои он матни возеҳ
//    мегӯяд, ки чанд лаҳза интизор шудан лозим аст.
//
// *** ЧАРО «МУВОФИҚАТ ДАР …» ТАХМИН АСТ ВА ЧАРО ОШКОРО ГУФТА МЕШАВАД ***
// PostgreSQL `ts_rank`-ро бармегардонад, вале НАМЕГӮЯД, кадом майдон мувофиқ
// омад. `matchedField` онро дар мизоҷ тахмин мекунад ва матни
// `documents.search.matchHint` маҳз ҳаминро эълон мекунад: тартиби натиҷа
// ҳамеша аз сервер меояд.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { DocumentIndexEntry } from "@buildhub/types";
import { bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { documentNavTrail } from "../navigation";
import {
  DocumentBadge,
  DocumentBanner,
  DocumentEmptyState,
  DocumentErrorState,
  DocumentField,
  DocumentFilters,
  DocumentPageHeader,
  DocumentPagination,
  DocumentSection,
  DocumentTable,
  EMPTY_TEXT,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_LENGTH,
  dateText,
  documentControlStyle,
  documentKindKey,
  documentModuleKey,
  matchedField,
  monoStyle,
  useDebouncedValue,
  useDocumentError,
  useDocumentList,
  type DocumentColumn,
} from "../shared";
import { DocumentSectionTabs, useDocumentTrail } from "./_chrome";

interface SearchFilters {
  q: string;
  module: string;
  [key: string]: string;
}

const DEFAULT_FILTERS: SearchFilters = { q: "", module: "" };

const MATCH_KEYS: Readonly<Record<string, string>> = {
  title: "documents.search.match.title",
  number: "documents.search.match.number",
  filename: "documents.search.match.filename",
  owner: "documents.search.match.owner",
  none: "documents.search.match.none",
};

export function DocumentSearchView() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useDocumentError();
  const trail = useDocumentTrail(documentNavTrail);

  /**
   * *** ЧАРО ДАРХОСТ ДАР ХУДИ `fetch` БАСТА МЕШАВАД, НА БО `enabled` ***
   * `enabled: false` тамоми hook-ро хомӯш мекард ва саҳифабандӣ бо он аз кор
   * мемонд. Ба ҷои он `fetch` барои матни КӮТОҲ саҳифаи холии тайёр
   * бармегардонад — ҳеҷ дархост намеравад, вале ҳолати рӯйхат (саҳифа,
   * филтрҳо) ҳамон тавр кор мекунад. Ин ҳамчунин дар тест ошкоро санҷида
   * мешавад: барои як ҳарф `search()` ҳатто як маротиба даъват намешавад.
   */
  const list = useDocumentList<DocumentIndexEntry, SearchFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) => {
      const q = params.q.trim();
      if (q.length < SEARCH_MIN_LENGTH) {
        return Promise.resolve({ count: 0, next: null, previous: null, results: [] });
      }
      return client.documents.registry.search({
        q,
        page: params.page,
        page_size: params.page_size,
        ...(params.module === "" ? {} : { module: params.module }),
      });
    },
  });

  /**
   * Матни майдон дар ҳолати МАҲАЛЛӢ мемонад ва танҳо пас аз таваққуф ба URL
   * меафтад.
   *
   * Бе ин ҳолати маҳаллӣ ҳар ҳарф як `router.replace` мешуд ва курсор дар
   * майдон мепарид — камбудии ҳамон қадар озордиҳанда, ки худи дархостҳо.
   * Қимати ибтидоӣ аз URL меояд, то истиноди `?q=…` кор кунад.
   */
  const [draft, setDraft] = useState<string>(list.filters.q);
  const debounced = useDebouncedValue(draft, SEARCH_DEBOUNCE_MS);

  const trimmed = debounced.trim();
  const ready = trimmed.length >= SEARCH_MIN_LENGTH;

  // Матни бо ТАЪХИР ба филтр меафтад ва `setFilters` худаш саҳифаро ба 1
  // бармегардонад. `useEffect`, на даъвати мустақим дар render: `setFilters`
  // `router.replace` мекунад ва он дар вақти render манъ аст.
  const setFilters = list.setFilters;
  useEffect(() => {
    if (trimmed === list.filters.q) return;
    setFilters({ q: trimmed });
    // `list.filters.q` вобастагии ягонаи маънодор аст — `setFilters` устувор.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, list.filters.q]);

  const grouped = useMemo(() => {
    const groups = new Map<string, DocumentIndexEntry[]>();
    for (const row of list.items) {
      const bucket = groups.get(row.module);
      if (bucket === undefined) groups.set(row.module, [row]);
      else bucket.push(row);
    }
    return [...groups.entries()];
  }, [list.items]);

  const columns: DocumentColumn<DocumentIndexEntry>[] = [
    {
      key: "kind",
      header: t("documents.registry.column.kind"),
      render: (row) => {
        const key = row.label_key === "" ? documentKindKey(row.kind) : row.label_key;
        const label = t(key);
        return <span className="bhd-type-plate">{label === key ? row.kind : label}</span>;
      },
    },
    {
      key: "title",
      header: t("documents.registry.column.title"),
      render: (row) => (
        <span style={{ fontWeight: 500, color: bhColors.text }}>
          {row.title === "" ? EMPTY_TEXT : row.title}
        </span>
      ),
    },
    {
      key: "number",
      header: t("documents.registry.column.number"),
      hideOnMobile: true,
      render: (row) =>
        row.number === "" ? <span>{EMPTY_TEXT}</span> : <span style={monoStyle}>{row.number}</span>,
    },
    {
      key: "match",
      header: t("documents.search.matchedIn"),
      render: (row) => {
        const field = matchedField(row, trimmed);
        return (
          <span data-match={field}>
            <DocumentBadge
              label={t(MATCH_KEYS[field] ?? MATCH_KEYS.none ?? "")}
              tone={field === "none" ? "muted" : "neutral"}
              withDot={false}
            />
          </span>
        );
      },
    },
    {
      key: "date",
      header: t("documents.registry.column.date"),
      hideOnMobile: true,
      render: (row) => <span>{dateText(locale, row.document_date)}</span>,
    },
    {
      key: "link",
      header: t("documents.registry.column.link"),
      render: (row) =>
        row.url === "" ? (
          <span className="muted" title={t("documents.registry.noLinkHint")}>
            {t("documents.registry.noLink")}
          </span>
        ) : (
          <Link className="bhd-focusable" href={row.url} data-testid="documents-row-link">
            {t("documents.registry.openInModule")}
          </Link>
        ),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <DocumentPageHeader
        title={t("documents.search.title")}
        subtitle={t("documents.search.subtitle")}
        breadcrumbs={trail}
      />

      <DocumentSectionTabs />

      {/* Матни ОШКОР: ҷустуҷӯ мазмуни файлро НАМЕБИНАД. */}
      <DocumentBanner
        tone="info"
        title={t("documents.search.scopeNotice")}
        message={t("documents.search.matchHint")}
        testId="documents-search-scope"
      />

      <DocumentFilters
        activeCount={list.activeFilterCount}
        onClear={() => {
          setDraft("");
          list.clearFilters();
        }}
        toolbar={
          <DocumentField
            label={t("documents.search.field")}
            htmlFor="documents-search-input"
            hint={t("documents.search.promptHint")}
            style={{ flex: "1 1 320px" }}
          >
            {({ describedBy }) => (
              <input
                id="documents-search-input"
                type="search"
                value={draft}
                placeholder={t("documents.search.placeholder")}
                aria-describedby={describedBy}
                onChange={(event) => setDraft(event.target.value)}
                style={documentControlStyle(false)}
              />
            )}
          </DocumentField>
        }
      >
        <DocumentField
          label={t("documents.registry.filter.module")}
          htmlFor="documents-search-module"
        >
          {({ describedBy }) => (
            <select
              id="documents-search-module"
              value={list.filters.module}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ module: event.target.value })}
              style={documentControlStyle(false)}
            >
              <option value="">{t("documents.common.all")}</option>
              {grouped.map(([module]) => {
                const key = documentModuleKey(module);
                const label = t(key);
                return (
                  <option key={module} value={module}>
                    {label === key ? module : label}
                  </option>
                );
              })}
            </select>
          )}
        </DocumentField>
      </DocumentFilters>

      {!ready ? (
        <DocumentEmptyState
          title={t("documents.search.prompt")}
          hint={t("documents.search.promptHint")}
        />
      ) : list.error ? (
        errors.isRateLimited(list.error) ? (
          // 429: тугмаи «Такрор» НЕСТ — такрори фаврӣ ҳамон 429-ро медиҳад.
          // Матн ЯК маротиба меояд (аз `hint`-и варианти `rateLimited`): такрори
          // ҳамон ҷумла дар `message` онро ду бор ба экран мебаровард.
          <DocumentErrorState variant="rateLimited" requestId={errors.requestId(list.error)} />
        ) : (
          <DocumentErrorState
            variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
            message={errors.message(list.error)}
            requestId={errors.requestId(list.error)}
            requiredPermission={errors.requiredPermission(list.error) || null}
            onRetry={list.reload}
          />
        )
      ) : list.items.length === 0 && !list.loading ? (
        <DocumentEmptyState variant="noResults" hint={t("documents.search.noResultsHint")} />
      ) : (
        <>
          {grouped.map(([module, rows]) => {
            const key = documentModuleKey(module);
            const label = t(key);
            return (
              <DocumentSection
                key={module}
                title={label === key ? module : label}
                description={`${rows.length} ${t("documents.search.groupCount")}`}
              >
                <DocumentTable
                  columns={columns}
                  rows={rows}
                  rowKey={(row) => row.id}
                  caption={t("documents.search.resultsCaption")}
                  loading={list.loading}
                />
              </DocumentSection>
            );
          })}
          <DocumentPagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </>
      )}
    </div>
  );
}
