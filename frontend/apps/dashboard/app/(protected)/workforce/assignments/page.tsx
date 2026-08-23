"use client";

// Таъинот (Phase 8.4) — таъиноти инфиродӣ ва дастаҷамъӣ ба лоиҳа.
//
// СТATUS ҲЕҶ ГОҲ навишта намешавад: танҳо action-ҳо
// (activate/pause/resume/complete/cancel); иқтидор ва тахассус маҳз дар
// `activate` аз тарафи СЕРВЕР санҷида мешаванд (422/409).

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  ASSIGNMENT_STATUSES,
  type AssignmentStatus,
  type TeamAssignment,
  type WorkerAssignment,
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
  workforceOperationsRoutes,
  type WorkforceColumn,
} from "../../../features/workforce/operations";
import { useActiveWorkers, useProjectOptions } from "../../../features/workforce/people";

const ASSIGN = "workforce.assign";

/** Гузаришҳои имконпазир аз рӯи ҳолат — айнан матритсаи backend. */
const WORKER_TRANSITIONS: Readonly<Record<AssignmentStatus, readonly WorkerTransition[]>> = {
  planned: ["activate", "cancel"],
  active: ["pause", "complete", "cancel"],
  paused: ["resume", "complete", "cancel"],
  completed: [],
  cancelled: [],
};

type WorkerTransition = "activate" | "pause" | "resume" | "complete" | "cancel";
type TeamTransition = "activate" | "complete" | "cancel";

const TEAM_TRANSITIONS: Readonly<Record<AssignmentStatus, readonly TeamTransition[]>> = {
  planned: ["activate", "cancel"],
  active: ["complete", "cancel"],
  paused: [],
  completed: [],
  cancelled: [],
};

const TRANSITION_LABEL_KEYS: Readonly<Record<WorkerTransition, string>> = {
  activate: "workforce.common.action.activate",
  pause: "workforce.common.action.suspend",
  resume: "workforce.common.action.restore",
  complete: "workforce.common.action.approve",
  cancel: "workforce.common.action.cancelRequest",
};

function AssignmentsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const list = useWorkforceList<WorkerAssignment, {
    status: string;
    project: string;
    worker: string;
    search: string;
  }>({
    defaults: { status: "", project: "", worker: "", search: "" },
    fetch: (params) =>
      client.workforce.workerAssignments.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as AssignmentStatus }),
        ...(params.project === "" ? {} : { project: params.project }),
        ...(params.worker === "" ? {} : { worker: params.worker }),
        ...(params.search === "" ? {} : { search: params.search }),
      }),
  });

  const teams = useWorkforceList<TeamAssignment, { status: string }>({
    defaults: { status: "" },
    fetch: (params) =>
      client.workforce.teamAssignments.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as AssignmentStatus }),
      }),
  });

  // --- диалоги гузариш (worker) ----------------------------------------------
  const [target, setTarget] = useState<WorkerAssignment | null>(null);
  const [transition, setTransition] = useState<WorkerTransition | null>(null);
  const [reason, setReason] = useState("");

  const transitionMutation = useWorkforceMutation(
    (row: WorkerAssignment, action: WorkerTransition) =>
      client.workforce.workerAssignments[action](
        row.id,
        reason === "" ? {} : { reason },
        row.row_version
      ),
    {
      onSuccess: (next) => {
        list.setItems(list.items.map((item) => (item.id === next.id ? next : item)));
        setTarget(null);
        setTransition(null);
        setReason("");
      },
    }
  );

  // --- диалоги гузариш (team) ------------------------------------------------
  const [teamTarget, setTeamTarget] = useState<TeamAssignment | null>(null);
  const [teamTransition, setTeamTransition] = useState<TeamTransition | null>(null);

  const teamMutation = useWorkforceMutation(
    (row: TeamAssignment, action: TeamTransition) =>
      client.workforce.teamAssignments[action](
        row.id,
        reason === "" ? {} : { reason },
        row.row_version
      ),
    {
      onSuccess: (next) => {
        teams.setItems(teams.items.map((item) => (item.id === next.id ? next : item)));
        setTeamTarget(null);
        setTeamTransition(null);
        setReason("");
      },
    }
  );

  // --- сохтани таъиноти нав --------------------------------------------------
  const [createOpen, setCreateOpen] = useState(false);
  // Рӯйхатҳо танҳо ҳангоми кушода будани диалог бор мешаванд.
  const workerOptions = useActiveWorkers(createOpen);
  const projectOptions = useProjectOptions(createOpen);
  const [newWorker, setNewWorker] = useState("");
  const [newProject, setNewProject] = useState("");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");
  const [newAllocation, setNewAllocation] = useState("");

  const create = useWorkforceMutation(
    () =>
      client.workforce.workerAssignments.create({
        worker: newWorker,
        project: newProject,
        start_date: newStart,
        ...(newEnd === "" ? {} : { end_date: newEnd }),
        ...(newAllocation === "" ? {} : { allocation_percent: Number(newAllocation) }),
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setNewWorker("");
        setNewProject("");
        setNewStart("");
        setNewEnd("");
        setNewAllocation("");
        list.reload();
      },
    }
  );

  const canAssign = hasPermission(ASSIGN);
  const fieldErrors = errors.fieldErrors(create.error);

  const columns: ReadonlyArray<WorkforceColumn<WorkerAssignment>> = [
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
      key: "project",
      header: t("workforce.common.field.project"),
      // НОМи лоиҳа, на UUID: `project_name` аллакай аз serializer меояд ва
      // `select_related("project")` онро бе дархости иловагӣ медиҳад.
      // `title` UUID-ро барои дастгирӣ нигоҳ медорад.
      render: (row) => (
        <Link
          href={workforceOperationsRoutes.roster(row.project)}
          className="bhwo-focusable"
          title={row.project}
        >
          {row.project_name}
        </Link>
      ),
    },
    {
      key: "trade",
      header: t("workforce.common.field.type"),
      hideOnMobile: true,
      render: (row) => (row.trade_code === null ? t("workforce.common.notSet") : row.trade_code),
    },
    {
      key: "period",
      header: t("workforce.timesheets.period"),
      hideOnMobile: true,
      render: (row) => `${row.start_date} — ${row.end_date ?? ""}`,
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
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => {
        if (!canAssign) return null;
        const actions = WORKER_TRANSITIONS[row.status];
        if (actions.length === 0) return null;
        return (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {actions.map((action) => (
              <button
                key={action}
                type="button"
                className="bh-btn"
                data-variant="ghost"
                data-size="sm"
                onClick={() => {
                  transitionMutation.reset();
                  setReason("");
                  setTarget(row);
                  setTransition(action);
                }}
              >
                {t(TRANSITION_LABEL_KEYS[action])}
              </button>
            ))}
          </span>
        );
      },
    },
  ];

  const teamColumns: ReadonlyArray<WorkforceColumn<TeamAssignment>> = [
    {
      key: "team",
      header: t("workforce.teams.singular"),
      render: (row) => <span title={row.team}>{`${row.team_code} — ${row.team_name}`}</span>,
    },
    {
      key: "project",
      header: t("workforce.common.field.project"),
      // Ҳамон қоида дар ҷадвали таъиноти ДАСТА: ном, на UUID.
      render: (row) => (
        <Link
          href={workforceOperationsRoutes.roster(row.project)}
          className="bhwo-focusable"
          title={row.project}
        >
          {row.project_name}
        </Link>
      ),
    },
    {
      key: "period",
      header: t("workforce.timesheets.period"),
      hideOnMobile: true,
      render: (row) => `${row.start_date} — ${row.end_date ?? ""}`,
    },
    {
      key: "snapshot",
      header: t("workforce.teamAssignments.membersSnapshot"),
      hideOnMobile: true,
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
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => {
        if (!canAssign) return null;
        const actions = TEAM_TRANSITIONS[row.status];
        if (actions.length === 0) return null;
        return (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {actions.map((action) => (
              <button
                key={action}
                type="button"
                className="bh-btn"
                data-variant="ghost"
                data-size="sm"
                onClick={() => {
                  teamMutation.reset();
                  setReason("");
                  setTeamTarget(row);
                  setTeamTransition(action);
                }}
              >
                {t(TRANSITION_LABEL_KEYS[action])}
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
        title={t("workforce.assignments.title")}
        subtitle={t("workforce.common.moduleSubtitle")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.common.nav.assignments") },
        ]}
        actions={
          canAssign ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              {t("workforce.assignments.new")}
            </button>
          ) : undefined
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="assignment-status">
          {({ describedBy, invalid }) => (
            <select
              id="assignment-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {ASSIGNMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`workforce.assignmentStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.project")} htmlFor="assignment-project">
          {({ describedBy, invalid }) => (
            <input
              id="assignment-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            />
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="assignment-worker">
          {({ describedBy, invalid }) => (
            <input
              id="assignment-worker"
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
          caption={t("workforce.assignments.title")}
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

      {/* --- таъиноти дастаҷамъӣ --------------------------------------------- */}
      <h2 style={{ margin: "8px 0 0", fontSize: 18 }}>{t("workforce.teamAssignments.title")}</h2>

      {teams.error !== null && teams.items.length === 0 ? (
        <WorkforceErrorState
          variant={isForbiddenError(teams.error) ? "forbidden" : "error"}
          message={errors.message(teams.error)}
          requestId={errors.requestId(teams.error)}
          onRetry={isForbiddenError(teams.error) ? undefined : teams.reload}
          compact
        />
      ) : null}

      {teams.error === null && !teams.loading && teams.items.length === 0 ? (
        <WorkforceEmptyState compact />
      ) : (
        <WorkforceTable
          caption={t("workforce.teamAssignments.title")}
          columns={teamColumns}
          rows={teams.items}
          rowKey={(row) => row.id}
          loading={teams.loading}
        />
      )}

      {/* --- диалоги гузариши worker ------------------------------------------ */}
      <WorkforceDialog
        open={target !== null && transition !== null && !errors.isStale(transitionMutation.error)}
        title={transition === null ? "" : t(TRANSITION_LABEL_KEYS[transition])}
        message={t("workforce.common.confirmTitle")}
        pending={transitionMutation.loading}
        error={
          transitionMutation.error === null || errors.isStale(transitionMutation.error)
            ? null
            : errors.message(transitionMutation.error)
        }
        onConfirm={() => {
          if (target !== null && transition !== null) {
            void transitionMutation.mutate(target, transition);
          }
        }}
        onCancel={() => {
          setTarget(null);
          setTransition(null);
          transitionMutation.reset();
        }}
      >
        <WorkforceField label={t("workforce.common.field.reason")} htmlFor="assignment-reason">
          {({ describedBy, invalid }) => (
            <textarea
              id="assignment-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      {/* --- диалоги гузариши team -------------------------------------------- */}
      <WorkforceDialog
        open={teamTarget !== null && teamTransition !== null && !errors.isStale(teamMutation.error)}
        title={teamTransition === null ? "" : t(TRANSITION_LABEL_KEYS[teamTransition])}
        message={t("workforce.common.confirmTitle")}
        pending={teamMutation.loading}
        error={
          teamMutation.error === null || errors.isStale(teamMutation.error)
            ? null
            : errors.message(teamMutation.error)
        }
        onConfirm={() => {
          if (teamTarget !== null && teamTransition !== null) {
            void teamMutation.mutate(teamTarget, teamTransition);
          }
        }}
        onCancel={() => {
          setTeamTarget(null);
          setTeamTransition(null);
          teamMutation.reset();
        }}
      >
        <WorkforceField label={t("workforce.common.field.reason")} htmlFor="team-assignment-reason">
          {({ describedBy, invalid }) => (
            <textarea
              id="team-assignment-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      {/* --- диалоги сохтан ---------------------------------------------------- */}
      <WorkforceDialog
        open={createOpen}
        title={t("workforce.assignments.new")}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={newWorker.trim() === "" || newProject.trim() === "" || newStart === ""}
        onConfirm={() => {
          void create.mutate();
        }}
        onCancel={() => {
          setCreateOpen(false);
          create.reset();
        }}
      >
        {/*
          *** ЧАРО ИН ҶО SELECT АСТ, НА МАЙДОНИ МАТНӢ ***

          Пештар ин ҷо `<input>`-и оддӣ буд, ки қиматашро рост ба API
          мефиристод — яъне корбар бояд UUID-и ДОХИЛИИ кормандро аз ёд
          медонист. Дар ширкати нав чени зинда: навиштани номи корманд
          `400 validation_error` медод ва ҳеҷ роҳи дигар набуд.

          `useActiveWorkers`/`useProjectOptions` аллакай вуҷуд доштанд ва дар
          ҷойҳои дигари ҳамин модул истифода мешаванд — ин ҷо танҳо васл
          нашуда буданд.
        */}
        <WorkforceField
          label={t("workforce.common.field.worker")}
          htmlFor="new-assignment-worker"
          required
          error={fieldErrors.worker}
        >
          {({ describedBy, invalid }) => (
            <select
              id="new-assignment-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              disabled={workerOptions.loading}
              value={newWorker}
              onChange={(event) => setNewWorker(event.target.value)}
            >
              <option value="">
                {workerOptions.loading
                  ? t("workforce.common.loading")
                  : t("workforce.common.select")}
              </option>
              {(workerOptions.data?.results ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.display_name || `${row.last_name} ${row.first_name}`.trim()}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.project")}
          htmlFor="new-assignment-project"
          required
          error={fieldErrors.project}
        >
          {({ describedBy, invalid }) => (
            <select
              id="new-assignment-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              disabled={projectOptions.loading}
              value={newProject}
              onChange={(event) => setNewProject(event.target.value)}
            >
              <option value="">
                {projectOptions.loading
                  ? t("workforce.common.loading")
                  : t("workforce.common.select")}
              </option>
              {(projectOptions.data?.results ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.startDate")}
          htmlFor="new-assignment-start"
          required
          error={fieldErrors.start_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-assignment-start"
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
          htmlFor="new-assignment-end"
          error={fieldErrors.end_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-assignment-end"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newEnd}
              onChange={(event) => setNewEnd(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.assignments.allocation")}
          htmlFor="new-assignment-allocation"
          hint={t("workforce.assignments.allocationHourly")}
          error={fieldErrors.allocation_percent}
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-assignment-allocation"
              type="number"
              min={1}
              max={100}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newAllocation}
              onChange={(event) => setNewAllocation(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={
          errors.isStale(transitionMutation.error)
            ? transitionMutation.error
            : teamMutation.error
        }
        onReload={() => {
          transitionMutation.reset();
          teamMutation.reset();
          setTarget(null);
          setTransition(null);
          setTeamTarget(null);
          setTeamTransition(null);
          list.reload();
          teams.reload();
        }}
        onDismiss={() => {
          transitionMutation.reset();
          teamMutation.reset();
        }}
      />
    </div>
  );
}

export default function WorkforceAssignmentsPage() {
  return (
    <WorkforceGuard>
      <AssignmentsContent />
    </WorkforceGuard>
  );
}
