"use client";

// Тафсилоти таҷҳизот: мета, амалҳо (assign/return/start-maintenance),
// таъинот, сабти истифода (meter readings + usage), ҳуҷҷатҳо, корношоямӣ,
// нақшаҳои хизматрасонӣ.
//
// Ҳар бахш маълумоти худро аз рӯйхати ФИЛТРШУДАИ сервер мегирад
// (`?equipment=<id>`), на аз рӯйхати умумӣ.

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  EquipmentAssignment,
  EquipmentDocument,
  EquipmentDowntime,
  EquipmentMaintenancePlan,
  EquipmentUsageLog,
  Paginated,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EQUIPMENT_PERMISSIONS,
  EquipmentEmptyState,
  EquipmentErrorState,
  EquipmentGuard,
  EquipmentLoadingState,
  EquipmentPageHeader,
  EquipmentStatusBadge,
  EquipmentTable,
  ItemActionDialogs,
  UsageLogForm,
  dateTimeText,
  equipmentColors,
  equipmentRoutes,
  panelStyle,
  useEquipmentError,
  useEquipmentItem,
  useItemAssignments,
  useItemDocuments,
  useItemDowntimes,
  useItemMaintenancePlans,
  useItemUsageLogs,
  type EquipmentColumn,
  type EquipmentQueryState,
} from "../../../features/equipment";

/** Параметри масир ҳамчун сатр; массив ё набудан -> сатри холӣ. */
function useEquipmentIdParam(): string {
  const params = useParams();
  const raw = params.equipmentId;
  return typeof raw === "string" ? raw : "";
}

interface SectionProps<TRow> {
  title: string;
  query: EquipmentQueryState<Paginated<TRow>>;
  emptyTitle: string;
  emptyHint?: string;
  columns: ReadonlyArray<EquipmentColumn<TRow>>;
  rowKey: (row: TRow) => string;
  /** Унсури иловагӣ дар боло (масалан формаи сабти нав). */
  header?: ReactNode;
}

/** Бахши ҷадвалии такроршаванда бо се ҳолати худ (боркунӣ/холӣ/хато). */
function DetailSection<TRow>({
  title,
  query,
  emptyTitle,
  emptyHint,
  columns,
  rowKey,
  header,
}: SectionProps<TRow>) {
  const errors = useEquipmentError();
  const rows = query.data?.results ?? [];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }} aria-label={title}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{title}</h2>
      {header}
      {query.error !== null ? (
        <EquipmentErrorState
          compact
          message={errors.message(query.error)}
          requestId={errors.requestId(query.error)}
          onRetry={query.reload}
        />
      ) : query.loading && rows.length === 0 ? (
        <EquipmentLoadingState rows={2} />
      ) : rows.length === 0 ? (
        <EquipmentEmptyState compact title={emptyTitle} hint={emptyHint} />
      ) : (
        <EquipmentTable
          caption={title}
          columns={columns}
          rows={rows}
          rowKey={rowKey}
          loading={query.loading}
        />
      )}
    </section>
  );
}

function EquipmentDetailContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useEquipmentError();

  const equipmentId = useEquipmentIdParam();
  const item = useEquipmentItem(equipmentId);

  const assignments = useItemAssignments(equipmentId);
  const usageLogs = useItemUsageLogs(equipmentId);
  const documents = useItemDocuments(equipmentId);
  const downtimes = useItemDowntimes(equipmentId);
  const plans = useItemMaintenancePlans(equipmentId);

  const canLogUsage = hasPermission(EQUIPMENT_PERMISSIONS.issue);

  if (item.error !== null) {
    return (
      <EquipmentErrorState
        variant={
          errors.isNotFound(item.error)
            ? "notFound"
            : errors.isForbidden(item.error)
              ? "forbidden"
              : "error"
        }
        message={errors.message(item.error)}
        requestId={errors.requestId(item.error)}
        requiredPermission={errors.requiredPermission(item.error)}
        onRetry={item.reload}
      />
    );
  }

  if (item.data === null) {
    return <EquipmentLoadingState rows={4} variant="panel" />;
  }

  const row = item.data;

  const metaEntries: ReadonlyArray<{ label: string; value: string }> = [
    { label: t("equipment.items.field.manufacturer"), value: row.manufacturer || "—" },
    { label: t("equipment.items.field.modelName"), value: row.model_name || "—" },
    { label: t("equipment.items.field.serialNumber"), value: row.serial_number || "—" },
    { label: t("equipment.items.field.year"), value: row.year === null ? "—" : String(row.year) },
    {
      label: t("equipment.items.field.ownership"),
      value: t(`${EQUIPMENT_NAMESPACES.ownership}.${row.ownership}`),
    },
    {
      label: t("equipment.items.field.meterType"),
      value: t(`${EQUIPMENT_NAMESPACES.meterType}.${row.meter_type}`),
    },
    {
      label: t("equipment.items.field.meterValue"),
      value: row.meter_type === "none" ? "—" : row.meter_value,
    },
    {
      label: t("equipment.items.field.lastMaintenanceAt"),
      value: dateTimeText(row.last_maintenance_at),
    },
  ];

  const assignmentColumns: ReadonlyArray<EquipmentColumn<EquipmentAssignment>> = [
    {
      key: "started_at",
      header: t("equipment.assignments.field.startedAt"),
      render: (assignment) => dateTimeText(assignment.started_at),
    },
    {
      key: "project",
      header: t("equipment.assignments.field.project"),
      render: (assignment) => assignment.project.slice(0, 8),
    },
    {
      key: "status",
      header: t("equipment.assignments.field.status"),
      render: (assignment) => (
        <EquipmentStatusBadge
          code={assignment.status}
          namespace={EQUIPMENT_NAMESPACES.assignmentStatus}
        />
      ),
    },
    {
      key: "expected_return_at",
      header: t("equipment.assignments.field.expectedReturnAt"),
      hideOnMobile: true,
      render: (assignment) => dateTimeText(assignment.expected_return_at),
    },
    {
      key: "returned_at",
      header: t("equipment.assignments.field.returnedAt"),
      render: (assignment) => dateTimeText(assignment.returned_at),
    },
  ];

  const usageColumns: ReadonlyArray<EquipmentColumn<EquipmentUsageLog>> = [
    { key: "date", header: t("equipment.usage.field.date"), render: (log) => log.date },
    {
      key: "hours",
      header: t("equipment.usage.field.hours"),
      numeric: true,
      render: (log) => log.hours ?? "—",
    },
    {
      key: "meter_reading",
      header: t("equipment.usage.field.meterReading"),
      numeric: true,
      render: (log) => log.meter_reading ?? "—",
    },
    {
      key: "operator_label",
      header: t("equipment.usage.field.operatorLabel"),
      hideOnMobile: true,
      render: (log) => log.operator_label || "—",
    },
  ];

  const documentColumns: ReadonlyArray<EquipmentColumn<EquipmentDocument>> = [
    {
      key: "title",
      header: t("equipment.documents.field.docTitle"),
      render: (doc) => doc.title,
    },
    {
      key: "kind",
      header: t("equipment.documents.field.kind"),
      render: (doc) => t(`${EQUIPMENT_NAMESPACES.documentKind}.${doc.kind}`),
    },
    {
      key: "expires_at",
      header: t("equipment.documents.field.expiresAt"),
      render: (doc) => doc.expires_at ?? "—",
    },
  ];

  const downtimeColumns: ReadonlyArray<EquipmentColumn<EquipmentDowntime>> = [
    {
      key: "started_at",
      header: t("equipment.downtimes.field.startedAt"),
      render: (downtime) => dateTimeText(downtime.started_at),
    },
    {
      key: "reason",
      header: t("equipment.downtimes.field.reason"),
      render: (downtime) => downtime.reason,
    },
    {
      key: "severity",
      header: t("equipment.downtimes.field.severity"),
      hideOnMobile: true,
      render: (downtime) => t(`${EQUIPMENT_NAMESPACES.downtimeSeverity}.${downtime.severity}`),
    },
    {
      key: "status",
      header: t("equipment.downtimes.field.status"),
      render: (downtime) => (
        <EquipmentStatusBadge
          code={downtime.status}
          namespace={EQUIPMENT_NAMESPACES.downtimeStatus}
        />
      ),
    },
  ];

  const planColumns: ReadonlyArray<EquipmentColumn<EquipmentMaintenancePlan>> = [
    {
      key: "kind",
      header: t("equipment.maintenance.plan.kind"),
      render: (plan) => t(`${EQUIPMENT_NAMESPACES.maintenanceKind}.${plan.kind}`),
    },
    {
      key: "interval_days",
      header: t("equipment.maintenance.plan.intervalDays"),
      numeric: true,
      render: (plan) => (plan.interval_days === null ? "—" : String(plan.interval_days)),
    },
    {
      key: "interval_meter",
      header: t("equipment.maintenance.plan.intervalMeter"),
      numeric: true,
      hideOnMobile: true,
      render: (plan) => plan.interval_meter ?? "—",
    },
    {
      key: "next_due_at",
      header: t("equipment.maintenance.plan.nextDueAt"),
      render: (plan) => dateTimeText(plan.next_due_at),
    },
    {
      key: "is_active",
      header: t("equipment.maintenance.plan.isActive"),
      render: (plan) => (plan.is_active ? t("equipment.common.yes") : t("equipment.common.no")),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={`${row.code} — ${row.name}`}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title"), href: equipmentRoutes.list },
          { label: row.code },
        ]}
        backHref={equipmentRoutes.list}
        badges={
          <EquipmentStatusBadge code={row.status} namespace={EQUIPMENT_NAMESPACES.status} withDot />
        }
        actions={<ItemActionDialogs item={row} onChanged={item.reload} />}
        meta={<span>{t("equipment.items.statusHint")}</span>}
      />

      {/* --- мета --- */}
      <section aria-label={t("equipment.items.title")} className="bhe-grid">
        {metaEntries.map((entry) => (
          <div
            key={entry.label}
            style={{
              border: `1px solid ${equipmentColors.border}`,
              borderRadius: 10,
              padding: "10px 14px",
              background: equipmentColors.surface,
            }}
          >
            <p style={{ margin: 0, fontSize: 12, color: equipmentColors.textMuted }}>
              {entry.label}
            </p>
            <p style={{ margin: 0, fontWeight: 600, overflowWrap: "anywhere" }}>{entry.value}</p>
          </div>
        ))}
      </section>

      <DetailSection
        title={t("equipment.assignments.title")}
        query={assignments}
        emptyTitle={t("equipment.assignments.emptyTitle")}
        emptyHint={t("equipment.assignments.emptyHint")}
        columns={assignmentColumns}
        rowKey={(assignment) => assignment.id}
      />

      <DetailSection
        title={t("equipment.usage.title")}
        query={usageLogs}
        emptyTitle={t("equipment.usage.emptyTitle")}
        emptyHint={t("equipment.usage.emptyHint")}
        columns={usageColumns}
        rowKey={(log) => log.id}
        header={
          canLogUsage ? (
            <UsageLogForm equipmentId={equipmentId} onCreated={() => usageLogs.reload()} />
          ) : null
        }
      />

      <DetailSection
        title={t("equipment.documents.title")}
        query={documents}
        emptyTitle={t("equipment.documents.emptyTitle")}
        emptyHint={t("equipment.documents.emptyHint")}
        columns={documentColumns}
        rowKey={(doc) => doc.id}
      />

      <DetailSection
        title={t("equipment.downtimes.title")}
        query={downtimes}
        emptyTitle={t("equipment.downtimes.emptyTitle")}
        emptyHint={t("equipment.downtimes.emptyHint")}
        columns={downtimeColumns}
        rowKey={(downtime) => downtime.id}
      />

      <DetailSection
        title={t("equipment.maintenance.plansTitle")}
        query={plans}
        emptyTitle={t("equipment.maintenance.plansEmpty")}
        emptyHint={t("equipment.maintenance.plansEmptyHint")}
        columns={planColumns}
        rowKey={(plan) => plan.id}
      />
    </div>
  );
}

export default function EquipmentDetailPage() {
  return (
    <EquipmentGuard>
      <EquipmentDetailContent />
    </EquipmentGuard>
  );
}
