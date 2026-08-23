"use client";

// Дархостҳои изофакорӣ (Phase 8.6) — рӯйхат + сохтан + гузаришҳо.
//
// Таҳрир танҳо дар draft (422 `overtime_invalid`); submit/cancel —
// `manage_timesheets`, approve/reject — иҷозати ҶУДОи `approve_timesheets`.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  OVERTIME_STATUSES,
  type OvertimeRequest,
  type OvertimeStatus,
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
  WorkforceVersionConflictDialog,
  controlStyle,
  isForbiddenError,
  useWorkforceError,
  useWorkforceList,
  useWorkforceMutation,
  type WorkforceColumn,
} from "../../../features/workforce/operations";

const MANAGE = "workforce.manage_timesheets";
const APPROVE = "workforce.approve_timesheets";

type OvertimeAction = "submit" | "approve" | "reject" | "cancel";

const ACTION_LABEL_KEYS: Readonly<Record<OvertimeAction, string>> = {
  submit: "workforce.common.action.submit",
  approve: "workforce.common.action.approve",
  reject: "workforce.common.action.reject",
  cancel: "workforce.common.action.cancelRequest",
};

function actionsFor(
  status: OvertimeStatus,
  hasPermission: (code: string) => boolean
): OvertimeAction[] {
  const canManage = hasPermission(MANAGE);
  const canApprove = hasPermission(APPROVE);
  switch (status) {
    case "draft":
      return canManage ? ["submit", "cancel"] : [];
    case "submitted":
      return [
        ...(canApprove ? (["approve", "reject"] as OvertimeAction[]) : []),
        ...(canManage ? (["cancel"] as OvertimeAction[]) : []),
      ];
    default:
      return [];
  }
}

function OvertimeContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canManage = hasPermission(MANAGE);

  const list = useWorkforceList<OvertimeRequest, {
    status: string;
    worker: string;
    date: string;
  }>({
    defaults: { status: "", worker: "", date: "" },
    fetch: (params) =>
      client.workforce.overtimeRequests.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as OvertimeStatus }),
        ...(params.worker === "" ? {} : { worker: params.worker }),
        ...(params.date === "" ? {} : { date: params.date }),
      }),
  });

  // --- гузариш ----------------------------------------------------------------
  const [target, setTarget] = useState<OvertimeRequest | null>(null);
  const [action, setAction] = useState<OvertimeAction | null>(null);
  const [reason, setReason] = useState("");

  const transition = useWorkforceMutation(
    (row: OvertimeRequest, chosen: OvertimeAction) =>
      client.workforce.overtimeRequests[chosen](
        row.id,
        reason === "" ? {} : { reason },
        row.row_version
      ),
    {
      onSuccess: (next) => {
        list.setItems(list.items.map((item) => (item.id === next.id ? next : item)));
        setTarget(null);
        setAction(null);
        setReason("");
      },
    }
  );

  // --- сохтан -----------------------------------------------------------------
  const [createOpen, setCreateOpen] = useState(false);
  const [newWorker, setNewWorker] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newMinutes, setNewMinutes] = useState("");
  const [newReason, setNewReason] = useState("");

  const create = useWorkforceMutation(
    () =>
      client.workforce.overtimeRequests.create({
        worker: newWorker,
        date: newDate,
        minutes: Number(newMinutes),
        ...(newReason === "" ? {} : { reason: newReason }),
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setNewWorker("");
        setNewDate("");
        setNewMinutes("");
        setNewReason("");
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<WorkforceColumn<OvertimeRequest>> = [
    {
      key: "worker",
      header: t("workforce.common.field.worker"),
      render: (row) => (
        <span title={row.worker}>
          {row.worker_display === "" ? row.worker_number : row.worker_display}
        </span>
      ),
    },
    { key: "date", header: t("workforce.common.field.date"), render: (row) => row.date },
    {
      key: "minutes",
      header: t("workforce.overtime.minutes"),
      numeric: true,
      render: (row) => `${row.minutes}`,
    },
    {
      key: "reason",
      header: t("workforce.common.field.reason"),
      hideOnMobile: true,
      render: (row) => (row.reason === "" ? "—" : row.reason),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.overtimeStatus" />
      ),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => {
        const actions = actionsFor(row.status, hasPermission);
        if (actions.length === 0) return null;
        return (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {actions.map((chosen) => (
              <button
                key={chosen}
                type="button"
                className="bh-btn"
                data-variant="ghost"
                data-size="sm"
                onClick={() => {
                  transition.reset();
                  setReason("");
                  setTarget(row);
                  setAction(chosen);
                }}
              >
                {t(ACTION_LABEL_KEYS[chosen])}
              </button>
            ))}
          </span>
        );
      },
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.overtime.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.overtime.title") },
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
              {t("workforce.overtime.new")}
            </button>
          ) : undefined
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="overtime-status">
          {({ describedBy, invalid }) => (
            <select
              id="overtime-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {OVERTIME_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`workforce.overtimeStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="overtime-worker">
          {({ describedBy, invalid }) => (
            <input
              id="overtime-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.worker}
              onChange={(event) => list.setFilters({ worker: event.target.value })}
            />
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.date")} htmlFor="overtime-date">
          {({ describedBy, invalid }) => (
            <input
              id="overtime-date"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.date}
              onChange={(event) => list.setFilters({ date: event.target.value })}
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
          caption={t("workforce.overtime.title")}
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

      {/* --- диалоги гузариш ---------------------------------------------------- */}
      <WorkforceDialog
        open={target !== null && action !== null && !errors.isStale(transition.error)}
        title={action === null ? "" : t(ACTION_LABEL_KEYS[action])}
        message={t("workforce.common.confirmTitle")}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={action === "reject" && reason.trim() === ""}
        onConfirm={() => {
          if (target !== null && action !== null) void transition.mutate(target, action);
        }}
        onCancel={() => {
          setTarget(null);
          setAction(null);
          transition.reset();
        }}
      >
        <WorkforceField
          label={t("workforce.common.field.reason")}
          htmlFor="overtime-action-reason"
          required={action === "reject"}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="overtime-action-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      {/* --- диалоги сохтан ----------------------------------------------------- */}
      <WorkforceDialog
        open={createOpen}
        title={t("workforce.overtime.new")}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={
          newWorker.trim() === "" || newDate === "" || newMinutes.trim() === ""
        }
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
          htmlFor="new-overtime-worker"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-overtime-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newWorker}
              onChange={(event) => setNewWorker(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.date")}
          htmlFor="new-overtime-date"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-overtime-date"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newDate}
              onChange={(event) => setNewDate(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.overtime.minutes")}
          htmlFor="new-overtime-minutes"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-overtime-minutes"
              type="number"
              min={1}
              max={1440}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newMinutes}
              onChange={(event) => setNewMinutes(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.reason")} htmlFor="new-overtime-reason">
          {({ describedBy, invalid }) => (
            <textarea
              id="new-overtime-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newReason}
              onChange={(event) => setNewReason(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={transition.error}
        onReload={() => {
          transition.reset();
          setTarget(null);
          setAction(null);
          list.reload();
        }}
        onDismiss={transition.reset}
      />
    </div>
  );
}

export default function WorkforceOvertimePage() {
  return (
    <WorkforceGuard code="workforce.view_timesheets">
      <OvertimeContent />
    </WorkforceGuard>
  );
}
