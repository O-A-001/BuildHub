"use client";

// Корношоямӣ: рӯйхат бо филтр, сабти нав ва амали resolve.
//
// Resolve `expected_version`-и сатрро мефиристад — пӯшидани дукарата аз ду
// танзимгар бо 409 ошкор мешавад ва диалоги ихтилофи версия мекушояд.

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  EQUIPMENT_DOWNTIME_SEVERITIES,
  EQUIPMENT_DOWNTIME_STATUSES,
  type EquipmentDowntime,
  type EquipmentDowntimeSeverity,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  DOWNTIME_ORDERING_OPTIONS,
  EQUIPMENT_NAMESPACES,
  EQUIPMENT_PERMISSIONS,
  EquipmentDialog,
  EquipmentEmptyState,
  EquipmentErrorState,
  EquipmentField,
  EquipmentFilters,
  EquipmentGuard,
  EquipmentPageHeader,
  EquipmentPagination,
  EquipmentStatusBadge,
  EquipmentTable,
  EquipmentVersionConflictDialog,
  controlStyle,
  dateTimeText,
  equipmentColors,
  equipmentRoutes,
  useDowntimeList,
  useEquipmentError,
  useEquipmentMutation,
  useEquipmentOptions,
  type EquipmentColumn,
} from "../../../features/equipment";

function DowntimeContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useEquipmentError();
  const list = useDowntimeList();

  // Рӯйхати таҷҳизот танҳо барои интихобкунандаи сабти нав ва номи сатрҳо.
  const items = useEquipmentOptions();

  const canManage = hasPermission(EQUIPMENT_PERMISSIONS.manage);

  const [createOpen, setCreateOpen] = useState(false);
  const [equipment, setEquipment] = useState("");
  const [reason, setReason] = useState("");
  const [severity, setSeverity] = useState<EquipmentDowntimeSeverity>("medium");

  /** Сатре, ки ҳоло resolve мешавад (барои версия ва диалог). */
  const [resolving, setResolving] = useState<EquipmentDowntime | null>(null);

  const create = useEquipmentMutation(
    () => client.equipment.downtimes.create({ equipment, reason, severity }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setReason("");
        list.reload();
      },
    }
  );

  const resolve = useEquipmentMutation(
    (row: EquipmentDowntime) =>
      client.equipment.downtimes.resolve(row.id, {}, row.row_version),
    {
      onSuccess: () => {
        setResolving(null);
        list.reload();
      },
    }
  );

  const equipmentLabel = (id: string): string => {
    const match = (items.data?.results ?? []).find((row) => row.id === id);
    return match === undefined ? id.slice(0, 8) : `${match.code} — ${match.name}`;
  };

  const columns: ReadonlyArray<EquipmentColumn<EquipmentDowntime>> = [
    {
      key: "equipment",
      header: t("equipment.assignments.field.equipment"),
      render: (row) => (
        <Link href={equipmentRoutes.item(row.equipment)} className="bhe-focusable">
          {equipmentLabel(row.equipment)}
        </Link>
      ),
    },
    {
      key: "reason",
      header: t("equipment.downtimes.field.reason"),
      render: (row) => row.reason,
    },
    {
      key: "severity",
      header: t("equipment.downtimes.field.severity"),
      render: (row) => t(`${EQUIPMENT_NAMESPACES.downtimeSeverity}.${row.severity}`),
    },
    {
      key: "started_at",
      header: t("equipment.downtimes.field.startedAt"),
      render: (row) => dateTimeText(row.started_at),
    },
    {
      key: "ended_at",
      header: t("equipment.downtimes.field.endedAt"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.ended_at),
    },
    {
      key: "status",
      header: t("equipment.downtimes.field.status"),
      render: (row) => (
        <EquipmentStatusBadge code={row.status} namespace={EQUIPMENT_NAMESPACES.downtimeStatus} />
      ),
    },
    {
      key: "actions",
      header: t("equipment.common.actions"),
      render: (row) =>
        canManage && row.status === "open" ? (
          <button
            type="button"
            className="bhe-focusable"
            style={{
              padding: "4px 12px",
              borderRadius: 8,
              border: `1px solid ${equipmentColors.borderStrong}`,
              background: equipmentColors.surface,
              cursor: "pointer",
              fontWeight: 600,
            }}
            disabled={resolve.loading}
            onClick={() => {
              setResolving(row);
              void resolve.mutate(row);
            }}
          >
            {t("equipment.downtimes.action.resolve")}
          </button>
        ) : (
          "—"
        ),
    },
  ];

  const resolveInlineError =
    resolve.error !== null && !errors.isStale(resolve.error) ? resolve.error : null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.downtimes.title")}
        subtitle={t("equipment.downtimes.subtitle")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title"), href: equipmentRoutes.list },
          { label: t("equipment.downtimes.title") },
        ]}
        actions={
          canManage ? (
            <button
              type="button"
              className="bhe-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: equipmentColors.accent,
                border: `1px solid ${equipmentColors.accent}`,
                color: "#fff",
                fontWeight: 600,
              }}
              onClick={() => setCreateOpen(true)}
            >
              {t("equipment.downtimes.createTitle")}
            </button>
          ) : null
        }
      />

      <EquipmentFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <EquipmentField
          label={t("equipment.downtimes.field.status")}
          htmlFor="downtime-status"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="downtime-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {EQUIPMENT_DOWNTIME_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.downtimeStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.downtimes.field.severity")}
          htmlFor="downtime-severity"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="downtime-severity"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.severity}
              onChange={(event) => list.setFilters({ severity: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {EQUIPMENT_DOWNTIME_SEVERITIES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.downtimeSeverity}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.common.sort")}
          htmlFor="downtime-ordering"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="downtime-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {DOWNTIME_ORDERING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>
      </EquipmentFilters>

      {resolveInlineError !== null ? (
        <EquipmentErrorState
          compact
          variant={errors.isBusinessRule(resolveInlineError) ? "businessRule" : "error"}
          message={errors.message(resolveInlineError)}
          requestId={errors.requestId(resolveInlineError)}
        />
      ) : null}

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
              : t("equipment.downtimes.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("equipment.common.noResultsHint")
              : t("equipment.downtimes.emptyHint")
          }
        />
      ) : (
        <EquipmentTable
          caption={t("equipment.downtimes.title")}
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

      {/* --- Сабти нав --- */}
      <EquipmentDialog
        open={createOpen}
        title={t("equipment.downtimes.createTitle")}
        pending={create.loading}
        error={
          create.error === null || errors.isStale(create.error)
            ? null
            : errors.message(create.error)
        }
        confirmDisabled={equipment === "" || reason === ""}
        onConfirm={() => void create.mutate()}
        onCancel={() => {
          create.reset();
          setCreateOpen(false);
        }}
      >
        <EquipmentField
          label={t("equipment.assignments.field.equipment")}
          htmlFor="downtime-equipment"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="downtime-equipment"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={equipment}
              onChange={(event) => setEquipment(event.target.value)}
            >
              <option value="">{t("equipment.common.none")}</option>
              {(items.data?.results ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {`${row.code} — ${row.name}`}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.downtimes.field.reason")}
          htmlFor="downtime-reason"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="downtime-reason"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.downtimes.field.severity")}
          htmlFor="downtime-new-severity"
        >
          {({ describedBy, invalid }) => (
            <select
              id="downtime-new-severity"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={severity}
              onChange={(event) =>
                setSeverity(event.target.value as EquipmentDowntimeSeverity)
              }
            >
              {EQUIPMENT_DOWNTIME_SEVERITIES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.downtimeSeverity}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>
      </EquipmentDialog>

      {/* 409 stale — resolve-и дукарата. */}
      <EquipmentVersionConflictDialog
        error={resolve.error}
        hint={resolving === null ? undefined : equipmentLabel(resolving.equipment)}
        onReload={() => {
          resolve.reset();
          setResolving(null);
          list.reload();
        }}
        onDismiss={() => resolve.reset()}
      />
    </div>
  );
}

export default function EquipmentDowntimePage() {
  return (
    <EquipmentGuard>
      <DowntimeContent />
    </EquipmentGuard>
  );
}
