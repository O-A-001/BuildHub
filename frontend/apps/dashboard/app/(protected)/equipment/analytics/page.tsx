"use client";

// Таҳлили таҷҳизот: истифода (utilization), корношоямӣ ва хизматрасонии
// дермонда. Ҳар рақам count-и СЕРВЕР аст — ниг. `features/equipment/analytics`.

import { EQUIPMENT_STATUSES } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EquipmentErrorState,
  EquipmentGuard,
  EquipmentLoadingState,
  EquipmentPageHeader,
  EquipmentStatusBadge,
  equipmentColors,
  equipmentRoutes,
  panelStyle,
  useEquipmentError,
  useEquipmentOverview,
} from "../../../features/equipment";

interface TileProps {
  label: string;
  value: string;
  hint?: string;
}

function Tile({ label, value, hint }: TileProps) {
  return (
    <div
      style={{
        border: `1px solid ${equipmentColors.border}`,
        borderRadius: 10,
        padding: "12px 16px",
        background: equipmentColors.surface,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: equipmentColors.textMuted }}>{label}</p>
      <p style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{value}</p>
      {hint ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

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
      <section aria-label={t("equipment.common.utilizationRate")} className="bhe-grid">
        <Tile
          label={t("equipment.common.fleetTotal")}
          value={String(data.fleetTotal)}
        />
        <Tile
          label={t("equipment.common.utilizationRate")}
          value={data.utilizationRate === null ? "—" : `${data.utilizationRate}%`}
          hint={t("equipment.common.utilizationHint")}
        />
        <Tile
          label={t("equipment.common.activeAssignments")}
          value={String(data.assignmentsActive)}
        />
        <Tile
          label={t("equipment.common.overdueAssignments")}
          value={String(data.assignmentsOverdue)}
        />
      </section>

      {/* --- тақсимот аз рӯи ҳолат --- */}
      <section className="stack" style={{ ...panelStyle, gap: 12 }} aria-label={t("equipment.common.byStatus")}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("equipment.common.byStatus")}</h2>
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
      </section>

      {/* --- корношоямӣ --- */}
      <section aria-label={t("equipment.downtimes.title")} className="bhe-grid">
        <Tile label={t("equipment.common.openDowntimes")} value={String(data.downtimeOpen)} />
        <Tile
          label={t("equipment.common.highOpenDowntimes")}
          value={String(data.downtimeOpenHigh)}
        />
        <Tile
          label={t("equipment.common.resolvedDowntimes")}
          value={String(data.downtimeResolved)}
        />
      </section>

      {/* --- хизматрасонӣ --- */}
      <section aria-label={t("equipment.maintenance.title")} className="bhe-grid">
        <Tile label={t("equipment.common.openMaintenance")} value={String(data.maintenanceOpen)} />
        <Tile label={t("equipment.common.overduePlans")} value={String(data.plansOverdue)} />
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
