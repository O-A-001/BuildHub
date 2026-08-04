"use client";

// Рӯйхати нуқсҳо — ҷадвал ва тахта, филтрҳо дар URL.
//
// *** ЧАРО ДУ НАМУД ***
// Ду корбари гуногун: сармуҳандис «ҳама нуқсҳои критикии блоки Б»-ро мехоҳад
// (ҷадвал, тартиб, содирот), прораб «имрӯз чӣ кор кунам»-ро (тахта, аз рӯи
// ҳолат). Як намуд ҳамеша яке аз онҳоро норозӣ мегузошт. Намуд низ дар URL
// нигоҳ дошта мешавад, вале ба сервер НАМЕРАВАД (`toQuery` онро мепартояд).
//
// *** ЧАРО ФИЛТРИ «ШИДДАТ» ЧАНДИНТАХОБА АСТ ***
// `DefectFilter.severity_in` `BaseInFilter` аст: `?severity_in=high,critical`.
// Рӯйхати кории прораб маҳз ҳамин шакл дорад ва бе он клиент маҷбур буд ду
// дархост фиристад ва натиҷаро худаш ҷамъ кунад.
//
// ҲОЛАТҲО: боркунӣ (скелет), холӣ, «натиҷа нест» (филтр гузошта шудааст),
// хато, «дастрасӣ нест». Ҳеҷ кадоме саҳифаи сафед намедиҳад.

import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import {
  DEFECT_CATEGORIES,
  DEFECT_PRIORITIES,
  DEFECT_RESPONSIBLE_PARTY_KINDS,
  DEFECT_SEVERITIES,
  DEFECT_STATUSES,
  type ConstructionDefectListItem,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionPageHeader,
  ConstructionPriorityBadge,
  ConstructionStatusBadge,
  constructionColors,
  controlStyle,
  localToday,
  useConstructionError,
} from "../../../features/construction/shared";
import {
  DEFECT_ORDERING_OPTIONS,
  DefectBoard,
  QUALITY_NAMESPACES,
  QUALITY_PERMISSIONS,
  QualityGuard,
  QualityPagination,
  QualityTable,
  isDefectOverdue,
  qualityRoutes,
  useDefectList,
  type QualityColumn,
} from "../../../features/construction/quality";

/** Матни санаи ISO ё «—». */
function dateText(value: string | null, fallback: string): string {
  return value === null || value === "" ? fallback : value.slice(0, 10);
}

function DefectsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useConstructionError();
  const list = useDefectList();

  const canCreate = hasPermission(QUALITY_PERMISSIONS.manage);
  const today = localToday();
  const isBoard = list.filters.view === "board";

  const overdue = useMemo(
    () => (row: ConstructionDefectListItem) => isDefectOverdue(row, today),
    [today]
  );

  const columns: ReadonlyArray<QualityColumn<ConstructionDefectListItem>> = [
    {
      key: "short_code",
      header: t("construction.defects.field.shortCode"),
      render: (row) => (
        <Link href={qualityRoutes.defect(row.id)} className="bhc-focusable">
          {row.short_code === "" ? row.id.slice(0, 8) : row.short_code}
        </Link>
      ),
    },
    {
      key: "title",
      header: t("construction.defects.field.title"),
      render: (row) => row.title,
    },
    {
      key: "location",
      header: t("construction.defects.field.location"),
      render: (row) =>
        row.location_label === "" ? t("construction.common.notSet") : row.location_label,
    },
    {
      key: "severity",
      header: t("construction.defects.field.severity"),
      render: (row) => (
        <ConstructionPriorityBadge
          code={row.severity}
          namespace={QUALITY_NAMESPACES.defectSeverity}
        />
      ),
    },
    {
      key: "status",
      header: t("construction.defects.field.status"),
      render: (row) => (
        <ConstructionStatusBadge
          code={row.status}
          namespace={QUALITY_NAMESPACES.defectStatus}
          withDot
          suffix={
            row.reopened_count > 0 ? <span>{`×${row.reopened_count}`}</span> : undefined
          }
        />
      ),
    },
    {
      key: "assigned_to",
      header: t("construction.defects.field.assignedTo"),
      hideOnMobile: true,
      render: (row) =>
        row.assigned_to_name === "" ? t("construction.common.notSet") : row.assigned_to_name,
    },
    {
      key: "due_date",
      header: t("construction.defects.field.dueDate"),
      render: (row) => (
        <span
          style={
            overdue(row)
              ? { color: constructionColors.danger, fontWeight: 700 }
              : undefined
          }
        >
          {dateText(row.due_date, t("construction.common.noDate"))}
          {/* Ранг ягона ҳомили маъно нест — нишонаи МАТНӢ ҳамроҳ меравад. */}
          {overdue(row) ? ` · ${t("construction.defects.overdueBadge")}` : ""}
        </span>
      ),
    },
    {
      key: "detected_at",
      header: t("construction.defects.field.detectedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.detected_at, "—"),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.defects.title")}
        subtitle={t("construction.defects.subtitle")}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle") },
          { label: t("construction.defects.title") },
        ]}
        actions={
          canCreate ? (
            <Link
              href={qualityRoutes.defectNew}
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
              {t("construction.defects.createTitle")}
            </Link>
          ) : null
        }
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
            <ConstructionField
              label={t("construction.common.search")}
              htmlFor="defect-search"
              style={{ flex: "1 1 220px" }}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="defect-search"
                  type="search"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  placeholder={t("construction.common.searchPlaceholder")}
                  value={list.filters.search}
                  onChange={(event) => list.setFilters({ search: event.target.value })}
                />
              )}
            </ConstructionField>
            {/* Намуд — тугмаҳои `aria-pressed`, на `<select>`: ду ҳолат аст ва
                як ламс кофист. */}
            <div role="group" aria-label={t("construction.common.view")} style={{ display: "flex", gap: 6 }}>
              {(["table", "board"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="bhc-focusable"
                  aria-pressed={list.filters.view === mode}
                  onClick={() => list.setFilters({ view: mode })}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 8,
                    border: `1px solid ${
                      list.filters.view === mode
                        ? constructionColors.accent
                        : constructionColors.borderStrong
                    }`,
                    background: constructionColors.surface,
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  {mode === "table"
                    ? t("construction.common.rows")
                    : t("construction.common.details")}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="bhq-grid-3">
          <ConstructionField label={t("construction.defects.filter.status")} htmlFor="defect-status">
            {({ describedBy, invalid }) => (
              <select
                id="defect-status"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.status}
                onChange={(event) => list.setFilters({ status: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                {DEFECT_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectStatus}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          {/* Шиддат — ЧАНДИНТАХОБА, зеро backend `severity_in` дорад. Қимат
              рӯйхати бо вергул ҷудошуда аст; `<select multiple>` маҳз ҳаминро
              ба таври табиӣ медиҳад. */}
          <ConstructionField
            label={t("construction.defects.filter.severity")}
            htmlFor="defect-severity"
            hint={t("construction.common.selectAll")}
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-severity"
                multiple
                size={4}
                style={{ ...controlStyle(invalid), height: "auto" }}
                aria-describedby={describedBy}
                value={list.filters.severity_in === "" ? [] : list.filters.severity_in.split(",")}
                onChange={(event) =>
                  list.setFilters({
                    severity_in: Array.from(event.target.selectedOptions)
                      .map((option) => option.value)
                      .join(","),
                  })
                }
              >
                {DEFECT_SEVERITIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectSeverity}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.filter.priority")}
            htmlFor="defect-priority"
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-priority"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.priority}
                onChange={(event) => list.setFilters({ priority: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                {DEFECT_PRIORITIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectPriority}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.filter.category")}
            htmlFor="defect-category"
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-category"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.category}
                onChange={(event) => list.setFilters({ category: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                {DEFECT_CATEGORIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectCategory}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.field.responsiblePartyKind")}
            htmlFor="defect-party"
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-party"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.responsible_party_kind}
                onChange={(event) =>
                  list.setFilters({ responsible_party_kind: event.target.value })
                }
              >
                <option value="">{t("construction.common.all")}</option>
                {DEFECT_RESPONSIBLE_PARTY_KINDS.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.responsibleParty}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField label={t("construction.common.sort")} htmlFor="defect-ordering">
            {({ describedBy, invalid }) => (
              <select
                id="defect-ordering"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.ordering}
                onChange={(event) => list.setFilters({ ordering: event.target.value })}
              >
                {/* Танҳо майдонҳое, ки `ordering_fields` ВОҚЕАН қабул мекунад —
                    майдони ношиносро DRF хомӯшона нодида мегирад. */}
                {DEFECT_ORDERING_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.filter.overdueOnly")}
            htmlFor="defect-overdue"
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-overdue"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.overdue}
                onChange={(event) => list.setFilters({ overdue: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                <option value="true">{t("construction.common.yes")}</option>
              </select>
            )}
          </ConstructionField>

          <ConstructionField label={t("construction.common.dateTo")} htmlFor="defect-due-before">
            {({ describedBy, invalid }) => (
              <input
                id="defect-due-before"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.due_before}
                onChange={(event) => list.setFilters({ due_before: event.target.value })}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.common.includeArchived")}
            htmlFor="defect-archived"
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-archived"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.include_archived}
                onChange={(event) => list.setFilters({ include_archived: event.target.value })}
              >
                <option value="">{t("construction.common.no")}</option>
                <option value="true">{t("construction.common.yes")}</option>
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
              : t("construction.defects.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("construction.common.noResultsHint")
              : t("construction.defects.emptyHint")
          }
        />
      ) : isBoard ? (
        <DefectBoard rows={list.items} isOverdue={overdue} loading={list.loading} />
      ) : (
        <QualityTable
          caption={t("construction.defects.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
          rowTone={(row) => (overdue(row) ? constructionColors.danger : undefined)}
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

export default function ConstructionDefectsPage() {
  return (
    <QualityGuard>
      <DefectsContent />
    </QualityGuard>
  );
}
