"use client";

// Рӯйхати санҷишҳо — ҷадвал бо филтрҳо дар URL.
//
// *** ЧАРО СУТУНИ «НАТИҶА» РАҚАМИ pass/fail НИШОН МЕДИҲАД ***
// `result_summary` `JSONField`-и ХОМ аст ва шакли қатъӣ надорад. Ҳолати
// «гузашт» ва «афтод» барои сармуҳандис кофӣ нест: «гузашт бо 2 эрод» ва
// «гузашт бе эрод» ду чизи гуногунанд. Бинобар ин ҷамъбаст ҳамчун рақам дода
// мешавад, вале ҳар қимати ғайрирақамӣ хомӯшона партофта мешавад — саҳифа
// набояд аз майдони ношинос биафтад.
//
// *** ЧАРО «МӮҲЛАТИ ШАРТҲО» СУТУНИ ҶУДО ДОРАД ***
// Санҷиши `conditional` кори НИМТАЙЁР аст: он то `conditions_due_at` бояд
// баста шавад. Бе ин сутун чунин санҷишҳо дар рӯйхат аз «гузашт» фарқ
// намекарданд ва фаромӯш мешуданд.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDateTime, hasTranslation } from "@buildhub/i18n";
import {
  INSPECTION_STATUSES,
  INSPECTION_TYPES,
  type InspectionListItem,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  constructionColors,
  controlStyle,
  useConstructionError,
} from "../../../features/construction/shared";
import {
  INSPECTION_ORDERING_OPTIONS,
  QUALITY_NAMESPACES,
  QUALITY_PERMISSIONS,
  QualityGuard,
  QualityPagination,
  QualityTable,
  qualityRoutes,
  resultSummaryCounts,
  useInspectionList,
  type QualityColumn,
} from "../../../features/construction/quality";

function InspectionsContent() {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useConstructionError();
  const list = useInspectionList();

  const canCreate = hasPermission(QUALITY_PERMISSIONS.manage);

  const columns: ReadonlyArray<QualityColumn<InspectionListItem>> = [
    {
      key: "title",
      header: t("construction.inspections.field.title"),
      render: (row) => (
        <Link href={qualityRoutes.inspection(row.id)} className="bhc-focusable">
          {row.title === "" ? row.id.slice(0, 8) : row.title}
        </Link>
      ),
    },
    {
      key: "inspection_type",
      header: t("construction.inspections.field.inspectionType"),
      hideOnMobile: true,
      render: (row) => t(`${QUALITY_NAMESPACES.inspectionType}.${row.inspection_type}`),
    },
    {
      key: "status",
      header: t("construction.inspections.field.status"),
      render: (row) => (
        <ConstructionStatusBadge
          code={row.status}
          namespace={QUALITY_NAMESPACES.inspectionStatus}
          withDot
          suffix={row.reopened_count > 0 ? <span>{`×${row.reopened_count}`}</span> : undefined}
        />
      ),
    },
    {
      key: "result",
      header: t("construction.inspections.field.resultSummary"),
      render: (row) => {
        const counts = resultSummaryCounts(row.result_summary);
        // `result_summary` калидҳои ИХТИЁРИИ серверро дорад
        // (`resultSummaryCounts` ҳар майдони рақамиро мегузаронад), бинобар ин
        // калиди НОШИНОС ҳатмист: бе ин муҳофиз саҳифа матни хоми
        // «construction.itemResult.total: 3»-ро ба корбар нишон медод — ва дар
        // ҲАР СЕ забон якхела. Реестри сервер метавонад аз мизоҷ пеш равад,
        // пас калиди набуда ба шакли хондашаванда меафтад, на ба калиди хом.
        const parts = Object.entries(counts).map(([key, value]) => {
          const messageKey = `construction.inspections.resultCount.${key}`;
          const label = hasTranslation(locale, messageKey)
            ? t(messageKey)
            : key.replaceAll("_", " ");
          return `${label}: ${value}`;
        });
        return parts.length === 0 ? t("construction.common.notSet") : parts.join(" · ");
      },
    },
    {
      key: "scheduled_at",
      header: t("construction.inspections.field.scheduledAt"),
      render: (row) =>
        row.scheduled_at === null
          ? t("construction.common.noDate")
          : formatDateTime(locale, row.scheduled_at),
    },
    {
      key: "conditions_due_at",
      header: t("construction.inspections.field.conditionsDueAt"),
      hideOnMobile: true,
      render: (row) =>
        row.conditions_due_at === null
          ? "—"
          : formatDateTime(locale, row.conditions_due_at),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.inspections.title")}
        subtitle={t("construction.inspections.subtitle")}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle") },
          { label: t("construction.inspections.title") },
        ]}
        // *** ТУГМАИ «ШАБЛОНҲОИ САНҶИШ» БАРДОШТА ШУД (Phase 18) ***
        // Он ба `/construction/inspection-templates` мебурд — саҳифае, ки ҳеҷ
        // гоҳ сохта нашудааст, ва корбар 404-и хомӯш мегирифт. Шаблон дар ин
        // модул экрани мустақил надорад: он ҳамчун МАЪЛУМОТ дар формаи
        // санҷиши нав интихоб мешавад (`/construction/inspections/new`), ва
        // маҳз ҳамон роҳи воқеӣ дар паҳлӯ истодааст. Ҳадафи дигаре, ки маънои
        // «феҳристи шаблон»-ро дошта бошад, вуҷуд надорад
        // (`/construction/templates` шаблони WBS аст, на санҷиш).
        actions={
          <div className="bhq-actions">
            {canCreate ? (
              <Link
                href={qualityRoutes.inspectionNew}
                className="bhc-focusable"
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  background: constructionColors.accent,
                  color: "#fff",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {t("construction.inspections.createTitle")}
              </Link>
            ) : null}
          </div>
        }
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ConstructionField
            label={t("construction.common.search")}
            htmlFor="inspection-search"
            style={{ maxWidth: 320 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="inspection-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                placeholder={t("construction.common.searchPlaceholder")}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </ConstructionField>
        }
      >
        <div className="bhq-grid-3">
          <ConstructionField
            label={t("construction.inspections.field.status")}
            htmlFor="inspection-status"
          >
            {({ describedBy, invalid }) => (
              <select
                id="inspection-status"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.status}
                onChange={(event) => list.setFilters({ status: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                {INSPECTION_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.inspectionStatus}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.inspections.field.inspectionType")}
            htmlFor="inspection-type"
          >
            {({ describedBy, invalid }) => (
              <select
                id="inspection-type"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.inspection_type}
                onChange={(event) => list.setFilters({ inspection_type: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                {INSPECTION_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.inspectionType}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField label={t("construction.common.sort")} htmlFor="inspection-ordering">
            {({ describedBy, invalid }) => (
              <select
                id="inspection-ordering"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.ordering}
                onChange={(event) => list.setFilters({ ordering: event.target.value })}
              >
                {INSPECTION_ORDERING_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
        </div>
      </ConstructionFilters>

      {list.error !== null && list.error !== undefined ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <ConstructionEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters
              ? t("construction.common.noResults")
              : t("construction.inspections.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("construction.common.noResultsHint")
              : t("construction.inspections.emptyHint")
          }
        />
      ) : (
        <QualityTable
          caption={t("construction.inspections.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <QualityPagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </div>
  );
}

export default function ConstructionInspectionsPage() {
  return (
    <QualityGuard>
      <InspectionsContent />
    </QualityGuard>
  );
}
