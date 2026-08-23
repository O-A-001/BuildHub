"use client";

// Тафсилоти варақаи корвақт (Phase 8.6).
//
// * `generate-from-attendance` идемпотентист — сатрҳо аз ҳозирии давра, ҷамъҳо
//   аз нав аз тарафи СЕРВЕР;
// * гузаришҳо: submit -> approve/reject -> reopen -> lock;
// * варақаи `locked` тамоман танҳо-хонданист: ҳеҷ тугмаи амал render
//   намешавад ва банер онро ошкоро мефаҳмонад (422 `timesheet_already_locked`).

import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, Timesheet, TimesheetEntry } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WORKFORCE_TONES,
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforceMetric,
  WorkforceMetricGrid,
  WorkforcePageHeader,
  WorkforceStatusBadge,
  WorkforceTable,
  WorkforceVersionConflictDialog,
  controlStyle,
  isForbiddenError,
  isNotFoundError,
  useWorkforceError,
  useWorkforceMutation,
  useWorkforceQuery,
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../../features/workforce/operations";

const MANAGE = "workforce.manage_timesheets";
const APPROVE = "workforce.approve_timesheets";

type TimesheetAction = "generate" | "submit" | "approve" | "reject" | "reopen" | "lock";

const ACTION_LABEL_KEYS: Readonly<Record<TimesheetAction, string>> = {
  generate: "workforce.timesheets.generate",
  submit: "workforce.common.action.submit",
  approve: "workforce.common.action.approve",
  reject: "workforce.common.action.reject",
  reopen: "workforce.common.action.restore",
  lock: "workforce.common.action.block",
};

/** Кадом амалҳо дар кадом ҳолат имконпазиранд (матритсаи backend). */
function actionsFor(
  status: Timesheet["status"],
  hasPermission: (code: string) => boolean
): TimesheetAction[] {
  const canManage = hasPermission(MANAGE);
  const canApprove = hasPermission(APPROVE);
  switch (status) {
    case "draft":
    case "reopened":
      return canManage ? ["generate", "submit"] : [];
    case "submitted":
      return canApprove ? ["approve", "reject"] : [];
    case "approved":
      return [...(canApprove ? (["lock"] as TimesheetAction[]) : []), ...(canManage ? (["reopen"] as TimesheetAction[]) : [])];
    case "rejected":
      return canManage ? ["reopen"] : [];
    case "locked":
      return [];
    default:
      return [];
  }
}

/** Оё сатрҳо дар ин ҳолат таҳриршавандаанд? */
function entriesEditable(status: Timesheet["status"]): boolean {
  return status === "draft" || status === "reopened";
}

function TimesheetDetailContent({ timesheetId }: { timesheetId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const sheet = useWorkforceQuery<Timesheet>(
    () => client.workforce.timesheets.get(timesheetId),
    { deps: [timesheetId] }
  );

  const entries = useWorkforceQuery<Paginated<TimesheetEntry>>(
    () =>
      client.workforce.timesheetEntries.list({
        timesheet: timesheetId,
        page_size: 100,
        ordering: "date",
      }),
    { deps: [timesheetId], keepPreviousData: true }
  );

  // --- амалҳои гузариш --------------------------------------------------------
  const [action, setAction] = useState<TimesheetAction | null>(null);
  const [reason, setReason] = useState("");

  const transition = useWorkforceMutation(
    (current: Timesheet, chosen: TimesheetAction) => {
      const body = reason === "" ? {} : { reason };
      switch (chosen) {
        case "generate":
          return client.workforce.timesheets.generateFromAttendance(
            current.id,
            body,
            current.row_version
          );
        case "submit":
          return client.workforce.timesheets.submit(current.id, body, current.row_version);
        case "approve":
          return client.workforce.timesheets.approve(current.id, body, current.row_version);
        case "reject":
          return client.workforce.timesheets.reject(current.id, body, current.row_version);
        case "reopen":
          return client.workforce.timesheets.reopen(current.id, body, current.row_version);
        case "lock":
          return client.workforce.timesheets.lock(current.id, body, current.row_version);
      }
    },
    {
      onSuccess: (next, _current, chosen) => {
        sheet.setData(next);
        setAction(null);
        setReason("");
        if (chosen === "generate") entries.reload();
      },
    }
  );

  // --- сатри нав --------------------------------------------------------------
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryDate, setEntryDate] = useState("");
  const [entryProject, setEntryProject] = useState("");
  const [entryRegular, setEntryRegular] = useState("0");
  const [entryOvertime, setEntryOvertime] = useState("0");
  const [entryNotes, setEntryNotes] = useState("");

  const addEntry = useWorkforceMutation(
    () =>
      client.workforce.timesheetEntries.create({
        timesheet: timesheetId,
        date: entryDate,
        project: entryProject,
        regular_minutes: Number(entryRegular),
        overtime_minutes: Number(entryOvertime),
        ...(entryNotes === "" ? {} : { notes: entryNotes }),
      }),
    {
      onSuccess: () => {
        setEntryOpen(false);
        setEntryDate("");
        setEntryProject("");
        setEntryRegular("0");
        setEntryOvertime("0");
        setEntryNotes("");
        entries.reload();
        sheet.reload();
      },
    }
  );

  const removeEntry = useWorkforceMutation(
    (row: TimesheetEntry) => client.workforce.timesheetEntries.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        entries.reload();
        sheet.reload();
      },
    }
  );

  if (sheet.loading) {
    return <WorkforceLoadingState variant="panel" rows={4} />;
  }

  if (sheet.error !== null) {
    const variant = isNotFoundError(sheet.error)
      ? "notFound"
      : isForbiddenError(sheet.error)
        ? "forbidden"
        : "error";
    return (
      <WorkforceErrorState
        variant={variant}
        message={errors.message(sheet.error)}
        requestId={errors.requestId(sheet.error)}
        requiredPermission={errors.requiredPermission(sheet.error)}
        onRetry={variant === "error" ? sheet.reload : undefined}
      />
    );
  }

  const data = sheet.data;
  if (data === null) return null;

  const locked = data.status === "locked";
  const editable = entriesEditable(data.status);
  const available = actionsFor(data.status, hasPermission);
  const entryRows = entries.data?.results ?? [];

  const columns: ReadonlyArray<WorkforceColumn<TimesheetEntry>> = [
    { key: "date", header: t("workforce.common.field.date"), render: (row) => row.date },
    {
      key: "project",
      header: t("workforce.common.field.project"),
      // НОМи лоиҳа: `project_name` аз serializer меояд ва `select_related`
      // онро бе дархости иловагӣ медиҳад. UUID дар `title` мемонад.
      render: (row) => <span title={row.project}>{row.project_name}</span>,
    },
    {
      key: "source",
      header: t("workforce.common.field.type"),
      hideOnMobile: true,
      render: (row) => (
        <WorkforceStatusBadge
          code={row.source}
          namespace="workforce.entrySource"
          tone="info"
          withDot={false}
        />
      ),
    },
    {
      key: "regular",
      header: t("workforce.timesheets.regularMinutes"),
      numeric: true,
      render: (row) => `${row.regular_minutes}`,
    },
    {
      key: "overtime",
      header: t("workforce.timesheets.overtimeMinutes"),
      numeric: true,
      render: (row) => `${row.overtime_minutes}`,
    },
    {
      key: "notes",
      header: t("workforce.common.field.notes"),
      hideOnMobile: true,
      render: (row) => (row.notes === "" ? "—" : row.notes),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) =>
        editable && hasPermission(MANAGE) ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="danger"
            disabled={removeEntry.loading}
            onClick={() => {
              void removeEntry.mutate(row);
            }}
          >
            {t("workforce.common.action.delete")}
          </button>
        ) : null,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={`${t("workforce.timesheets.title")} — ${
          data.worker_display === "" ? data.worker_number : data.worker_display
        }`}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          {
            label: t("workforce.common.nav.timesheets"),
            href: workforceOperationsRoutes.timesheets,
          },
          { label: `${data.period_start} — ${data.period_end}` },
        ]}
        backHref={workforceOperationsRoutes.timesheets}
        badges={
          <WorkforceStatusBadge code={data.status} namespace="workforce.timesheetStatus" />
        }
        meta={<span>{`${t("workforce.timesheets.period")}: ${data.period_start} — ${data.period_end}`}</span>}
        actions={
          available.length > 0 ? (
            <>
              {available.map((code) => (
                <button
                  key={code}
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  onClick={() => {
                    transition.reset();
                    setReason("");
                    setAction(code);
                  }}
                >
                  {t(ACTION_LABEL_KEYS[code])}
                </button>
              ))}
            </>
          ) : undefined
        }
      />

      {locked ? (
        <p
          role="note"
          style={{
            margin: 0,
            padding: "10px 14px",
            borderRadius: 10,
            background: WORKFORCE_TONES.danger.background,
            color: WORKFORCE_TONES.danger.color,
            border: `1px solid ${WORKFORCE_TONES.danger.border}`,
            fontWeight: 600,
          }}
        >
          {t("workforce.timesheets.lockedHint")}
        </p>
      ) : null}

      <WorkforceMetricGrid>
        <WorkforceMetric
          label={t("workforce.timesheets.regularMinutes")}
          value={data.regular_minutes}
        />
        <WorkforceMetric
          label={t("workforce.timesheets.overtimeMinutes")}
          value={data.overtime_minutes}
        />
      </WorkforceMetricGrid>

      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.timesheetEntries.title")}</h2>
        {editable && hasPermission(MANAGE) ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="primary"
            onClick={() => {
              addEntry.reset();
              setEntryOpen(true);
            }}
          >
            {t("workforce.timesheetEntries.add")}
          </button>
        ) : null}
      </div>

      {entries.error !== null ? (
        <WorkforceErrorState
          compact
          message={errors.message(entries.error)}
          requestId={errors.requestId(entries.error)}
          onRetry={entries.reload}
        />
      ) : entryRows.length === 0 && !entries.loading ? (
        <WorkforceEmptyState compact hint={t("workforce.timesheets.generateHint")} />
      ) : (
        <WorkforceTable
          caption={t("workforce.timesheetEntries.title")}
          columns={columns}
          rows={entryRows}
          rowKey={(row) => row.id}
          loading={entries.loading}
        />
      )}

      {removeEntry.error !== null && !errors.isStale(removeEntry.error) ? (
        <WorkforceErrorState
          compact
          message={errors.message(removeEntry.error)}
          requestId={errors.requestId(removeEntry.error)}
        />
      ) : null}

      {/* --- диалоги амал ------------------------------------------------------- */}
      <WorkforceDialog
        open={action !== null && !errors.isStale(transition.error)}
        title={action === null ? "" : t(ACTION_LABEL_KEYS[action])}
        message={
          action === "generate"
            ? t("workforce.timesheets.generateHint")
            : action === "lock"
              ? t("workforce.timesheets.lockConfirm")
              : t("workforce.common.confirmTitle")
        }
        danger={action === "lock"}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={action === "reject" && reason.trim() === ""}
        onConfirm={() => {
          if (action !== null) void transition.mutate(data, action);
        }}
        onCancel={() => {
          setAction(null);
          transition.reset();
        }}
      >
        {action === "reject" || action === "reopen" || action === "lock" ? (
          <WorkforceField
            label={t("workforce.common.field.reason")}
            htmlFor="timesheet-action-reason"
            required={action === "reject"}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="timesheet-action-reason"
                rows={2}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </WorkforceField>
        ) : null}
      </WorkforceDialog>

      {/* --- диалоги сатри нав -------------------------------------------------- */}
      <WorkforceDialog
        open={entryOpen}
        title={t("workforce.timesheetEntries.add")}
        pending={addEntry.loading}
        error={addEntry.error === null ? null : errors.message(addEntry.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={entryDate === "" || entryProject.trim() === ""}
        onConfirm={() => {
          void addEntry.mutate();
        }}
        onCancel={() => {
          setEntryOpen(false);
          addEntry.reset();
        }}
      >
        <WorkforceField label={t("workforce.common.field.date")} htmlFor="entry-date" required>
          {({ describedBy, invalid }) => (
            <input
              id="entry-date"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={entryDate}
              onChange={(event) => setEntryDate(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.project")}
          htmlFor="entry-project"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="entry-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={entryProject}
              onChange={(event) => setEntryProject(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.timesheets.regularMinutes")}
          htmlFor="entry-regular"
        >
          {({ describedBy, invalid }) => (
            <input
              id="entry-regular"
              type="number"
              min={0}
              max={1440}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={entryRegular}
              onChange={(event) => setEntryRegular(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.timesheets.overtimeMinutes")}
          htmlFor="entry-overtime"
        >
          {({ describedBy, invalid }) => (
            <input
              id="entry-overtime"
              type="number"
              min={0}
              max={1440}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={entryOvertime}
              onChange={(event) => setEntryOvertime(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.notes")} htmlFor="entry-notes">
          {({ describedBy, invalid }) => (
            <textarea
              id="entry-notes"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={entryNotes}
              onChange={(event) => setEntryNotes(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={
          errors.isStale(transition.error)
            ? transition.error
            : errors.isStale(removeEntry.error)
              ? removeEntry.error
              : addEntry.error
        }
        onReload={() => {
          transition.reset();
          addEntry.reset();
          removeEntry.reset();
          setAction(null);
          sheet.reload();
          entries.reload();
        }}
        onDismiss={() => {
          transition.reset();
          addEntry.reset();
          removeEntry.reset();
        }}
      />
    </div>
  );
}

export default function WorkforceTimesheetDetailPage() {
  const params = useParams<{ timesheetId: string }>();
  const timesheetId = typeof params.timesheetId === "string" ? params.timesheetId : "";

  return (
    <WorkforceGuard code="workforce.view_timesheets">
      <TimesheetDetailContent timesheetId={timesheetId} />
    </WorkforceGuard>
  );
}
