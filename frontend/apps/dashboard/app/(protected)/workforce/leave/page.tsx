"use client";

// Дархостҳои рухсатӣ (Phase 8.7) — рӯйхат + намоиши тақвимӣ + гузаришҳо.
//
// Танҳо дархостҳои ТАСДИҚШУДА бо ҳам overlap месанҷанд: 409 `leave_overlap`
// маҳз ҳангоми approve меояд ва паёми фаҳмо нишон дода мешавад.

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  LEAVE_STATUSES,
  type LeaveRequest,
  type LeaveStatus,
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
  panelStyle,
  useWorkforceError,
  useWorkforceList,
  useWorkforceMutation,
  workforceColors,
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../features/workforce/operations";

const MANAGE = "workforce.manage_leave";
const APPROVE = "workforce.approve_leave";

type LeaveAction = "submit" | "approve" | "reject" | "cancel";

const ACTION_LABEL_KEYS: Readonly<Record<LeaveAction, string>> = {
  submit: "workforce.common.action.submit",
  approve: "workforce.common.action.approve",
  reject: "workforce.common.action.reject",
  cancel: "workforce.common.action.cancelRequest",
};

function actionsFor(
  status: LeaveStatus,
  hasPermission: (code: string) => boolean
): LeaveAction[] {
  const canManage = hasPermission(MANAGE);
  const canApprove = hasPermission(APPROVE);
  switch (status) {
    case "draft":
      return canManage ? ["submit", "cancel"] : [];
    case "submitted":
      return [
        ...(canApprove ? (["approve", "reject"] as LeaveAction[]) : []),
        ...(canManage ? (["cancel"] as LeaveAction[]) : []),
      ];
    case "approved":
      return canManage ? ["cancel"] : [];
    default:
      return [];
  }
}

const INTL_LOCALES: Record<string, string> = { tg: "tg-TJ", ru: "ru-RU", en: "en-GB" };

function LeaveContent() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canManage = hasPermission(MANAGE);

  const [view, setView] = useState<"list" | "calendar">("list");

  const list = useWorkforceList<LeaveRequest, { status: string; worker: string }>({
    defaults: { status: "", worker: "" },
    fetch: (params) =>
      client.workforce.leaveRequests.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as LeaveStatus }),
        ...(params.worker === "" ? {} : { worker: params.worker }),
      }),
  });

  // --- гузариш ----------------------------------------------------------------
  const [target, setTarget] = useState<LeaveRequest | null>(null);
  const [action, setAction] = useState<LeaveAction | null>(null);
  const [reason, setReason] = useState("");

  const transition = useWorkforceMutation(
    (row: LeaveRequest, chosen: LeaveAction) =>
      client.workforce.leaveRequests[chosen](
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

  // --- тақвими моҳона (танҳо намоиш) ------------------------------------------
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const byDay = useMemo(() => {
    const map = new Map<number, LeaveRequest[]>();
    for (const row of list.items) {
      for (let day = 1; day <= daysInMonth; day += 1) {
        const iso = `${monthPrefix}-${String(day).padStart(2, "0")}`;
        if (row.start_date <= iso && iso <= row.end_date) {
          const bucket = map.get(day) ?? [];
          bucket.push(row);
          map.set(day, bucket);
        }
      }
    }
    return map;
  }, [list.items, daysInMonth, monthPrefix]);

  const intlLocale = INTL_LOCALES[locale] ?? "en-GB";
  const monthLabel = new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));

  const columns: ReadonlyArray<WorkforceColumn<LeaveRequest>> = [
    {
      key: "worker",
      header: t("workforce.common.field.worker"),
      render: (row) => (
        <span title={row.worker}>
          {row.worker_display === "" ? row.worker_number : row.worker_display}
        </span>
      ),
    },
    {
      key: "type",
      header: t("workforce.common.field.type"),
      render: (row) => row.leave_type_code,
    },
    {
      key: "period",
      header: t("workforce.timesheets.period"),
      render: (row) => `${row.start_date} — ${row.end_date}`,
    },
    {
      key: "partial",
      header: t("workforce.leaveRequests.partialDay"),
      hideOnMobile: true,
      render: (row) => (row.partial_day ? t("workforce.common.yes") : t("workforce.common.no")),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.leaveStatus" />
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
        title={t("workforce.leaveRequests.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.common.nav.leave") },
        ]}
        actions={
          <>
            <button
              type="button"
              className="bh-btn bhwo-toggle"
              data-variant="secondary"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              {t("workforce.leaveRequests.list")}
            </button>
            <button
              type="button"
              className="bh-btn bhwo-toggle"
              data-variant="secondary"
              aria-pressed={view === "calendar"}
              onClick={() => setView("calendar")}
            >
              {t("workforce.leaveRequests.calendar")}
            </button>
            {canManage ? (
              <Link href={workforceOperationsRoutes.leaveNew} className="bh-btn" data-variant="primary">
                {t("workforce.leaveRequests.new")}
              </Link>
            ) : null}
          </>
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="leave-status">
          {({ describedBy, invalid }) => (
            <select
              id="leave-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {LEAVE_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`workforce.leaveStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="leave-worker">
          {({ describedBy, invalid }) => (
            <input
              id="leave-worker"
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

      {view === "calendar" ? (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => {
                if (month === 0) {
                  setYear(year - 1);
                  setMonth(11);
                } else {
                  setMonth(month - 1);
                }
              }}
            >
              {t("workforce.common.previous")}
            </button>
            <span style={{ fontWeight: 700 }} aria-live="polite">
              {monthLabel}
            </span>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => {
                if (month === 11) {
                  setYear(year + 1);
                  setMonth(0);
                } else {
                  setMonth(month + 1);
                }
              }}
            >
              {t("workforce.common.next")}
            </button>
          </div>

          <div className="bhwo-calendar" role="grid" aria-label={monthLabel}>
            {Array.from({ length: daysInMonth }, (_unused, index) => {
              const day = index + 1;
              const dayRows = byDay.get(day) ?? [];
              return (
                <div
                  key={day}
                  role="gridcell"
                  style={{
                    ...panelStyle,
                    padding: 6,
                    minHeight: 56,
                    display: "grid",
                    gap: 4,
                    alignContent: "start",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{day}</span>
                  {dayRows.slice(0, 2).map((row) => (
                    <WorkforceStatusBadge
                      key={row.id}
                      code={row.status}
                      namespace="workforce.leaveStatus"
                      withDot={false}
                      title={`${row.worker_display} · ${row.leave_type_code}`}
                      style={{ fontSize: 10, padding: "1px 6px" }}
                    />
                  ))}
                  {dayRows.length > 2 ? (
                    <span className="muted" style={{ fontSize: 10 }}>
                      {`+${dayRows.length - 2}`}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>

          <p className="muted" style={{ margin: 0, fontSize: 12, color: workforceColors.textMuted }}>
            {t("workforce.leaveTypes.quotaHint")}
          </p>
        </div>
      ) : list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          action={
            canManage ? (
              <Link href={workforceOperationsRoutes.leaveNew} className="bh-btn" data-variant="primary">
                {t("workforce.leaveRequests.new")}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <WorkforceTable
          caption={t("workforce.leaveRequests.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      {view === "list" ? (
        <WorkforcePagination
          page={list.page}
          pageCount={list.pageCount}
          count={list.count}
          pageSize={list.pageSize}
          onPage={list.setPage}
          disabled={list.loading}
        />
      ) : null}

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
          htmlFor="leave-action-reason"
          required={action === "reject"}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="leave-action-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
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

export default function WorkforceLeavePage() {
  return (
    <WorkforceGuard>
      <LeaveContent />
    </WorkforceGuard>
  );
}
