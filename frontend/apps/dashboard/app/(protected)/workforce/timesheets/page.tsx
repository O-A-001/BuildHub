"use client";

// Варақаҳои корвақт (Phase 8.6) — рӯйхат + сохтани варақаи нав.
//
// Давраи ҳамдигарафтода 409 `timesheet_overlap` мегирад — паём ба забони
// корбар нишон дода мешавад. Ҷамъҳои варақа кэши деривативии СЕРВЕР аст.

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  TIMESHEET_STATUSES,
  type Timesheet,
  type TimesheetStatus,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceStatusBadge,
  WorkforceTable,
  controlStyle,
  isForbiddenError,
  useWorkforceError,
  useWorkforceList,
  useWorkforceMutation,
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../features/workforce/operations";

const MANAGE_TIMESHEETS = "workforce.manage_timesheets";

function TimesheetsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canManage = hasPermission(MANAGE_TIMESHEETS);

  const list = useWorkforceList<Timesheet, { status: string; worker: string }>({
    defaults: { status: "", worker: "" },
    fetch: (params) =>
      client.workforce.timesheets.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as TimesheetStatus }),
        ...(params.worker === "" ? {} : { worker: params.worker }),
      }),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [newWorker, setNewWorker] = useState("");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");

  const create = useWorkforceMutation(
    () =>
      client.workforce.timesheets.create({
        worker: newWorker,
        period_start: newStart,
        period_end: newEnd,
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setNewWorker("");
        setNewStart("");
        setNewEnd("");
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<WorkforceColumn<Timesheet>> = [
    {
      key: "worker",
      header: t("workforce.common.field.worker"),
      render: (row) => (
        <Link
          href={workforceOperationsRoutes.timesheet(row.id)}
          className="bhwo-focusable"
          title={row.worker}
        >
          {row.worker_display === "" ? row.worker_number : row.worker_display}
        </Link>
      ),
    },
    {
      key: "period",
      header: t("workforce.timesheets.period"),
      render: (row) => `${row.period_start} — ${row.period_end}`,
    },
    {
      key: "regular",
      header: t("workforce.timesheets.regularMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => `${row.regular_minutes}`,
    },
    {
      key: "overtime",
      header: t("workforce.timesheets.overtimeMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => `${row.overtime_minutes}`,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.timesheetStatus" />
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.timesheets.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.common.nav.timesheets") },
        ]}
        actions={
          canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              {t("workforce.timesheets.new")}
            </button>
          ) : undefined
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="timesheet-status">
          {({ describedBy, invalid }) => (
            <select
              id="timesheet-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {TIMESHEET_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`workforce.timesheetStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="timesheet-worker">
          {({ describedBy, invalid }) => (
            <input
              id="timesheet-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.worker}
              onChange={(event) => list.setFilters({ worker: event.target.value })}
            />
          )}
        </WorkforceField>
      </WorkforceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <WorkforceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} />
      ) : (
        <WorkforceTable
          caption={t("workforce.timesheets.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />

      <WorkforceDialog
        open={createOpen}
        title={t("workforce.timesheets.new")}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={newWorker.trim() === "" || newStart === "" || newEnd === ""}
        onConfirm={() => {
          void create.mutate();
        }}
        onCancel={() => {
          setCreateOpen(false);
          create.reset();
        }}
      >
        <WorkforceField
          label={t("workforce.common.field.worker")}
          htmlFor="new-timesheet-worker"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-timesheet-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newWorker}
              onChange={(event) => setNewWorker(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.startDate")}
          htmlFor="new-timesheet-start"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-timesheet-start"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newStart}
              onChange={(event) => setNewStart(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.endDate")}
          htmlFor="new-timesheet-end"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-timesheet-end"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newEnd}
              onChange={(event) => setNewEnd(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>
    </div>
  );
}

export default function WorkforceTimesheetsPage() {
  return (
    <WorkforceGuard code="workforce.view_timesheets">
      <TimesheetsContent />
    </WorkforceGuard>
  );
}
