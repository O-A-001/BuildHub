"use client";

// Тафсилоти сабти хизматрасонӣ бо давраи ҳаёт:
// planned -> schedule -> scheduled -> start -> in_progress -> complete;
// cancel аз ҳар ҳолати кушода.
//
// Тугмаҳо аз рӯи ҲОЛАТ + `warehouse.manage` намоён мешаванд, вале қарори
// ниҳоӣ дар сервер аст: 422-и гузариши манъшуда graceful нишон дода мешавад
// ва 409 `stale_version` диалоги ихтилофи версияро мекушояд.

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EQUIPMENT_PERMISSIONS,
  EquipmentDialog,
  EquipmentErrorState,
  EquipmentField,
  EquipmentGuard,
  EquipmentLoadingState,
  EquipmentPageHeader,
  EquipmentStatusBadge,
  EquipmentVersionConflictDialog,
  MAINTENANCE_ACTION_STATUSES,
  controlStyle,
  dateTimeText,
  equipmentColors,
  equipmentRoutes,
  toIsoOrNull,
  useEquipmentError,
  useEquipmentMutation,
  useMaintenanceRecord,
} from "../../../../features/equipment";

function useMaintenanceIdParam(): string {
  const params = useParams();
  const raw = params.maintenanceId;
  return typeof raw === "string" ? raw : "";
}

type OpenDialog = "schedule" | "complete" | "cancel" | null;

const buttonStyle = {
  padding: "8px 16px",
  borderRadius: 8,
  border: `1px solid ${equipmentColors.borderStrong}`,
  background: equipmentColors.surface,
  cursor: "pointer",
  fontWeight: 600,
} as const;

function MaintenanceDetailContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useEquipmentError();

  const recordId = useMaintenanceIdParam();
  const record = useMaintenanceRecord(recordId);

  const [open, setOpen] = useState<OpenDialog>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  const [cost, setCost] = useState("");
  const [performedBy, setPerformedBy] = useState("");
  const [notes, setNotes] = useState("");

  const canManage = hasPermission(EQUIPMENT_PERMISSIONS.manage);
  const row = record.data;
  const version = row?.row_version ?? 0;

  const close = () => setOpen(null);

  const afterSuccess = (updated: NonNullable<typeof row>) => {
    // Ҷавоби mutation худи сатр аст — бе дархости иловагӣ ба state менависем.
    record.setData(updated);
    close();
  };

  const schedule = useEquipmentMutation(
    () =>
      client.equipment.maintenanceRecords.schedule(
        recordId,
        { scheduled_at: toIsoOrNull(scheduledAt) ?? "" },
        version
      ),
    { onSuccess: afterSuccess }
  );

  const start = useEquipmentMutation(
    () => client.equipment.maintenanceRecords.start(recordId, version),
    { onSuccess: afterSuccess }
  );

  const complete = useEquipmentMutation(
    () =>
      client.equipment.maintenanceRecords.complete(
        recordId,
        {
          // Decimal ҳамчун САТР; майдони холӣ фиристода намешавад.
          cost: cost === "" ? null : cost,
          performed_by: performedBy,
          notes,
        },
        version
      ),
    { onSuccess: afterSuccess }
  );

  const cancel = useEquipmentMutation(
    () => client.equipment.maintenanceRecords.cancel(recordId, version),
    { onSuccess: afterSuccess }
  );

  if (record.error !== null) {
    return (
      <EquipmentErrorState
        variant={errors.isNotFound(record.error) ? "notFound" : "error"}
        message={errors.message(record.error)}
        requestId={errors.requestId(record.error)}
        onRetry={record.reload}
      />
    );
  }

  if (row === null) {
    return <EquipmentLoadingState rows={4} variant="panel" />;
  }

  const may = (action: keyof typeof MAINTENANCE_ACTION_STATUSES): boolean =>
    canManage && (MAINTENANCE_ACTION_STATUSES[action] as readonly string[]).includes(row.status);

  // Барои тугмаи `start` диалог лозим нест — амал бе майдон аст; хатои он
  // (агар 422 ояд) дар поёни саҳифа нишон дода мешавад.
  const inlineError = start.error !== null && !errors.isStale(start.error) ? start.error : null;

  const dialogError = (error: unknown): string | null =>
    error === null || errors.isStale(error) ? null : errors.message(error);

  const activeError = schedule.error ?? complete.error ?? cancel.error ?? start.error;

  const metaEntries: ReadonlyArray<{ label: string; value: string }> = [
    {
      label: t("equipment.maintenance.record.kind"),
      value: t(`${EQUIPMENT_NAMESPACES.maintenanceKind}.${row.kind}`),
    },
    { label: t("equipment.maintenance.record.scheduledAt"), value: dateTimeText(row.scheduled_at) },
    { label: t("equipment.maintenance.record.startedAt"), value: dateTimeText(row.started_at) },
    { label: t("equipment.maintenance.record.completedAt"), value: dateTimeText(row.completed_at) },
    { label: t("equipment.maintenance.record.cost"), value: row.cost ?? "—" },
    {
      label: t("equipment.maintenance.record.performedBy"),
      value: row.performed_by === "" ? "—" : row.performed_by,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.maintenance.title")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.maintenance.title"), href: equipmentRoutes.maintenance },
          { label: recordId.slice(0, 8) },
        ]}
        backHref={equipmentRoutes.maintenance}
        badges={
          <EquipmentStatusBadge
            code={row.status}
            namespace={EQUIPMENT_NAMESPACES.maintenanceStatus}
            withDot
          />
        }
        actions={
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {may("schedule") ? (
              <button
                type="button"
                className="bhe-focusable"
                style={buttonStyle}
                onClick={() => setOpen("schedule")}
              >
                {t("equipment.maintenance.action.schedule")}
              </button>
            ) : null}
            {may("start") ? (
              <button
                type="button"
                className="bhe-focusable"
                style={{
                  ...buttonStyle,
                  background: equipmentColors.accent,
                  borderColor: equipmentColors.accent,
                  color: "#fff",
                }}
                disabled={start.loading}
                onClick={() => void start.mutate()}
              >
                {t("equipment.maintenance.action.start")}
              </button>
            ) : null}
            {may("complete") ? (
              <button
                type="button"
                className="bhe-focusable"
                style={buttonStyle}
                onClick={() => setOpen("complete")}
              >
                {t("equipment.maintenance.action.complete")}
              </button>
            ) : null}
            {may("cancel") ? (
              <button
                type="button"
                className="bhe-focusable"
                style={buttonStyle}
                onClick={() => setOpen("cancel")}
              >
                {t("equipment.maintenance.action.cancel")}
              </button>
            ) : null}
          </div>
        }
        meta={
          <Link href={equipmentRoutes.item(row.equipment)} className="bhe-focusable">
            {`${t("equipment.assignments.field.equipment")}: ${row.equipment.slice(0, 8)}`}
          </Link>
        }
      />

      {inlineError !== null ? (
        <EquipmentErrorState
          compact
          variant={errors.isBusinessRule(inlineError) ? "businessRule" : "error"}
          message={errors.message(inlineError)}
          requestId={errors.requestId(inlineError)}
        />
      ) : null}

      <section aria-label={t("equipment.maintenance.recordsTitle")} className="bhe-grid">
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
            <p style={{ margin: 0, fontWeight: 600 }}>{entry.value}</p>
          </div>
        ))}
      </section>

      {row.notes !== "" ? (
        <section className="stack" style={{ gap: 4 }} aria-label={t("equipment.common.notes")}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{t("equipment.common.notes")}</h2>
          <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{row.notes}</p>
        </section>
      ) : null}

      {/* --- Таъини вақт --- */}
      <EquipmentDialog
        open={open === "schedule"}
        title={t("equipment.maintenance.action.schedule")}
        pending={schedule.loading}
        error={dialogError(schedule.error)}
        confirmDisabled={scheduledAt === ""}
        onConfirm={() => void schedule.mutate()}
        onCancel={() => {
          schedule.reset();
          close();
        }}
      >
        <EquipmentField
          label={t("equipment.maintenance.record.scheduledAt")}
          htmlFor="schedule-at"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="schedule-at"
              type="datetime-local"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
            />
          )}
        </EquipmentField>
      </EquipmentDialog>

      {/* --- Анҷом --- */}
      <EquipmentDialog
        open={open === "complete"}
        title={t("equipment.maintenance.action.complete")}
        pending={complete.loading}
        error={dialogError(complete.error)}
        onConfirm={() => void complete.mutate()}
        onCancel={() => {
          complete.reset();
          close();
        }}
      >
        <EquipmentField label={t("equipment.maintenance.record.cost")} htmlFor="complete-cost">
          {({ describedBy, invalid }) => (
            <input
              id="complete-cost"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={cost}
              onChange={(event) => setCost(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.maintenance.record.performedBy")}
          htmlFor="complete-performed-by"
        >
          {({ describedBy, invalid }) => (
            <input
              id="complete-performed-by"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={performedBy}
              onChange={(event) => setPerformedBy(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField label={t("equipment.common.notes")} htmlFor="complete-notes">
          {({ describedBy, invalid }) => (
            <textarea
              id="complete-notes"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </EquipmentField>
      </EquipmentDialog>

      {/* --- Бекор кардан --- */}
      <EquipmentDialog
        open={open === "cancel"}
        title={t("equipment.maintenance.action.cancel")}
        danger
        pending={cancel.loading}
        error={dialogError(cancel.error)}
        onConfirm={() => void cancel.mutate()}
        onCancel={() => {
          cancel.reset();
          close();
        }}
      />

      <EquipmentVersionConflictDialog
        error={activeError}
        onReload={() => {
          schedule.reset();
          start.reset();
          complete.reset();
          cancel.reset();
          close();
          record.reload();
        }}
        onDismiss={() => {
          schedule.reset();
          start.reset();
          complete.reset();
          cancel.reset();
        }}
      />
    </div>
  );
}

export default function MaintenanceRecordPage() {
  return (
    <EquipmentGuard>
      <MaintenanceDetailContent />
    </EquipmentGuard>
  );
}
