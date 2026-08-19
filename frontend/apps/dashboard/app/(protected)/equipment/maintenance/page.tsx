"use client";

// Рӯйхати сабтҳои хизматрасонӣ бо филтри ҳолат/навъ.
// Гузаришҳо дар саҳифаи тафсилоти сабт (`/equipment/maintenance/[id]`).

import Link from "next/link";
import {
  MAINTENANCE_KINDS,
  MAINTENANCE_RECORD_STATUSES,
  type EquipmentMaintenanceRecord,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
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
  MAINTENANCE_ORDERING_OPTIONS,
  controlStyle,
  dateTimeText,
  equipmentRoutes,
  useEquipmentError,
  useEquipmentOptions,
  useMaintenanceRecordList,
  type EquipmentColumn,
} from "../../../features/equipment";

function MaintenanceListContent() {
  const { t } = useLocale();
  const errors = useEquipmentError();
  const list = useMaintenanceRecordList();
  const equipmentOptions = useEquipmentOptions();

  // Ном ба ҷои порчаи UUID: serializer-и сабти хизматрасонӣ танҳо ID медиҳад.
  const equipmentName = (id: string): string => {
    const match = (equipmentOptions.data?.results ?? []).find((item) => item.id === id);
    if (match === undefined) return id.slice(0, 8);
    return match.code === "" ? match.name : `${match.code} — ${match.name}`;
  };

  const columns: ReadonlyArray<EquipmentColumn<EquipmentMaintenanceRecord>> = [
    {
      key: "kind",
      header: t("equipment.maintenance.record.kind"),
      render: (row) => (
        <Link href={equipmentRoutes.maintenanceRecord(row.id)} className="bhe-focusable">
          {t(`${EQUIPMENT_NAMESPACES.maintenanceKind}.${row.kind}`)}
        </Link>
      ),
    },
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
      key: "status",
      header: t("equipment.maintenance.record.status"),
      render: (row) => (
        <EquipmentStatusBadge code={row.status} namespace={EQUIPMENT_NAMESPACES.maintenanceStatus} />
      ),
    },
    {
      key: "scheduled_at",
      header: t("equipment.maintenance.record.scheduledAt"),
      render: (row) => dateTimeText(row.scheduled_at),
    },
    {
      key: "completed_at",
      header: t("equipment.maintenance.record.completedAt"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.completed_at),
    },
    {
      key: "cost",
      header: t("equipment.maintenance.record.cost"),
      numeric: true,
      hideOnMobile: true,
      // Decimal ҳамчун САТР — бе ҳисоб.
      render: (row) => row.cost ?? "—",
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.maintenance.title")}
        subtitle={t("equipment.maintenance.subtitle")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title"), href: equipmentRoutes.list },
          { label: t("equipment.maintenance.title") },
        ]}
      />

      <EquipmentFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <EquipmentField
          label={t("equipment.maintenance.record.status")}
          htmlFor="maintenance-status"
          style={{ flex: "1 1 180px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="maintenance-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {MAINTENANCE_RECORD_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.maintenanceStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.maintenance.record.kind")}
          htmlFor="maintenance-kind-filter"
          style={{ flex: "1 1 180px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="maintenance-kind-filter"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.kind}
              onChange={(event) => list.setFilters({ kind: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {MAINTENANCE_KINDS.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.maintenanceKind}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.common.sort")}
          htmlFor="maintenance-ordering"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="maintenance-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {MAINTENANCE_ORDERING_OPTIONS.map((value) => (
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
              : t("equipment.maintenance.recordsEmpty")
          }
        />
      ) : (
        <EquipmentTable
          caption={t("equipment.maintenance.recordsTitle")}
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

export default function EquipmentMaintenancePage() {
  return (
    <EquipmentGuard>
      <MaintenanceListContent />
    </EquipmentGuard>
  );
}
