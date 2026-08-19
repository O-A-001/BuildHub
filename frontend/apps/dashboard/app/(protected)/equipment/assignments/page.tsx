"use client";

// Рӯйхати таъинҳо (фаъол/таърих) — танҳо хониш: таъини нав аз саҳифаи
// тафсилоти таҷҳизот (амали assign) пайдо мешавад.

import Link from "next/link";
import { EQUIPMENT_ASSIGNMENT_STATUSES, type EquipmentAssignment } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ASSIGNMENT_ORDERING_OPTIONS,
  EQUIPMENT_NAMESPACES,
  EquipmentEmptyState,
  EquipmentErrorState,
  EquipmentField,
  EquipmentFilters,
  EquipmentGuard,
  EquipmentPageHeader,
  EquipmentPagination,
  EquipmentStatusBadge,
  EquipmentTable,
  controlStyle,
  dateTimeText,
  equipmentRoutes,
  useAssignmentList,
  useEquipmentError,
  useEquipmentOptions,
  useProjectOptions,
  type EquipmentColumn,
} from "../../../features/equipment";

function AssignmentsContent() {
  const { t } = useLocale();
  const errors = useEquipmentError();
  const list = useAssignmentList();
  const projects = useProjectOptions();
  const equipmentOptions = useEquipmentOptions();

  const projectName = (id: string): string => {
    const match = (projects.data?.results ?? []).find((project) => project.id === id);
    return match === undefined ? id.slice(0, 8) : match.name;
  };

  // Ҳамон қолаб барои таҷҳизот: serializer-и таъин танҳо ID медиҳад, бинобар
  // ин ном аз рӯйхати таҷҳизот ҳал мешавад; порчаи ID танҳо fallback аст.
  const equipmentName = (id: string): string => {
    const match = (equipmentOptions.data?.results ?? []).find((item) => item.id === id);
    if (match === undefined) return id.slice(0, 8);
    return match.code === "" ? match.name : `${match.code} — ${match.name}`;
  };

  const columns: ReadonlyArray<EquipmentColumn<EquipmentAssignment>> = [
    {
      key: "equipment",
      header: t("equipment.assignments.field.equipment"),
      render: (row) => (
        <Link href={equipmentRoutes.item(row.equipment)} className="bhe-focusable">
          {equipmentName(row.equipment)}
        </Link>
      ),
    },
    {
      key: "project",
      header: t("equipment.assignments.field.project"),
      render: (row) => projectName(row.project),
    },
    {
      key: "status",
      header: t("equipment.assignments.field.status"),
      render: (row) => (
        <EquipmentStatusBadge code={row.status} namespace={EQUIPMENT_NAMESPACES.assignmentStatus} />
      ),
    },
    {
      key: "started_at",
      header: t("equipment.assignments.field.startedAt"),
      render: (row) => dateTimeText(row.started_at),
    },
    {
      key: "expected_return_at",
      header: t("equipment.assignments.field.expectedReturnAt"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.expected_return_at),
    },
    {
      key: "returned_at",
      header: t("equipment.assignments.field.returnedAt"),
      render: (row) => dateTimeText(row.returned_at),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.assignments.title")}
        subtitle={t("equipment.assignments.subtitle")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title"), href: equipmentRoutes.list },
          { label: t("equipment.assignments.title") },
        ]}
      />

      <EquipmentFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <EquipmentField
          label={t("equipment.assignments.field.status")}
          htmlFor="assignment-status"
          style={{ flex: "1 1 180px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="assignment-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {EQUIPMENT_ASSIGNMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.assignmentStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.assignments.field.project")}
          htmlFor="assignment-project"
          style={{ flex: "1 1 200px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="assignment-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {(projects.data?.results ?? []).map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.common.sort")}
          htmlFor="assignment-ordering"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="assignment-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {ASSIGNMENT_ORDERING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>
      </EquipmentFilters>

      {list.error !== null && list.error !== undefined ? (
        <EquipmentErrorState
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <EquipmentEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters
              ? t("equipment.common.noResults")
              : t("equipment.assignments.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("equipment.common.noResultsHint")
              : t("equipment.assignments.emptyHint")
          }
        />
      ) : (
        <EquipmentTable
          caption={t("equipment.assignments.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <EquipmentPagination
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

export default function EquipmentAssignmentsPage() {
  return (
    <EquipmentGuard>
      <AssignmentsContent />
    </EquipmentGuard>
  );
}
