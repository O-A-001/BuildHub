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

/**
 * Номи лоиҳа барои сарлавҳа.
 *
 * *** ЧАРО НА `project_id` ***
 * Сарлавҳа UUID-и ПУРРА нишон медод (`a3f1c8e2-...-9b71`) — 36 аломат, ки на
 * хонда мешавад ва на дар 390px ҷо мегирад. Ин ҳамон қоидаеро мешикаст, ки
 * худи модул эълон кардааст: `features/workforce/people/safety-views.tsx`
 * («ҳеҷ гоҳ UUID-и ПУРРА») ва `workforce/analytics/page.tsx` (`ProjectCell`).
 *
 * `ProjectRoster` худаш `project_name` НАДОРАД (ниг.
 * `packages/types/src/workforce/assignment.ts`), вале ҲАР сатри он дорад —
 * `WorkerAssignmentSerializer.project_name` ва `TeamAssignmentSerializer`
 * (`backend/apps/workforce/serializers_assignment.py`). Roster ҳамеша аз ЯК
 * лоиҳа аст, бинобар ин сатри аввали ҳар кадоме ҳамон номро медиҳад.
 *
 * Фолбэк — ҳашт аломати аввали UUID, ҳамон тавре ки `workerCell`/`projectCell`
 * дар `safety-views.tsx` мекунанд: roster-и ХОЛӢ (на корманд, на даста) ягон
 * сатр надорад, ки аз он ном гирифт.
 */
function projectLabel(data: ProjectRoster): string {
  const hasName = (name: string): boolean => typeof name === "string" && name !== "";
  const named =
    data.workers.find((row) => hasName(row.project_name)) ??
    data.teams.find((row) => hasName(row.project_name));
  // `typeof` дар `hasName` қасдан аст — ҳамон эҳтиёт, ки
  // `safety-views.tsx::workerCell` мекунад: сатри КӮҲНАи кэш метавонад майдони
  // навро тамоман надошта бошад ва он гоҳ муқоисаи танҳо `!== ""` сатри
  // «undefined»-ро ба сарлавҳа мебаровард.
  return named === undefined ? data.project_id.slice(0, 8) : named.project_name;
}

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
        meta={
          <span title={data.project_id}>
            {`${t("workforce.common.field.project")}: ${projectLabel(data)}`}
          </span>
        }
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
