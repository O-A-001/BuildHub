"use client";

// САҲИФАИ МАРКАЗӢ: ҳозирии имрӯз (Phase 8.5) — check-in/out аз браузер.
//
// Mobile-first: тугмаҳои калон (`bhwo-big-action`), ҷадвал дар экрани танг ба
// корт табдил меёбад. Такрори check-in 409 `attendance_already_checked_in`
// мегирад — паём ба забони корбар нишон дода мешавад, сабти дукарата ҳеҷ гоҳ
// пайдо намешавад. Check-out аз тарафи backend идемпотент аст.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  AttendanceRecord,
  AttendanceTodayResponse,
  DailyReportComparison,
  Paginated,
  Worker,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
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
  controlStyle,
  isConflictError,
  isForbiddenError,
  timeText,
  useWorkforceError,
  useWorkforceMutation,
  useWorkforceQuery,
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../../features/workforce/operations";

const MANAGE_ATTENDANCE = "workforce.manage_attendance";
const VIEW = "workforce.view";

function TodayContent() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canManage = hasPermission(MANAGE_ATTENDANCE);
  const canListWorkers = hasPermission(VIEW);

  const [project, setProject] = useState("");
  const [worker, setWorker] = useState("");

  // --- сабтҳои имрӯз ----------------------------------------------------------
  const today = useWorkforceQuery<AttendanceTodayResponse>(
    () => client.workforce.attendance.today(project === "" ? {} : { project }),
    { deps: [project], keepPreviousData: true }
  );

  // --- рӯйхати кормандон барои интихоб (агар иҷозат бошад) --------------------
  const workers = useWorkforceQuery<Paginated<Worker>>(
    () => client.workforce.workers.list({ page_size: 100 }),
    { enabled: canManage && canListWorkers, deps: [] }
  );
  const workerRows = workers.data?.results ?? [];

  // --- муқоиса бо ҳисоботи рӯзона (танҳо огоҳӣ) -------------------------------
  const comparison = useWorkforceQuery<DailyReportComparison | null>(
    () =>
      project === "" || today.data === null
        ? Promise.resolve(null)
        : client.workforce.attendance.dailyReportComparison({
            project,
            date: today.data.date,
          }),
    { enabled: project !== "" && today.data !== null, deps: [project, today.data?.date ?? ""] }
  );

  // --- check-in ---------------------------------------------------------------
  const checkIn = useWorkforceMutation(
    () =>
      client.workforce.attendance.checkIn({
        worker,
        project,
        source: "web",
      }),
    {
      onSuccess: () => {
        setWorker("");
        today.reload();
      },
    }
  );

  // --- check-out (аз сатри рӯйхат) --------------------------------------------
  const checkOut = useWorkforceMutation(
    (row: AttendanceRecord) =>
      client.workforce.attendance.checkOut({ worker: row.worker, project: row.project }),
    {
      onSuccess: () => {
        today.reload();
      },
    }
  );

  const rows = today.data?.results ?? [];
  const presentCount = rows.filter((row) => row.check_in !== null && row.check_out === null).length;
  const lateCount = rows.filter((row) => row.late_minutes > 0).length;
  const overtimeTotal = rows.reduce((sum, row) => sum + row.overtime_minutes, 0);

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
    {
      key: "check_in",
      header: t("workforce.attendance.checkIn"),
      render: (row) => timeText(row.check_in, locale),
    },
    {
      key: "check_out",
      header: t("workforce.attendance.checkOut"),
      render: (row) => {
        if (row.check_out !== null) return timeText(row.check_out, locale);
        if (row.check_in === null) return "—";
        if (!canManage) return t("workforce.attendance.notCheckedOut");
        return (
          <button
            type="button"
            className="bh-btn bhwo-big-action"
            data-variant="secondary"
            style={{ padding: "8px 16px" }}
            disabled={checkOut.loading}
            onClick={() => {
              void checkOut.mutate(row);
            }}
          >
            {t("workforce.common.action.checkOut")}
          </button>
        );
      },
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
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.attendance.today")}
        subtitle={t("workforce.attendance.todayHint")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          {
            label: t("workforce.common.nav.attendance"),
            href: workforceOperationsRoutes.attendance,
          },
          { label: t("workforce.attendance.today") },
        ]}
        backHref={workforceOperationsRoutes.attendance}
        backLabel={t("workforce.attendance.title")}
        meta={today.data === null ? undefined : <span>{today.data.date}</span>}
      />

      <div className="bhwo-grid-3">
        <WorkforceField
          label={t("workforce.common.field.project")}
          htmlFor="today-project"
          hint={t("workforce.attendance.selectProject")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="today-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={project}
              onChange={(event) => setProject(event.target.value)}
            />
          )}
        </WorkforceField>
      </div>

      {/* --- ҷамъбасти рӯз ------------------------------------------------------ */}
      <WorkforceMetricGrid>
        <WorkforceMetric label={t("workforce.presence.title")} value={presentCount} />
        <WorkforceMetric label={t("workforce.attendanceStatus.late")} value={lateCount} />
        <WorkforceMetric
          label={t("workforce.attendance.overtimeMinutes")}
          value={overtimeTotal}
        />
        {comparison.data !== null && comparison.data !== undefined ? (
          <WorkforceMetric
            label={t("workforce.attendance.comparisonTitle")}
            value={`${comparison.data.attendance} / ${comparison.data.reported}`}
            hint={`${t("workforce.attendance.difference")}: ${comparison.data.difference}`}
          />
        ) : null}
      </WorkforceMetricGrid>

      {/* --- check-in ----------------------------------------------------------- */}
      {canManage ? (
        <section
          aria-label={t("workforce.common.action.checkIn")}
          className="stack"
          style={{ gap: 10 }}
        >
          <div className="bhwo-grid-3">
            <WorkforceField
              label={t("workforce.common.field.worker")}
              htmlFor="today-worker"
              required
            >
              {({ describedBy, invalid }) =>
                canListWorkers && workerRows.length > 0 ? (
                  <select
                    id="today-worker"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={worker}
                    onChange={(event) => setWorker(event.target.value)}
                  >
                    <option value="">{t("workforce.common.notSet")}</option>
                    {workerRows.map((row) => (
                      <option key={row.id} value={row.id}>
                        {`${row.worker_number} — ${row.display_name}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="today-worker"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={worker}
                    onChange={(event) => setWorker(event.target.value)}
                  />
                )
              }
            </WorkforceField>
          </div>

          <button
            type="button"
            className="bh-btn bhwo-big-action"
            data-variant="primary"
            style={{ maxWidth: 420 }}
            disabled={checkIn.loading || worker.trim() === "" || project.trim() === ""}
            onClick={() => {
              void checkIn.mutate();
            }}
          >
            {t("workforce.common.action.checkIn")}
          </button>

          {checkIn.error !== null ? (
            <WorkforceErrorState
              compact
              variant={isConflictError(checkIn.error) ? "businessRule" : "error"}
              message={errors.message(checkIn.error)}
              requestId={errors.requestId(checkIn.error)}
            />
          ) : null}

          {checkOut.error !== null ? (
            <WorkforceErrorState
              compact
              message={errors.message(checkOut.error)}
              requestId={errors.requestId(checkOut.error)}
            />
          ) : null}
        </section>
      ) : null}

      {/* --- рӯйхати имрӯз ------------------------------------------------------ */}
      {today.loading && rows.length === 0 ? (
        <WorkforceLoadingState variant="panel" rows={4} />
      ) : today.error !== null ? (
        <WorkforceErrorState
          variant={isForbiddenError(today.error) ? "forbidden" : "error"}
          message={errors.message(today.error)}
          requestId={errors.requestId(today.error)}
          requiredPermission={errors.requiredPermission(today.error)}
          onRetry={isForbiddenError(today.error) ? undefined : today.reload}
        />
      ) : rows.length === 0 ? (
        <WorkforceEmptyState title={t("workforce.attendance.todayEmpty")} hint="" />
      ) : (
        <WorkforceTable
          caption={t("workforce.attendance.today")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          loading={today.loading}
        />
      )}
    </div>
  );
}

export default function WorkforceAttendanceTodayPage() {
  return (
    <WorkforceGuard code="workforce.view_attendance">
      <TodayContent />
    </WorkforceGuard>
  );
}
