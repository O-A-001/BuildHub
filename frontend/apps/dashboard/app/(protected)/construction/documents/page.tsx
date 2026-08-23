"use client";

// Реестри ҳуҷҷатҳои сохтмон — `GET /api/v1/construction/documents/`.
//
// Ҳамаи филтрҳо дар URL мемонанд (`useConstructionList`): пайванди рӯйхати
// филтршуда ба сармуҳандис фиристода мешавад, тугмаи «бозгашт» кор мекунад ва
// навсозии саҳифа интихобро несту нобуд намекунад.
//
// *** ЧАРО «БОЙГОНӢ» ФИЛТРИ ҶУДОГОНА АСТ ***
// `ConstructionDocumentViewSet.get_queryset` сатрҳои бойгонишударо аз `list`
// хориҷ мекунад, магар ин ки `?include_archived=true`. Агар UI ин филтрро
// намедошт, ҳуҷҷати бойгонишуда «нопадид» мешуд ва корбар фикр мекард, ки он
// ҳазф шудааст — дар ҳоле ки ҳазф умуман вуҷуд надорад.
//
// *** ЧАРО ТАРТИБ АЗ РӮЙХАТИ САБТШУДА МЕОЯД ***
// `ordering_fields`-и ViewSet маҳдуд аст; майдони берун аз он аз ҷониби DRF
// ХОМӮШОНА нодида гирифта мешавад ва корбар «тартиби корнакарда» медид.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { IconAdd, IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import {
  CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES,
  CONSTRUCTION_DOCUMENT_DISCIPLINES,
  CONSTRUCTION_DOCUMENT_STATUSES,
  CONSTRUCTION_DOCUMENT_TYPES,
  type ConstructionDocumentListItem,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionErrorState,
  ConstructionFilters,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  checkboxStyle,
  controlStyle,
  useConstructionError,
  constructionColors,
} from "../../../features/construction/shared";
import {
  CodeSelect,
  DocsAsyncState,
  DocsDate,
  DocsTable,
  ProjectSelect,
  type DocsColumn,
} from "../../../features/construction/docs/components/DocsPrimitives";
import {
  DOCS_PERMISSIONS,
  DOCUMENT_ORDERING_FIELDS,
  docsRoutes,
} from "../../../features/construction/docs/constants";
import {
  useDocumentList,
  useProjectNames,
} from "../../../features/construction/docs/hooks";
import { useDocsText } from "../../../features/construction/docs/messages";

/**
 * Сутуни тартиб -> калиди i18n.
 *
 * Харитаи ОШКОРО, на табдили `snake_case -> camelCase`: `created_at` ва
 * `updated_at` дар `construction.documents.field.*` УМУМАН нестанд, онҳо дар
 * namespace-и муштарак (`construction.common.*`) мебошанд. Табдили худкор
 * калиди мавҷуднабударо месохт ва корбар дар рӯйхати тартиб сатри
 * `construction.documents.field.createdAt`-ро медид.
 */
const ORDERING_LABEL_KEYS: Readonly<Record<(typeof DOCUMENT_ORDERING_FIELDS)[number], string>> = {
  document_number: "construction.documents.field.documentNumber",
  created_at: "construction.common.createdAt",
  updated_at: "construction.common.updatedAt",
  status: "construction.documents.field.status",
  effective_date: "construction.documents.field.effectiveDate",
};

export default function ConstructionDocumentsPage() {
  const { hasPermission } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const canView = hasPermission(DOCS_PERMISSIONS.view);
  const canManage = hasPermission(DOCS_PERMISSIONS.manage);

  // Гейт ПЕШ аз ҳар hook-и дархост меистад? Не — қоидаи hook-ҳои React иҷозат
  // намедиҳад. Ба ҷои ин худи дархост бо `enabled` баста мешавад ва саҳифа
  // ҳолати «дастрасӣ нест»-ро render мекунад.
  const list = useDocumentList(canView);
  const projects = useProjectNames(canView);

  if (!canView) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader title={t("construction.documents.title")} />
        <ConstructionErrorState
          variant="forbidden"
          requiredPermission={DOCS_PERMISSIONS.view}
        />
      </div>
    );
  }

  const columns: ReadonlyArray<DocsColumn<ConstructionDocumentListItem>> = [
    {
      key: "document_number",
      header: t("construction.documents.field.documentNumber"),
      render: (row) => (
        <Link href={docsRoutes.document(row.id)} className="bhc-focusable">
          {row.document_number === "" ? row.id : row.document_number}
        </Link>
      ),
    },
    {
      key: "title",
      header: t("construction.documents.field.title"),
      render: (row) => row.title,
    },
    {
      key: "status",
      header: t("construction.documents.field.status"),
      render: (row) => (
        <ConstructionStatusBadge code={row.status} namespace="construction.documentStatus" />
      ),
    },
    {
      key: "doc_type",
      header: t("construction.documents.field.docType"),
      hideOnMobile: true,
      render: (row) => t(`construction.documentType.${row.doc_type}`),
    },
    {
      key: "discipline",
      header: t("construction.documents.field.discipline"),
      hideOnMobile: true,
      render: (row) => t(`construction.discipline.${row.discipline}`),
    },
    {
      key: "confidentiality",
      header: t("construction.documents.field.confidentiality"),
      hideOnMobile: true,
      render: (row) => t(`construction.confidentiality.${row.confidentiality}`),
    },
    {
      key: "current_revision_code",
      header: t("construction.documents.field.currentRevision"),
      render: (row) =>
        row.current_revision_code === "" ? (
          <span className="muted">{t("construction.common.notSet")}</span>
        ) : (
          row.current_revision_code
        ),
    },
    {
      key: "project",
      header: t("construction.common.project"),
      hideOnMobile: true,
      // ID-и хом низ маълумот аст: агар рӯйхати лоиҳа дастрас набошад
      // (иҷозати `projects.view` нест), корбар камаш ID-ро мебинад.
      render: (row) => projects.names[row.project] ?? row.project,
    },
    {
      key: "effective_date",
      header: t("construction.documents.field.effectiveDate"),
      hideOnMobile: true,
      render: (row) => <DocsDate value={row.effective_date} />,
    },
  ];

  const filtered = list.hasActiveFilters;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.documents.title")}
        subtitle={t("construction.documents.subtitle")}
        actions={
          canManage ? (
            <Link href={docsRoutes.documentNew} className="bh-btn" data-variant="primary">
              <IconAdd size={16} />
              {dt("construction.documents.action.newDocument")}
            </Link>
          ) : null
        }
        meta={<span>{dt("construction.documents.registryHint")}</span>}
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <label style={{ display: "grid", gap: 4, minWidth: 220 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("construction.common.search")}</span>
            <input
              type="search"
              value={list.filters.search}
              placeholder={t("construction.common.searchPlaceholder")}
              onChange={(event) => list.setFilters({ search: event.target.value })}
              style={controlStyle(false)}
            />
          </label>
        }
      >
        <ProjectSelect
          id="documents-filter-project"
          value={list.filters.project}
          onChange={(value) => list.setFilters({ project: value })}
          options={projects.options}
          loading={projects.loading}
          loadFailed={projects.options.length === 0 && !projects.loading}
        />
        <CodeSelect
          id="documents-filter-status"
          label={t("construction.documents.filter.status")}
          value={list.filters.status}
          onChange={(value) => list.setFilters({ status: value })}
          codes={CONSTRUCTION_DOCUMENT_STATUSES}
          namespace="construction.documentStatus"
        />
        <CodeSelect
          id="documents-filter-type"
          label={t("construction.documents.filter.docType")}
          value={list.filters.doc_type}
          onChange={(value) => list.setFilters({ doc_type: value })}
          codes={CONSTRUCTION_DOCUMENT_TYPES}
          namespace="construction.documentType"
        />
        <CodeSelect
          id="documents-filter-discipline"
          label={t("construction.documents.filter.discipline")}
          value={list.filters.discipline}
          onChange={(value) => list.setFilters({ discipline: value })}
          codes={CONSTRUCTION_DOCUMENT_DISCIPLINES}
          namespace="construction.discipline"
        />
        <CodeSelect
          id="documents-filter-confidentiality"
          label={t("construction.documents.filter.confidentiality")}
          value={list.filters.confidentiality}
          onChange={(value) => list.setFilters({ confidentiality: value })}
          codes={CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES}
          namespace="construction.confidentiality"
        />
        <label style={{ display: "grid", gap: 4, minWidth: 200 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("construction.common.sort")}</span>
          <select
            value={list.filters.ordering}
            onChange={(event) => list.setFilters({ ordering: event.target.value })}
            style={controlStyle(false)}
          >
            {DOCUMENT_ORDERING_FIELDS.map((field) => (
              <option key={field} value={field}>
                {t(ORDERING_LABEL_KEYS[field])}
              </option>
            ))}
          </select>
        </label>
        <label className="row" style={{ gap: 8, alignItems: "center", paddingTop: 22 }}>
          <input
            type="checkbox"
            checked={list.filters.include_archived}
            onChange={(event) => list.setFilters({ include_archived: event.target.checked })}
            style={checkboxStyle}
          />
          <span>{t("construction.common.includeArchived")}</span>
        </label>
      </ConstructionFilters>

      <DocsAsyncState
        loading={list.loading}
        error={list.error}
        empty={list.items.length === 0}
        errorMessage={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        requiredPermission={errors.requiredPermission(list.error)}
        forbidden={Boolean(errors.requiredPermission(list.error))}
        onRetry={list.reload}
        filtered={filtered}
      >
        <DocsTable
          caption={t("construction.documents.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          rowStyle={(row) => (row.archived_at ? { opacity: 0.6 } : undefined)}
        />
      </DocsAsyncState>

      <nav
        aria-label={t("construction.common.page")}
        className="row"
        style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}
      >
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={list.page <= 1 || list.loading}
          onClick={() => list.setPage(list.page - 1)}
        >
          <IconChevronLeft size={14} />
          {t("construction.common.previous")}
        </button>
        <span style={{ fontSize: 12, color: constructionColors.textMuted, fontVariantNumeric: "tabular-nums" }}>
          {t("construction.common.page")} {list.page} {t("construction.common.of")}{" "}
          {list.pageCount} · {t("construction.common.total")}: {list.count}
        </span>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={list.page >= list.pageCount || list.loading}
          onClick={() => list.setPage(list.page + 1)}
        >
          {t("construction.common.next")}
          <IconChevronRight size={14} />
        </button>
      </nav>
    </div>
  );
}

