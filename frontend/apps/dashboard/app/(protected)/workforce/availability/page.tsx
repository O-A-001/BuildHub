"use client";

// Дастрасии кормандон (Phase 8.7) — роҳи СОБИТи `availability/`.
//
// Шаш ҳолати серверӣ бо ҳамин афзалият: suspended > unavailable > on_leave >
// certification_block > assigned > available. UI ҳеҷ чизро аз нав ҳисоб
// НАМЕКУНАД — танҳо ҳолат ва тафсилоти серверро нишон медиҳад.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { WorkerAvailabilityResponse, WorkerAvailabilityRow } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforcePageHeader,
  WorkforceStatusBadge,
  WorkforceTable,
  controlStyle,
  isForbiddenError,
  useWorkforceError,
  useWorkforceQuery,
  type WorkforceColumn,
} from "../../../features/workforce/operations";

function AvailabilityContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useWorkforceError();

  const [date, setDate] = useState("");
  const [worker, setWorker] = useState("");

  const availability = useWorkforceQuery<WorkerAvailabilityResponse>(
    () =>
      client.workforce.availability.get({
        ...(date === "" ? {} : { date }),
        ...(worker === "" ? {} : { worker }),
      }),
    { deps: [date, worker], keepPreviousData: true }
  );

  const rows = availability.data?.results ?? [];

  /** Тафсилоти ҳолат — сатри омодаи хониш аз майдонҳои сервер. */
  const detailsText = (row: WorkerAvailabilityRow): string => {
    const parts: string[] = [];
    if (row.details.worker_status !== undefined) {
      parts.push(
        `${t("workforce.common.field.status")}: ${t(
          `workforce.workerStatus.${row.details.worker_status}`
        )}`
      );
    }
    if (row.details.missing !== undefined && row.details.missing.length > 0) {
      parts.push(
        `${t("workforce.availability.detailsMissing")}: ${row.details.missing.join(", ")}`
      );
    }
    if (row.details.assignments !== undefined && row.details.assignments.length > 0) {
      parts.push(
        `${t("workforce.availability.detailsAssignments")}: ${row.details.assignments.length}`
      );
    }
    return parts.join(" · ");
  };

  const columns: ReadonlyArray<WorkforceColumn<WorkerAvailabilityRow>> = [
    {
      key: "worker",
      header: t("workforce.common.field.workerNumber"),
      render: (row) => <span title={row.worker_id}>{row.worker_number}</span>,
    },
    { key: "date", header: t("workforce.common.field.date"), render: (row) => row.date },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.availabilityStatus" />
      ),
    },
    {
      key: "details",
      header: t("workforce.common.field.notes"),
      hideOnMobile: true,
      render: (row) => {
        const text = detailsText(row);
        return text === "" ? "—" : text;
      },
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.availability.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.availability.title") },
        ]}
        meta={
          availability.data === null ? undefined : (
            <span>{`${t("workforce.availability.forDate")}: ${availability.data.date}`}</span>
          )
        }
      />

      <div className="bhwo-grid-3">
        <WorkforceField label={t("workforce.common.field.date")} htmlFor="availability-date">
          {({ describedBy, invalid }) => (
            <input
              id="availability-date"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="availability-worker">
          {({ describedBy, invalid }) => (
            <input
              id="availability-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={worker}
              onChange={(event) => setWorker(event.target.value)}
            />
          )}
        </WorkforceField>
      </div>

      {availability.loading && rows.length === 0 ? (
        <WorkforceLoadingState variant="panel" rows={4} />
      ) : availability.error !== null ? (
        <WorkforceErrorState
          variant={isForbiddenError(availability.error) ? "forbidden" : "error"}
          message={errors.message(availability.error)}
          requestId={errors.requestId(availability.error)}
          requiredPermission={errors.requiredPermission(availability.error)}
          onRetry={isForbiddenError(availability.error) ? undefined : availability.reload}
        />
      ) : rows.length === 0 ? (
        <WorkforceEmptyState />
      ) : (
        <WorkforceTable
          caption={t("workforce.availability.title")}
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.worker_id}-${row.date}`}
          loading={availability.loading}
        />
      )}
    </div>
  );
}

export default function WorkforceAvailabilityPage() {
  return (
    <WorkforceGuard>
      <AvailabilityContent />
    </WorkforceGuard>
  );
}
