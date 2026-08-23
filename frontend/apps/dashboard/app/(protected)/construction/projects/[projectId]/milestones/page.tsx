"use client";

// Марраҳои лоиҳа — нуқтаҳои калидӣ бо нишони мӯҳлатгузашта/зери хатар.
//
// *** ЧАРО ФИЛТРҲО ИН ҶО СЕРВЕРӢ МЕБОШАНД (бар хилофи WBS) ***
// `ConstructionMilestoneViewSet.filterset_fields = ["status", "is_critical"]` —
// backend ҳарду филтрро дастгирӣ мекунад ва рӯйхат ҳеҷ иерархия надорад, пас
// саҳифабандии серверӣ ҳеҷ чизро намебурад. Дар WBS вазъ дигар аст: он ҷо
// филтри серверӣ волидонро мебурид ва сатри бесоҳиб месохт.
//
// *** ЧАРО ТУГМАИ «ТАҒЙИРИ ҲОЛАТ» БАРОИ ҲАМА ФАЪОЛ НЕСТ ***
// `allowed_transitions` аз serializer меояд ва матритсаи гузариш дар service
// зиндагӣ мекунад. Агар рӯйхати холӣ бошад, гузариш умуман имконнопазир аст ва
// тугма нишон дода намешавад — вагарна корбар 422-ро баъди клик мегирифт.

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { PermissionGate } from "@buildhub/permissions";
import type { ConstructionMilestone } from "@buildhub/types/src/construction";
import { CONSTRUCTION_MILESTONE_STATUSES } from "@buildhub/types/src/construction";
import { IconAdd, IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionVersionConflictDialog,
  controlStyle,
  isNotFoundError,
  localToday,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../../../../../features/construction/shared";
import {
  MilestoneDialog,
  PLAN_PERMISSIONS,
  constructionRoutes,
  isArchivedNode,
  milestoneRisk,
  routeParam,
  useMilestoneList,
  usePlanApi,
  useProject,
  useWbsTree,
  type MilestoneDialogMode,
  type MilestoneValues,
} from "../../../../../features/construction/plan";

const RISK_TONE = {
  overdue: "danger",
  at_risk: "warning",
  on_track: "success",
  unknown: "muted",
} as const;

function MilestonesBody({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useConstructionError();
  const { api, available } = usePlanApi();
  useConstructionSharedStyles();

  const project = useProject(projectId);
  const list = useMilestoneList(projectId);
  const tree = useWbsTree(projectId, false);

  const [dialogMode, setDialogMode] = useState<MilestoneDialogMode | null>(null);
  const [target, setTarget] = useState<ConstructionMilestone | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);

  const canPlan = hasPermission(PLAN_PERMISSIONS.plan);
  const canManage = hasPermission(PLAN_PERMISSIONS.manageMilestone);
  const canArchive = hasPermission(PLAN_PERMISSIONS.archive);

  const today = localToday();
  const activeNodes = useMemo(
    () => (tree.data ?? []).filter((node) => !isArchivedNode(node)),
    [tree.data]
  );

  const mutation = useConstructionMutation<[() => Promise<unknown>], unknown>((run) => run(), {
    onSuccess: () => {
      setDialogMode(null);
      setTarget(null);
      list.reload();
    },
    onStale: (error) => setStaleError(error),
  });

  const fieldErrors = errors.fieldErrors(mutation.error);
  const errorText = mutation.error === null ? null : errors.message(mutation.error);

  const submit = useCallback(
    (mode: MilestoneDialogMode, values: MilestoneValues) => {
      if (api === null) return;

      if (mode === "create") {
        void mutation.mutate(() =>
          api.milestones.create(projectId, {
            code: values.code.trim(),
            name: values.name.trim(),
            description: values.description,
            planned_date: values.planned_date,
            node: values.node === "" ? null : values.node,
            is_critical: values.is_critical,
          })
        );
        return;
      }

      const milestone = target;
      if (milestone === null) return;

      if (mode === "edit") {
        void mutation.mutate(() =>
          api.milestones.update(
            projectId,
            milestone.id,
            {
              code: values.code.trim(),
              name: values.name.trim(),
              description: values.description,
              planned_date: values.planned_date,
              node: values.node === "" ? null : values.node,
              is_critical: values.is_critical,
            },
            milestone.row_version
          )
        );
        return;
      }

      if (mode === "status") {
        void mutation.mutate(() =>
          api.milestones.changeStatus(
            projectId,
            milestone.id,
            {
              expected_version: milestone.row_version,
              // `to_status` аз `allowed_transitions` меояд, бинобар ин cast
              // бехатар аст — рӯйхат аз худи serializer сохта шудааст.
              to_status: values.to_status as ConstructionMilestone["status"],
              reason: values.reason,
              actual_date: values.actual_date === "" ? null : values.actual_date,
            },
            milestone.row_version
          )
        );
        return;
      }

      void mutation.mutate(() =>
        api.milestones.remove(projectId, milestone.id, milestone.row_version)
      );
    },
    [api, mutation, projectId, target]
  );

  if (!available) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        hint={t("construction.common.errorHint")}
      />
    );
  }

  const projectName = project.data?.name ?? "";
  const notSet = t("construction.common.notSet");

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.schedule.milestone.title")}
        subtitle={t("construction.schedule.milestone.subtitle")}
        backHref={constructionRoutes.project(projectId)}
        backLabel={projectName === "" ? projectId : projectName}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle"), href: constructionRoutes.root() },
          {
            label: projectName === "" ? projectId : projectName,
            href: constructionRoutes.project(projectId),
          },
          { label: t("construction.schedule.milestone.title") },
        ]}
        actions={
          canPlan ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              disabled={mutation.loading}
              onClick={() => {
                setTarget(null);
                setDialogMode("create");
              }}
            >
              <IconAdd size={16} />
              {t("construction.schedule.milestone.createTitle")}
            </button>
          ) : null
        }
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        summary={`${t("construction.common.total")}: ${list.count}`}
      >
        <ConstructionField label={t("construction.common.status")} htmlFor="milestone-filter-status">
          {({ describedBy, invalid }) => (
            <select
              id="milestone-filter-status"
              value={list.filters.status}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ status: event.target.value })}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.common.all")}</option>
              {CONSTRUCTION_MILESTONE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`construction.milestoneStatus.${status}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.schedule.milestone.field.isCritical")}
          htmlFor="milestone-filter-critical"
        >
          {({ describedBy, invalid }) => (
            <select
              id="milestone-filter-critical"
              value={list.filters.is_critical}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ is_critical: event.target.value })}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.common.all")}</option>
              <option value="true">{t("construction.common.yes")}</option>
              <option value="false">{t("construction.common.no")}</option>
            </select>
          )}
        </ConstructionField>
      </ConstructionFilters>

      {list.loading && list.items.length === 0 ? <ConstructionLoadingState rows={5} /> : null}

      {list.error !== null ? (
        <ConstructionErrorState
          variant={
            errors.isBusinessRule(list.error)
              ? "businessRule"
              : isNotFoundError(list.error)
                ? "notFound"
                : "error"
          }
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : null}

      {errorText !== null && !errors.isStale(mutation.error) ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(mutation.error) ? "businessRule" : "error"}
          message={errorText}
          requestId={errors.requestId(mutation.error)}
          requiredPermission={errors.requiredPermission(mutation.error)}
          compact
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <ConstructionEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? undefined : t("construction.schedule.milestone.emptyTitle")}
          hint={list.hasActiveFilters ? undefined : t("construction.schedule.milestone.emptyHint")}
        />
      ) : null}

      {list.items.length > 0 ? (
        <div className="bhc-table-wrap">
          <table className="bhc-table" aria-label={t("construction.schedule.milestone.title")}>
            <thead>
              <tr>
                <th scope="col">
                  {t("construction.schedule.milestone.field.code")}
                </th>
                <th scope="col">
                  {t("construction.schedule.milestone.field.name")}
                </th>
                <th scope="col">
                  {t("construction.schedule.milestone.field.plannedDate")}
                </th>
                <th scope="col">
                  {t("construction.schedule.milestone.field.actualDate")}
                </th>
                <th scope="col">
                  {t("construction.common.status")}
                </th>
                <th scope="col">
                  {t("construction.schedule.risk.label")}
                </th>
                <th scope="col">
                  {t("construction.schedule.milestone.field.owner")}
                </th>
                <th scope="col">
                  {t("construction.common.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((milestone) => {
                const risk = milestoneRisk(milestone, today);
                return (
                  <tr key={milestone.id} data-milestone-id={milestone.id} data-risk={risk}>
                    <td>
                      <span className="bhc-cell-label">
                        {t("construction.schedule.milestone.field.code")}
                      </span>
                      <span className="row" style={{ gap: 6, alignItems: "center" }}>
                        <strong>{milestone.code}</strong>
                        {milestone.is_critical ? (
                          <ConstructionStatusBadge
                            label={t("construction.schedule.milestone.field.isCritical")}
                            tone="accent"
                            withDot={false}
                          />
                        ) : null}
                      </span>
                    </td>
                    <td>
                      <span className="bhc-cell-label">
                        {t("construction.schedule.milestone.field.name")}
                      </span>
                      <span>{milestone.name}</span>
                    </td>
                    <td>
                      <span className="bhc-cell-label">
                        {t("construction.schedule.milestone.field.plannedDate")}
                      </span>
                      <span>{milestone.planned_date}</span>
                    </td>
                    <td>
                      <span className="bhc-cell-label">
                        {t("construction.schedule.milestone.field.actualDate")}
                      </span>
                      <span>{milestone.actual_date ?? notSet}</span>
                    </td>
                    <td>
                      <span className="bhc-cell-label">{t("construction.common.status")}</span>
                      <ConstructionStatusBadge
                        code={milestone.status}
                        namespace="construction.milestoneStatus"
                      />
                    </td>
                    <td>
                      <span className="bhc-cell-label">
                        {t("construction.schedule.risk.label")}
                      </span>
                      <ConstructionStatusBadge
                        code={risk}
                        namespace="construction.schedule.risk"
                        tone={RISK_TONE[risk]}
                      />
                    </td>
                    <td>
                      <span className="bhc-cell-label">
                        {t("construction.schedule.milestone.field.owner")}
                      </span>
                      <span>{milestone.owner_name === "" ? notSet : milestone.owner_name}</span>
                    </td>
                    <td>
                      <span className="bhc-cell-label">{t("construction.common.actions")}</span>
                      <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        {canPlan ? (
                          <button
                            type="button"
                            className="bh-btn"
                            data-variant="secondary"
                            data-size="sm"
                            disabled={mutation.loading}
                            onClick={() => {
                              setTarget(milestone);
                              setDialogMode("edit");
                            }}
                          >
                            {t("construction.common.edit")}
                          </button>
                        ) : null}
                        {canManage && milestone.allowed_transitions.length > 0 ? (
                          <button
                            type="button"
                            className="bh-btn"
                            data-variant="secondary"
                            data-size="sm"
                            disabled={mutation.loading}
                            onClick={() => {
                              setTarget(milestone);
                              setDialogMode("status");
                            }}
                          >
                            {t("construction.schedule.milestone.statusTitle")}
                          </button>
                        ) : null}
                        {canArchive ? (
                          <button
                            type="button"
                            className="bh-btn"
                            data-variant="ghost"
                            data-size="sm"
                            disabled={mutation.loading}
                            onClick={() => {
                              setTarget(milestone);
                              setDialogMode("delete");
                            }}
                          >
                            {t("construction.common.delete")}
                          </button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {list.pageCount > 1 ? (
        <nav className="row" style={{ gap: 8 }} aria-label={t("construction.common.page")}>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            data-size="sm"
            disabled={list.page <= 1}
            onClick={() => list.setPage(list.page - 1)}
          >
            <IconChevronLeft size={14} />
            {t("construction.common.previous")}
          </button>
          <span className="muted" style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
            {t("construction.common.page")} {list.page} {t("construction.common.of")}{" "}
            {list.pageCount}
          </span>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            data-size="sm"
            disabled={list.page >= list.pageCount}
            onClick={() => list.setPage(list.page + 1)}
          >
            {t("construction.common.next")}
            <IconChevronRight size={14} />
          </button>
        </nav>
      ) : null}

      <MilestoneDialog
        mode={dialogMode}
        milestone={target}
        nodes={activeNodes}
        pending={mutation.loading}
        error={errorText}
        fieldErrors={fieldErrors}
        onSubmit={submit}
        onCancel={() => {
          mutation.reset();
          setDialogMode(null);
          setTarget(null);
        }}
      />

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          setDialogMode(null);
          setTarget(null);
          list.reload();
        }}
        onDismiss={() => setStaleError(null)}
        hasUnsavedChanges={dialogMode !== null}
      />
    </div>
  );
}

export default function ConstructionMilestonesPage() {
  const params = useParams();
  const projectId = routeParam(params.projectId);

  return (
    <PermissionGate code={PLAN_PERMISSIONS.view} fallback={<ForbiddenState />}>
      {projectId === null ? <MissingProjectState /> : <MilestonesBody projectId={projectId} />}
    </PermissionGate>
  );
}

function ForbiddenState() {
  return <ConstructionErrorState variant="forbidden" requiredPermission={PLAN_PERMISSIONS.view} />;
}

function MissingProjectState() {
  return <ConstructionErrorState variant="notFound" />;
}
