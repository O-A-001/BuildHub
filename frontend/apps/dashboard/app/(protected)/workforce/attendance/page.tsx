"use client";

// Ҳозирӣ (Phase 8.5) — реестри сабтҳо.
//
// *** САБТ ТАНҲО-ХОНДАНӢ АСТ ***
// Сабт танҳо аз check-in/out пайдо мешавад ва танҳо тавассути action-и
// `correct` (иҷозати ҶУДОи `workforce.correct_attendance`, сабаби ҲАТМӢ)
// тағйир меёбад — далели пардохт қалбакӣ намешавад. Таърихи ислоҳҳо барои
// ҳар сабт дида мешавад.

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  ATTENDANCE_CORRECTABLE_FIELDS,
  ATTENDANCE_STATUSES,
  type AttendanceCorrectableField,
  type AttendanceCorrection,
  type AttendanceRecord,
  type AttendanceStatus,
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
  dateTimeText,
  isForbiddenError,
  timeText,
  useWorkforceError,
  useWorkforceList,
  useWorkforceMutation,
  useWorkforceQuery,
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../features/workforce/operations";

const CORRECT_ATTENDANCE = "workforce.correct_attendance";

/** Калиди i18n барои ҳар майдони ислоҳшаванда. */
const CORRECTABLE_FIELD_LABEL_KEYS: Readonly<
  Record<AttendanceCorrectableField, string>
> = {
  break_minutes: "workforce.attendance.breakMinutes",
  check_in: "workforce.attendance.checkIn",
  check_out: "workforce.attendance.checkOut",
  early_leave_minutes: "workforce.attendance.earlyLeaveMinutes",
  late_minutes: "workforce.attendance.lateMinutes",
  overtime_minutes: "workforce.attendance.overtimeMinutes",
  source: "workforce.common.field.type",
  status: "workforce.common.field.status",
  worked_minutes: "workforce.attendance.workedMinutes",
};

const MINUTE_FIELDS: ReadonlySet<AttendanceCorrectableField> = new Set([
  "break_minutes",
  "early_leave_minutes",
  "late_minutes",
  "overtime_minutes",
  "worked_minutes",
]);

function AttendanceContent() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canCorrect = hasPermission(CORRECT_ATTENDANCE);

  const list = useWorkforceList<AttendanceRecord, {
    status: string;
    project: string;
    worker: string;
    date: string;
  }>({
    defaults: { status: "", project: "", worker: "", date: "" },
    fetch: (params) =>
      client.workforce.attendanceRecords.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as AttendanceStatus }),
        ...(params.project === "" ? {} : { project: params.project }),
        ...(params.worker === "" ? {} : { worker: params.worker }),
        ...(params.date === "" ? {} : { date: params.date }),
      }),
  });

  // --- диалоги ислоҳ ----------------------------------------------------------
  const [target, setTarget] = useState<AttendanceRecord | null>(null);
  const [field, setField] = useState<AttendanceCorrectableField>("check_out");
  const [newValue, setNewValue] = useState("");
  const [reason, setReason] = useState("");

  const correct = useWorkforceMutation(
    (row: AttendanceRecord) =>
      client.workforce.attendanceRecords.correct(
        row.id,
        {
          field,
          new_value: MINUTE_FIELDS.has(field) ? Number(newValue) : newValue,
          reason,
        },
        row.row_version
      ),
    {
      onSuccess: (next) => {
        list.setItems(list.items.map((item) => (item.id === next.id ? next : item)));
        setTarget(null);
        setNewValue("");
        setReason("");
      },
    }
  );

  // --- таърихи ислоҳҳо --------------------------------------------------------
  const [historyFor, setHistoryFor] = useState<AttendanceRecord | null>(null);
  const history = useWorkforceQuery<AttendanceCorrection[]>(
    () =>
      historyFor === null
        ? Promise.resolve([])
        : client.workforce.attendanceRecords.corrections(historyFor.id),
    { enabled: historyFor !== null, deps: [historyFor?.id ?? ""] }
  );

  const columns: ReadonlyArray<WorkforceColumn<AttendanceRecord>> = [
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
      key: "check_in",
      header: t("workforce.attendance.checkIn"),
      render: (row) => timeText(row.check_in, locale),
    },
    {
      key: "check_out",
      header: t("workforce.attendance.checkOut"),
      render: (row) =>
        row.check_out === null && row.check_in !== null
          ? t("workforce.attendance.notCheckedOut")
          : timeText(row.check_out, locale),
    },
    {
      key: "worked",
      header: t("workforce.attendance.workedMinutes"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => `${row.worked_minutes}`,
    },
    {
      key: "late",
      header: t("workforce.attendance.lateMinutes"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => `${row.late_minutes}`,
    },
    {
      key: "overtime",
      header: t("workforce.attendance.overtimeMinutes"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => `${row.overtime_minutes}`,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.attendanceStatus" />
      ),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => (
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {canCorrect ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => {
                correct.reset();
                setField("check_out");
                setNewValue("");
                setReason("");
                setTarget(row);
              }}
            >
              {t("workforce.common.action.correct")}
            </button>
          ) : null}
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="sm"
            onClick={() => setHistoryFor(row)}
          >
            {t("workforce.corrections.title")}
          </button>
        </span>
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.attendance.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.common.nav.attendance") },
        ]}
        actions={
          <>
            <Link href={workforceOperationsRoutes.attendanceToday} className="bh-btn" data-variant="primary">
              {t("workforce.attendance.today")}
            </Link>
            <Link href={workforceOperationsRoutes.attendanceCalendar} className="bh-btn" data-variant="secondary">
              {t("workforce.attendance.calendar")}
            </Link>
          </>
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="attendance-status">
          {({ describedBy, invalid }) => (
            <select
              id="attendance-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {ATTENDANCE_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`workforce.attendanceStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.project")} htmlFor="attendance-project">
          {({ describedBy, invalid }) => (
            <input
              id="attendance-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            />
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="attendance-worker">
          {({ describedBy, invalid }) => (
            <input
              id="attendance-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.worker}
              onChange={(event) => list.setFilters({ worker: event.target.value })}
            />
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.date")} htmlFor="attendance-date">
          {({ describedBy, invalid }) => (
            <input
              id="attendance-date"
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
          caption={t("workforce.attendance.title")}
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

      {/* --- диалоги ислоҳ ----------------------------------------------------- */}
      <WorkforceDialog
        open={target !== null && !errors.isStale(correct.error)}
        title={t("workforce.common.action.correct")}
        message={t("workforce.corrections.reasonRequired")}
        pending={correct.loading}
        error={
          correct.error === null || errors.isStale(correct.error)
            ? null
            : errors.message(correct.error)
        }
        confirmDisabled={reason.trim() === "" || newValue.trim() === ""}
        onConfirm={() => {
          if (target !== null) void correct.mutate(target);
        }}
        onCancel={() => {
          setTarget(null);
          correct.reset();
        }}
      >
        <WorkforceField
          label={t("workforce.corrections.field")}
          htmlFor="correction-field"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="correction-field"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={field}
              onChange={(event) => {
                setField(event.target.value as AttendanceCorrectableField);
                setNewValue("");
              }}
            >
              {ATTENDANCE_CORRECTABLE_FIELDS.map((code) => (
                <option key={code} value={code}>
                  {t(CORRECTABLE_FIELD_LABEL_KEYS[code])}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.corrections.newValue")}
          htmlFor="correction-value"
          required
        >
          {({ describedBy, invalid }) =>
            field === "check_in" || field === "check_out" ? (
              <input
                id="correction-value"
                type="datetime-local"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
              />
            ) : field === "status" ? (
              <select
                id="correction-value"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
              >
                <option value="">{t("workforce.common.notSet")}</option>
                {ATTENDANCE_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {t(`workforce.attendanceStatus.${code}`)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="correction-value"
                type={MINUTE_FIELDS.has(field) ? "number" : "text"}
                min={0}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
              />
            )
          }
        </WorkforceField>

        <WorkforceField
          label={t("workforce.common.field.reason")}
          htmlFor="correction-reason"
          hint={t("workforce.corrections.reasonRequired")}
          required
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="correction-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      {/* --- таърихи ислоҳҳо ---------------------------------------------------- */}
      <WorkforceDialog
        open={historyFor !== null}
        title={t("workforce.corrections.title")}
        pending={false}
        onCancel={() => setHistoryFor(null)}
      >
        {history.loading ? (
          <p className="muted" role="status" style={{ margin: 0 }}>
            {t("workforce.common.loading")}
          </p>
        ) : history.error !== null ? (
          <p role="alert" className="error" style={{ margin: 0 }}>
            {errors.message(history.error)}
          </p>
        ) : (history.data ?? []).length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("workforce.common.empty")}
          </p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
            {(history.data ?? []).map((row) => (
              <li key={row.id}>
                {`${dateTimeText(row.created_at, locale)} · ${row.field}: ${row.old_value} → ${row.new_value} (${row.reason})`}
              </li>
            ))}
          </ul>
        )}
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={correct.error}
        onReload={() => {
          correct.reset();
          setTarget(null);
          list.reload();
        }}
        onDismiss={correct.reset}
      />
    </div>
  );
}

export default function WorkforceAttendancePage() {
  return (
    <WorkforceGuard code="workforce.view_attendance">
      <AttendanceContent />
    </WorkforceGuard>
  );
}
