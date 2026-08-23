"use client";

// Таҳлили таҷҳизот: истифода (utilization), корношоямӣ ва хизматрасонии
// дермонда. Ҳар рақам count-и СЕРВЕР аст — ниг. `features/equipment/analytics`.

import { EQUIPMENT_STATUSES } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EquipmentErrorState,
  EquipmentGuard,
  EquipmentKpi,
  EquipmentLoadingState,
  EquipmentPageHeader,
  EquipmentSection,
  EquipmentStatusBadge,
  equipmentRoutes,
  useEquipmentError,
  useEquipmentOverview,
} from "../../../features/equipment";

function AnalyticsContent() {
  const { t } = useLocale();
  const errors = useEquipmentError();
  const overview = useEquipmentOverview();

  if (overview.error !== null) {
    return (
      <EquipmentErrorState
        message={errors.message(overview.error)}
        requestId={errors.requestId(overview.error)}
        requiredPermission={errors.requiredPermission(overview.error)}
        onRetry={overview.reload}
      />
    );
  }

  if (overview.data === null) {
    return <EquipmentLoadingState rows={4} variant="panel" />;
  }

  const data = overview.data;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.common.analyticsTitle")}
        subtitle={t("equipment.common.analyticsSubtitle")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title"), href: equipmentRoutes.list },
          { label: t("equipment.common.analyticsTitle") },
        ]}
      />

      {/* --- истифода --- */}
      <section aria-label={t("equipment.common.utilizationRate")} className="bhe-kpi-grid">
        <EquipmentKpi
          label={t("equipment.common.fleetTotal")}
          value={String(data.fleetTotal)}
        />
        <EquipmentKpi
          label={t("equipment.common.utilizationRate")}
          value={data.utilizationRate === null ? "—" : `${data.utilizationRate}%`}
          hint={t("equipment.common.utilizationHint")}
        />
        <EquipmentKpi
          label={t("equipment.common.activeAssignments")}
          value={String(data.assignmentsActive)}
        />
        <EquipmentKpi
          label={t("equipment.common.overdueAssignments")}
          value={String(data.assignmentsOverdue)}
        />
      </section>

      {/* --- тақсимот аз рӯи ҳолат --- */}
      <EquipmentSection title={t("equipment.common.byStatus")} aria-label={t("equipment.common.byStatus")}>
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "grid",
            gap: 8,
            gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          }}
        >
          {EQUIPMENT_STATUSES.map((status) => (
            <li key={status} className="row" style={{ gap: 8, alignItems: "center" }}>
              <EquipmentStatusBadge code={status} namespace={EQUIPMENT_NAMESPACES.status} />
              <span style={{ fontWeight: 700 }}>{data.byStatus[status]}</span>
            </li>
          ))}
        </ul>
      </EquipmentSection>

      {/* --- корношоямӣ --- */}
      <section aria-label={t("equipment.downtimes.title")} className="bhe-kpi-grid">
        <EquipmentKpi label={t("equipment.common.openDowntimes")} value={String(data.downtimeOpen)} />
        <EquipmentKpi
          label={t("equipment.common.highOpenDowntimes")}
          value={String(data.downtimeOpenHigh)}
        />
        <EquipmentKpi
          label={t("equipment.common.resolvedDowntimes")}
          value={String(data.downtimeResolved)}
        />
      </section>

      {/* --- хизматрасонӣ --- */}
      <section aria-label={t("equipment.maintenance.title")} className="bhe-kpi-grid">
        <EquipmentKpi label={t("equipment.common.openMaintenance")} value={String(data.maintenanceOpen)} />
        <EquipmentKpi label={t("equipment.common.overduePlans")} value={String(data.plansOverdue)} />
      </section>
    </div>
  );
}

export default function EquipmentAnalyticsPage() {
  return (
    <EquipmentGuard>
      <AnalyticsContent />
    </EquipmentGuard>
  );
}
