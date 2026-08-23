"use client";

// Саҳифаи ФЕҲРИСТи федератсияшуда — `/documents` (Phase 13).
//
// *** ҚАРОРИ МЕЪМОРИИ АСОСӢ: ҲЕҶ САҲИФАИ ДЕТАЛ ***
// Ҳар сатр ба саҳифаи ДОМЕНИ худ мебарад (`DocumentIndexEntry.url`, ки backend
// аз `DocumentKind.url_template` месозад). Маркази ҳуҷҷат саҳифаи детали ХУДРО
// НАМЕСОЗАД ва ин камбудӣ нест:
//
//   * детали ҳуҷҷат дар домени он зиндагӣ мекунад — ревизия ва transmittal-и
//     сохтмон, тарзи намоиши муштарӣ дар портал, мӯҳлати ҳуҷҷати корманд;
//   * нусхаи он дар марказ ё ҳамаро содда мекард, ё ба ҷамъбасти ҳамаи
//     истисноҳо табдил меёфт — маҳз ҳамон хатогие, ки `registry.py` дар бораи
//     модели «умумии ҳуҷҷат» шарҳ медиҳад.
//
// Матни `documents.registry.detailsLiveInModule` инро ба корбар ОШКОРО мегӯяд,
// то ӯ «саҳифаи ноқис»-ро гумон накунад.
//
// *** ЧАРО ФИЛТРИ НАВЪ АЗ СЕРВЕР МЕОЯД ***
// Рӯйхати навъҳо на аз собити мизоҷ, балки аз `GET /documents/kinds/` сохта
// мешавад: навъе, ки корбар `view_permission`-и онро надорад, дар ҷавоб УМУМАН
// нест. Рӯйхати сахти 25-навъа корбарро маҷбур мекард филтреро интихоб кунад,
// ки ҳамеша холӣ бармегардад — ва ӯ инро ҳамчун камбудӣ мефаҳмид.

import { useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { DocumentIndexEntry, DocumentKind } from "@buildhub/types";
import { IconLock, bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { documentNavTrail } from "../navigation";
import {
  DocumentBadge,
  DocumentBanner,
  DocumentDetailRow,
  DocumentEmptyState,
  DocumentErrorState,
  DocumentFilters,
  DocumentField,
  DocumentPageHeader,
  DocumentPagination,
  DocumentTable,
  EMPTY_TEXT,
  checkboxStyle,
  dateText,
  dateTimeText,
  documentControlStyle,
  documentKindKey,
  documentModuleKey,
  monoStyle,
  useDocumentError,
  useDocumentList,
  useDocumentQuery,
  type DocumentColumn,
} from "../shared";
import { DocumentSectionTabs, useDocumentTrail } from "./_chrome";
import { DocumentExportPanel } from "./_export";

interface RegistryFilters {
  kind: string;
  module: string;
  date_from: string;
  date_to: string;
  confidential: string;
  [key: string]: string;
}

const DEFAULT_FILTERS: RegistryFilters = {
  kind: "",
  module: "",
  date_from: "",
  date_to: "",
  confidential: "",
};

/** Гурӯҳбандии каталог аз рӯи модул, бо нигоҳ доштани тартиби сервер. */
function groupByModule(kinds: readonly DocumentKind[]): [string, DocumentKind[]][] {
  const groups = new Map<string, DocumentKind[]>();
  for (const kind of kinds) {
    const bucket = groups.get(kind.module);
    if (bucket === undefined) groups.set(kind.module, [kind]);
    else bucket.push(kind);
  }
  return [...groups.entries()];
}

export function DocumentRegistryView() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useDocumentError();
  const trail = useDocumentTrail(documentNavTrail);

  /**
   * Каталоги навъҳо.
   *
   * Нокомии он саҳифаро НАМЕШИКАНАД: ҷадвал ҳамоно кор мекунад ва танҳо филтри
   * навъ хомӯш мешавад. Хабари ошкор (`kindsUnavailable`) корбарро огоҳ
   * мекунад, то ӯ филтри «кор накарда»-ро ҷустуҷӯ накунад.
   */
  const kindsQuery = useDocumentQuery<DocumentKind[]>(() => client.documents.registry.kinds());
  // `?? []` дар ҳар render массиви НАВ месозад — бе `useMemo` ҳар
  // `useMemo`-и поён беҳуда аз нав ҳисоб мешуд.
  const kinds = useMemo(() => kindsQuery.data ?? [], [kindsQuery.data]);

  const list = useDocumentList<DocumentIndexEntry, RegistryFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) =>
      client.documents.registry.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.kind === "" ? {} : { kind: params.kind }),
        ...(params.module === "" ? {} : { module: params.module }),
        ...(params.date_from === "" ? {} : { document_date__gte: params.date_from }),
        ...(params.date_to === "" ? {} : { document_date__lte: params.date_to }),
        ...(params.confidential === "" ? {} : { is_confidential: params.confidential === "1" }),
      }),
  });

  const grouped = useMemo(() => groupByModule(kinds), [kinds]);

  /**
   * Филтрҳои содирот — ҲАМОН филтрҳои ҷадвал, вале бо номҳои кӯтоҳи
   * `services_export.parse_filters` (`date_from`, на `document_date__gte`).
   *
   * Backend ҳарду навиштро мефаҳмад, вале мизоҷ ЯКеро мефиристад: ду навишти
   * ҳамзамон дар URL сатри дуҷониба месохт.
   */
  const exportFilters = useMemo(
    () => ({
      ...(list.filters.kind === "" ? {} : { kind: list.filters.kind }),
      ...(list.filters.module === "" ? {} : { module: list.filters.module }),
      ...(list.filters.date_from === "" ? {} : { date_from: list.filters.date_from }),
      ...(list.filters.date_to === "" ? {} : { date_to: list.filters.date_to }),
      ...(list.filters.confidential === ""
        ? {}
        : { is_confidential: list.filters.confidential === "1" }),
    }),
    [list.filters]
  );

  /** Модулҳо — маҳз онҳое, ки дар каталоги РАВОи корбар ҳастанд. */
  const modules = useMemo(() => grouped.map(([module]) => module), [grouped]);

  const columns: DocumentColumn<DocumentIndexEntry>[] = [
    {
      key: "kind",
      header: t("documents.registry.column.kind"),
      render: (row) => {
        // `label_key`-и сервер бартарӣ дорад: он аз ҳамон реестре меояд, ки
        // сатрро сохт. Fallback ба қоидаи маҳаллӣ танҳо барои эҳтиёт аст.
        const key = row.label_key === "" ? documentKindKey(row.kind) : row.label_key;
        const label = t(key);
        // Плейти навъ — нишонаи нейтралии росткунҷа; матн ҳамон тавр мемонад.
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
        row.number === "" ? (
          <span>{EMPTY_TEXT}</span>
        ) : (
          <span style={monoStyle}>{row.number}</span>
        ),
    },
    {
      key: "module",
      header: t("documents.registry.column.module"),
      hideOnMobile: true,
      render: (row) => {
        const key = documentModuleKey(row.module);
        const label = t(key);
        return <span>{label === key ? row.module : label}</span>;
      },
    },
    {
      key: "owner",
      header: t("documents.registry.column.owner"),
      hideOnMobile: true,
      render: (row) => <span>{row.owner_label === "" ? EMPTY_TEXT : row.owner_label}</span>,
    },
    {
      key: "date",
      header: t("documents.registry.column.date"),
      render: (row) => <span>{dateText(locale, row.document_date)}</span>,
    },
    {
      key: "status",
      header: t("documents.registry.column.status"),
      hideOnMobile: true,
      // Ҳолат аз модули соҳиб меояд ва коди хом аст — плейти нейтралӣ, на матни
      // луч: ҳамон забони визуалии сутуни «Навъ».
      render: (row) =>
        row.status === "" ? (
          <span>{EMPTY_TEXT}</span>
        ) : (
          <DocumentBadge label={row.status} tone="neutral" withDot={false} />
        ),
    },
    {
      key: "confidential",
      header: t("documents.registry.column.confidential"),
      // §28: махфият МАТН аст, на танҳо ранг — ҷадвали чопшуда низ бояд онро
      // нишон диҳад. Қулф танҳо такрори визуалист.
      render: (row) => (
        <span
          data-confidential={row.is_confidential ? "1" : "0"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            color: row.is_confidential ? bhColors.warning : bhColors.textMuted,
            fontWeight: row.is_confidential ? 600 : 400,
          }}
        >
          {row.is_confidential ? <IconLock size={14} /> : null}
          {row.is_confidential
            ? t("documents.registry.confidential")
            : t("documents.registry.notConfidential")}
        </span>
      ),
    },
    {
      key: "link",
      header: t("documents.registry.column.link"),
      render: (row) =>
        // Сатри БЕ роҳ истинод намегирад — тугмаи ба `/` баранда бадтар аз
        // набудани он аст. Шаблони вайрон дар тести backend низ ошкор мешавад.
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
        title={t("documents.registry.title")}
        subtitle={t("documents.registry.subtitle")}
        breadcrumbs={trail}
        meta={<span>{`${t("documents.registry.total")}: ${list.count}`}</span>}
      />

      <DocumentSectionTabs />

      {/*
        Содирот ҲАМОН филтрҳои саҳифаро мегирад — на филтри худӣ. Ду манбаи
        филтр рӯзе аз ҳам ҷудо мешуданд ва корбар файлеро мегирифт, ки бо
        ҷадвали пеши чашмонаш мувофиқ нест.
      */}
      <DocumentExportPanel filters={exportFilters} disabled={list.loading} />

      {/*
        Хабари ОШКОР дар бораи индекс. Он `role="status"` дорад ва ваъдаи
        «фаврӣ» намедиҳад: сатри `indexed_at`-и ҳар ҳуҷҷат дар тафсилот низ
        ҳаст, то корбар синну соли МАҲЗ ҳамон сатрро бубинад.
      */}
      <DocumentBanner
        tone="info"
        title={t("documents.registry.indexNotice")}
        message={t("documents.registry.detailsLiveInModule")}
        testId="documents-index-notice"
      />

      {kindsQuery.error ? (
        <DocumentBanner
          tone="warning"
          role="alert"
          title={t("documents.registry.kindsUnavailable")}
          message={errors.message(kindsQuery.error)}
          testId="documents-kinds-error"
        />
      ) : null}

      <DocumentFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        disabled={list.loading}
      >
        <DocumentField label={t("documents.registry.filter.kind")} htmlFor="documents-filter-kind">
          {({ describedBy }) => (
            <select
              id="documents-filter-kind"
              value={list.filters.kind}
              aria-describedby={describedBy}
              disabled={kinds.length === 0}
              onChange={(event) => list.setFilters({ kind: event.target.value })}
              style={documentControlStyle(false)}
            >
              <option value="">{t("documents.common.all")}</option>
              {grouped.map(([module, moduleKinds]) => {
                const moduleKey = documentModuleKey(module);
                const moduleLabel = t(moduleKey);
                return (
                  <optgroup key={module} label={moduleLabel === moduleKey ? module : moduleLabel}>
                    {moduleKinds.map((kind) => {
                      const key = kind.label_key === "" ? documentKindKey(kind.code) : kind.label_key;
                      const label = t(key);
                      return (
                        <option key={kind.code} value={kind.code}>
                          {label === key ? kind.code : label}
                        </option>
                      );
                    })}
                  </optgroup>
                );
              })}
            </select>
          )}
        </DocumentField>

        <DocumentField
          label={t("documents.registry.filter.module")}
          htmlFor="documents-filter-module"
        >
          {({ describedBy }) => (
            <select
              id="documents-filter-module"
              value={list.filters.module}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ module: event.target.value })}
              style={documentControlStyle(false)}
            >
              <option value="">{t("documents.common.all")}</option>
              {modules.map((module) => {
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

        <DocumentField
          label={t("documents.registry.filter.dateFrom")}
          htmlFor="documents-filter-date-from"
        >
          {({ describedBy }) => (
            <input
              id="documents-filter-date-from"
              type="date"
              value={list.filters.date_from}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ date_from: event.target.value })}
              style={documentControlStyle(false)}
            />
          )}
        </DocumentField>

        <DocumentField
          label={t("documents.registry.filter.dateTo")}
          htmlFor="documents-filter-date-to"
        >
          {({ describedBy }) => (
            <input
              id="documents-filter-date-to"
              type="date"
              value={list.filters.date_to}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ date_to: event.target.value })}
              style={documentControlStyle(false)}
            />
          )}
        </DocumentField>

        <DocumentField
          label={t("documents.registry.filter.confidentialOnly")}
          htmlFor="documents-filter-confidential"
          hint={t("documents.registry.confidentialHint")}
        >
          {({ describedBy }) => (
            <input
              id="documents-filter-confidential"
              type="checkbox"
              checked={list.filters.confidential === "1"}
              aria-describedby={describedBy}
              onChange={(event) =>
                list.setFilters({ confidential: event.target.checked ? "1" : "" })
              }
              style={checkboxStyle}
            />
          )}
        </DocumentField>
      </DocumentFilters>

      {list.error ? (
        <DocumentErrorState
          variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error) || null}
          onRetry={list.reload}
        />
      ) : list.items.length === 0 && !list.loading ? (
        <DocumentEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} />
      ) : (
        <>
          <DocumentTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={t("documents.registry.tableCaption")}
            loading={list.loading}
            renderDetails={(row) => (
              <dl
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(140px, auto) 1fr",
                  gap: "6px 12px",
                  margin: 0,
                }}
              >
                <DocumentDetailRow label={t("documents.registry.column.number")} mono>
                  {row.number === "" ? EMPTY_TEXT : row.number}
                </DocumentDetailRow>
                <DocumentDetailRow label={t("documents.registry.column.owner")}>
                  {row.owner_label === "" ? EMPTY_TEXT : row.owner_label}
                </DocumentDetailRow>
                <DocumentDetailRow label={t("documents.registry.indexedAt")}>
                  {dateTimeText(locale, row.indexed_at)}
                </DocumentDetailRow>
              </dl>
            )}
          />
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
