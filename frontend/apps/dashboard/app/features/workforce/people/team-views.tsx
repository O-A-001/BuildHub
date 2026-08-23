"use client";

// Дастаҳо ва бригадаҳо (Phase 8.3): реестр, шакли нав ва тафсилот бо ROSTER.
//
// *** УЗВИЯТ ***
// Илова/хуруҷи узв танҳо аз action-ҳои дастаанд (`add-member`/`remove-member`)
// бо `expected_version`-и ДАСТА; хуруҷ = `left_at`, на ҳазф — таърих мемонад.
// Узвияти фаъоли такрорӣ 409 `team_member_duplicate` мегирад ва он бо паёми
// доменӣ нишон дода мешавад.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  WORK_TEAM_MEMBER_ROLES,
  WORK_TEAM_STATUSES,
  WORK_TEAM_TYPES,
  type TeamAddMemberBody,
  type WorkTeam,
  type WorkTeamCreateBody,
} from "@buildhub/types";
import { bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  NON_FIELD_KEY,
  TEAM_STATUS_TONES,
  WorkforceAvatar,
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceStatusBadge,
  WorkforceTable,
  WorkforceVersionConflictDialog,
  controlStyle,
  dateText,
  isForbiddenError,
  panelStyle,
  useWorkforceError,
  useWorkforceMutation,
  type WorkforceColumn,
} from "../shared";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  workforcePeopleRoutes,
} from "./constants";
import { activeMembers, formerMembers, useActiveWorkers, useTeam, useTeamList } from "./hooks";

// =============================================================================
// Реестр
// =============================================================================

export function TeamListView() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useWorkforceError();
  const list = useTeamList();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageTeams);

  const columns: ReadonlyArray<WorkforceColumn<WorkTeam>> = [
    {
      key: "code",
      header: t("workforce.common.field.code"),
      render: (row) => (
        <Link href={workforcePeopleRoutes.team(row.id)} className="bhwf-focusable">
          {row.code}
        </Link>
      ),
    },
    {
      key: "name",
      header: t("workforce.common.field.name"),
      render: (row) => row.name,
    },
    {
      key: "team_type",
      header: t("workforce.common.field.type"),
      hideOnMobile: true,
      render: (row) => t(`${WORKFORCE_NAMESPACES.teamType}.${row.team_type}`),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge
          code={row.status}
          namespace={WORKFORCE_NAMESPACES.teamStatus}
          toneMap={TEAM_STATUS_TONES}
        />
      ),
    },
    {
      key: "members",
      header: t("workforce.teams.members"),
      numeric: true,
      render: (row) => String(row.members.filter((member) => member.left_at === null).length),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.teams.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.teams.title") },
        ]}
        actions={
          canManage ? (
            <Link href={workforcePeopleRoutes.teamNew} className="bh-btn" data-variant="primary">
              {t("workforce.teams.createTitle")}
            </Link>
          ) : null
        }
      />

      <WorkforceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WorkforceField
            label={t("workforce.common.search")}
            htmlFor="team-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="team-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </WorkforceField>
        }
      >
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="team-status">
          {({ describedBy, invalid }) => (
            <select
              id="team-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {WORK_TEAM_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.teamStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.type")} htmlFor="team-type">
          {({ describedBy, invalid }) => (
            <select
              id="team-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.team_type}
              onChange={(event) => list.setFilters({ team_type: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {WORK_TEAM_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.teamType}.${code}`)}
                </option>
              ))}
            </select>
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
          caption={t("workforce.teams.title")}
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
    </div>
  );
}

// =============================================================================
// Шакли нав
// =============================================================================

function TeamFormContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useWorkforceError();

  const [form, setForm] = useState({ name: "", code: "", team_type: "brigade" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const create = useWorkforceMutation(
    (body: WorkTeamCreateBody) => client.workforce.teams.create(body),
    {
      onSuccess: (team) => router.push(workforcePeopleRoutes.team(team.id)),
      onError: (raised) => setFieldErrors(errors.fieldErrors(raised)),
    }
  );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.teams.createTitle")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.teams.title"), href: workforcePeopleRoutes.teams },
          { label: t("workforce.teams.createTitle") },
        ]}
        backHref={workforcePeopleRoutes.teams}
      />

      <form
        className="stack"
        style={{ gap: 12, maxWidth: 560 }}
        onSubmit={(event) => {
          event.preventDefault();
          setFieldErrors({});
          void create.mutate({
            name: form.name.trim(),
            code: form.code.trim(),
            team_type: form.team_type as WorkTeamCreateBody["team_type"],
          });
        }}
      >
        <WorkforceField
          label={t("workforce.common.field.code")}
          htmlFor="team-form-code"
          required
          error={fieldErrors.code}
        >
          {({ describedBy, invalid, required }) => (
            <input
              id="team-form-code"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              required={required}
              value={form.code}
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.common.field.name")}
          htmlFor="team-form-name"
          required
          error={fieldErrors.name}
        >
          {({ describedBy, invalid, required }) => (
            <input
              id="team-form-name"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              required={required}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.common.field.type")}
          htmlFor="team-form-type"
          error={fieldErrors.team_type}
        >
          {({ describedBy, invalid }) => (
            <select
              id="team-form-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.team_type}
              onChange={(event) => setForm((prev) => ({ ...prev, team_type: event.target.value }))}
            >
              {WORK_TEAM_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.teamType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        {fieldErrors[NON_FIELD_KEY] ? (
          <p role="alert" className="error" style={{ margin: 0 }}>
            {fieldErrors[NON_FIELD_KEY]}
          </p>
        ) : null}

        {create.error !== null ? (
          <WorkforceErrorState
            compact
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={create.loading}>
            {create.loading ? t("workforce.common.saving") : t("workforce.common.action.create")}
          </button>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={() => router.push(workforcePeopleRoutes.teams)}
            disabled={create.loading}
          >
            {t("workforce.common.action.cancelEdit")}
          </button>
        </div>
      </form>
    </div>
  );
}

export function TeamFormView() {
  return (
    <WorkforceGuard code={WORKFORCE_PERMISSIONS.manageTeams}>
      <TeamFormContent />
    </WorkforceGuard>
  );
}

// =============================================================================
// Тафсилот бо roster
// =============================================================================

type RosterDialog =
  | { kind: "add" }
  | { kind: "remove"; worker: string; workerDisplay: string }
  | { kind: "leader" };

export function TeamDetailView({ teamId }: { teamId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const query = useTeam(teamId);
  const team = query.data;

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageTeams);

  const [dialog, setDialog] = useState<RosterDialog | null>(null);
  const [selectedWorker, setSelectedWorker] = useState("");
  const [selectedRole, setSelectedRole] = useState("member");

  const workers = useActiveWorkers(dialog?.kind === "add" || dialog?.kind === "leader");

  const addMember = useWorkforceMutation(
    (target: WorkTeam, body: TeamAddMemberBody) =>
      client.workforce.teams.addMember(target.id, body, target.row_version),
    {
      onSuccess: () => {
        setDialog(null);
        setSelectedWorker("");
        query.reload();
      },
    }
  );

  const removeMember = useWorkforceMutation(
    (target: WorkTeam, worker: string) =>
      client.workforce.teams.removeMember(target.id, { worker }, target.row_version),
    {
      onSuccess: () => {
        setDialog(null);
        query.reload();
      },
    }
  );

  const setLeader = useWorkforceMutation(
    (target: WorkTeam, worker: string) =>
      client.workforce.teams.setLeader(target.id, { worker }, target.row_version),
    {
      onSuccess: (updated) => {
        setDialog(null);
        setSelectedWorker("");
        query.setData(updated);
      },
    }
  );

  if (query.error !== null) {
    const variant = errors.isNotFound(query.error)
      ? "notFound"
      : errors.isForbidden(query.error)
        ? "forbidden"
        : "error";
    return (
      <WorkforceErrorState
        variant={variant}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={variant === "error" ? query.reload : undefined}
      />
    );
  }

  if (team === null) {
    return <WorkforceLoadingState rows={4} variant="panel" />;
  }

  const active = activeMembers(team);
  const former = formerMembers(team);
  const mutationError = addMember.error ?? removeMember.error ?? setLeader.error;
  const conflictError =
    [addMember.error, removeMember.error, setLeader.error].find((raised) =>
      errors.isStale(raised)
    ) ?? null;

  const resetMutations = () => {
    addMember.reset();
    removeMember.reset();
    setLeader.reset();
  };

  const closeDialog = () => {
    if (addMember.loading || removeMember.loading || setLeader.loading) return;
    setDialog(null);
    setSelectedWorker("");
    resetMutations();
  };

  const workerOptions = workers.data?.results ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={team.name}
        subtitle={team.code}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.teams.title"), href: workforcePeopleRoutes.teams },
          { label: team.code },
        ]}
        backHref={workforcePeopleRoutes.teams}
        badges={
          <WorkforceStatusBadge
            code={team.status}
            namespace={WORKFORCE_NAMESPACES.teamStatus}
            toneMap={TEAM_STATUS_TONES}
          />
        }
        actions={
          canManage ? (
            <>
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                onClick={() => {
                  resetMutations();
                  setDialog({ kind: "add" });
                }}
              >
                {t("workforce.teams.addMember")}
              </button>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                onClick={() => {
                  resetMutations();
                  setDialog({ kind: "leader" });
                }}
              >
                {t("workforce.teams.setLeader")}
              </button>
            </>
          ) : null
        }
        meta={
          <>
            <span>{t(`${WORKFORCE_NAMESPACES.teamType}.${team.team_type}`)}</span>
            <span>
              {t("workforce.teams.leader")}:{" "}
              {team.leader === null
                ? t("workforce.common.notSet")
                : (team.members.find((member) => member.worker === team.leader)?.worker_display ??
                  team.leader.slice(0, 8))}
            </span>
          </>
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("workforce.teams.activeMembers")}</h2>
        {active.length === 0 ? (
          <WorkforceEmptyState compact />
        ) : (
          <WorkforceTable
            caption={t("workforce.teams.activeMembers")}
            rows={active}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "worker",
                header: t("workforce.common.field.worker"),
                render: (row) => (
                  <span
                    style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}
                  >
                    <WorkforceAvatar name={row.worker_display} size="sm" />
                    <Link href={workforcePeopleRoutes.worker(row.worker)} className="bhwf-focusable">
                      {row.worker_display === "" ? row.worker.slice(0, 8) : row.worker_display}
                    </Link>
                  </span>
                ),
              },
              {
                key: "role",
                header: t("workforce.teamMembers.role"),
                render: (row) => t(`${WORKFORCE_NAMESPACES.teamRole}.${row.role}`),
              },
              {
                key: "joined_at",
                header: t("workforce.teamMembers.joinedAt"),
                hideOnMobile: true,
                render: (row) => dateText(row.joined_at),
              },
              {
                key: "actions",
                header: t("workforce.common.field.actions"),
                render: (row) =>
                  canManage ? (
                    <button
                      type="button"
                      className="bh-btn"
                      data-variant="ghost"
                      data-size="sm"
                      style={{ color: bhColors.danger }}
                      onClick={() => {
                        resetMutations();
                        setDialog({
                          kind: "remove",
                          worker: row.worker,
                          workerDisplay:
                            row.worker_display === "" ? row.worker.slice(0, 8) : row.worker_display,
                        });
                      }}
                    >
                      {t("workforce.teams.removeMember")}
                    </button>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        )}
      </section>

      {former.length > 0 ? (
        <section className="stack" style={{ ...panelStyle, gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("workforce.teams.formerMembers")}</h2>
          <WorkforceTable
            caption={t("workforce.teams.formerMembers")}
            rows={former}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "worker",
                header: t("workforce.common.field.worker"),
                render: (row) =>
                  row.worker_display === "" ? row.worker.slice(0, 8) : row.worker_display,
              },
              {
                key: "joined_at",
                header: t("workforce.teamMembers.joinedAt"),
                hideOnMobile: true,
                render: (row) => dateText(row.joined_at),
              },
              {
                key: "left_at",
                header: t("workforce.teamMembers.leftAt"),
                render: (row) => dateText(row.left_at),
              },
            ]}
          />
        </section>
      ) : null}

      {/* --- диалоги илова кардани узв / таъини роҳбар --- */}
      <WorkforceDialog
        open={(dialog?.kind === "add" || dialog?.kind === "leader") && conflictError === null}
        title={dialog?.kind === "leader" ? t("workforce.teams.setLeader") : t("workforce.teams.addMember")}
        pending={addMember.loading || setLeader.loading}
        error={
          mutationError === null || errors.isStale(mutationError)
            ? null
            : errors.message(mutationError)
        }
        confirmDisabled={selectedWorker === ""}
        onConfirm={() => {
          if (dialog?.kind === "add") {
            void addMember.mutate(team, {
              worker: selectedWorker,
              role: selectedRole as TeamAddMemberBody["role"],
            });
          } else if (dialog?.kind === "leader") {
            void setLeader.mutate(team, selectedWorker);
          }
        }}
        onCancel={closeDialog}
      >
        <WorkforceField
          label={t("workforce.common.field.worker")}
          htmlFor="team-roster-worker"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="team-roster-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={selectedWorker}
              onChange={(event) => setSelectedWorker(event.target.value)}
            >
              <option value="">{t("workforce.common.notSet")}</option>
              {(dialog?.kind === "leader" ? active : workerOptions).map((option) =>
                "worker" in option ? (
                  <option key={option.worker} value={option.worker}>
                    {option.worker_display === ""
                      ? option.worker.slice(0, 8)
                      : option.worker_display}
                  </option>
                ) : (
                  <option key={option.id} value={option.id}>
                    {option.display_name === ""
                      ? `${option.last_name} ${option.first_name}`
                      : option.display_name}
                  </option>
                )
              )}
            </select>
          )}
        </WorkforceField>

        {dialog?.kind === "add" ? (
          <WorkforceField label={t("workforce.teamMembers.role")} htmlFor="team-roster-role">
            {({ describedBy, invalid }) => (
              <select
                id="team-roster-role"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
              >
                {WORK_TEAM_MEMBER_ROLES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${WORKFORCE_NAMESPACES.teamRole}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </WorkforceField>
        ) : null}
      </WorkforceDialog>

      {/* --- диалоги хуруҷи узв --- */}
      <WorkforceDialog
        open={dialog?.kind === "remove" && conflictError === null}
        title={t("workforce.teams.removeMember")}
        message={dialog?.kind === "remove" ? dialog.workerDisplay : undefined}
        danger
        pending={removeMember.loading}
        error={
          removeMember.error === null || errors.isStale(removeMember.error)
            ? null
            : errors.message(removeMember.error)
        }
        onConfirm={() => {
          if (dialog?.kind !== "remove") return;
          void removeMember.mutate(team, dialog.worker);
        }}
        onCancel={closeDialog}
      />

      {/* --- 409 stale_version --- */}
      <WorkforceVersionConflictDialog
        error={conflictError}
        onReload={() => {
          resetMutations();
          setDialog(null);
          query.reload();
        }}
        onDismiss={resetMutations}
      />
    </div>
  );
}
