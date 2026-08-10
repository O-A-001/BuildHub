"use client";

// Roster-и лоиҳа (Phase 8.4) — ҳайати ФАЪОЛи лоиҳа: таъиноти инфиродӣ +
// дастаҳо. Роҳи СОБИТи `projects/{id}/roster/`; ID-и лоиҳаи бегона 404
// мегирад (tenant isolation) — саҳифа онро ошкоро нишон медиҳад.

import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { ProjectRoster, TeamAssignment, WorkerAssignment } from "@buildhub/types";
import { useLocale } from "../../../../../locale";
import {
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforceMetric,
  WorkforceMetricGrid,
  WorkforcePageHeader,
  WorkforceStatusBadge,
  WorkforceTable,
  isForbiddenError,
  isNotFoundError,
  useWorkforceError,
  useWorkforceQuery,
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../../../features/workforce/operations";

function RosterContent({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useWorkforceError();

  const roster = useWorkforceQuery<ProjectRoster>(
    () => client.workforce.roster.get(projectId),
    { deps: [projectId] }
  );

  const workerColumns: ReadonlyArray<WorkforceColumn<WorkerAssignment>> = [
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
      key: "number",
      header: t("workforce.common.field.workerNumber"),
      hideOnMobile: true,
      render: (row) => row.worker_number,
    },
    {
      key: "trade",
      header: t("workforce.common.field.type"),
      hideOnMobile: true,
      render: (row) => (row.trade_code === null ? t("workforce.common.notSet") : row.trade_code),
    },
    {
      key: "allocation",
      header: t("workforce.assignments.allocation"),
      numeric: true,
      render: (row) =>
        row.allocation_percent === null
          ? t("workforce.assignments.allocationHourly")
          : `${row.allocation_percent}`,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.assignmentStatus" />
      ),
    },
  ];

  const teamColumns: ReadonlyArray<WorkforceColumn<TeamAssignment>> = [
    {
      key: "team",
      header: t("workforce.teams.singular"),
      render: (row) => `${row.team_code} — ${row.team_name}`,
    },
    {
      key: "members",
      header: t("workforce.teamAssignments.membersSnapshot"),
      numeric: true,
      render: (row) => `${row.members_snapshot.length}`,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.assignmentStatus" />
      ),
    },
  ];

  if (roster.loading) {
    return <WorkforceLoadingState variant="panel" rows={4} />;
  }

  if (roster.error !== null) {
    const variant = isNotFoundError(roster.error)
      ? "notFound"
      : isForbiddenError(roster.error)
        ? "forbidden"
        : "error";
    return (
      <WorkforceErrorState
        variant={variant}
        message={errors.message(roster.error)}
        requestId={errors.requestId(roster.error)}
        requiredPermission={errors.requiredPermission(roster.error)}
        onRetry={variant === "error" ? roster.reload : undefined}
      />
    );
  }

  const data = roster.data;
  if (data === null) return null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.roster.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          {
            label: t("workforce.common.nav.assignments"),
            href: workforceOperationsRoutes.assignments,
          },
          { label: t("workforce.roster.title") },
        ]}
        backHref={workforceOperationsRoutes.assignments}
        meta={<span title={data.project_id}>{`${t("workforce.common.field.project")}: ${data.project_id}`}</span>}
      />

      <WorkforceMetricGrid>
        <WorkforceMetric label={t("workforce.roster.workers")} value={data.workers.length} />
        <WorkforceMetric label={t("workforce.roster.teams")} value={data.teams.length} />
      </WorkforceMetricGrid>

      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.roster.workers")}</h2>
      {data.workers.length === 0 ? (
        <WorkforceEmptyState compact />
      ) : (
        <WorkforceTable
          caption={t("workforce.roster.workers")}
          columns={workerColumns}
          rows={data.workers}
          rowKey={(row) => row.id}
        />
      )}

      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.roster.teams")}</h2>
      {data.teams.length === 0 ? (
        <WorkforceEmptyState compact />
      ) : (
        <WorkforceTable
          caption={t("workforce.roster.teams")}
          columns={teamColumns}
          rows={data.teams}
          rowKey={(row) => row.id}
        />
      )}
    </div>
  );
}

export default function ProjectRosterPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = typeof params.projectId === "string" ? params.projectId : "";

  return (
    <WorkforceGuard>
      <RosterContent projectId={projectId} />
    </WorkforceGuard>
  );
}
