"use client";

// Ҷадвали корҳо: график (Gantt-и содда) + АЛТЕРНАТИВАИ ҶАДВАЛӢ, муҳаррири
// вобастагӣ, муқоисаи baseline ва нишони мӯҳлатгузашта/зери хатар.
//
// *** ЧАРО ҶАДВАЛИ НАБУДА ХАТО НЕСТ ***
// `GET projects/{id}/schedule/` барои лоиҳаи бе ҷадвал 404 бо
// `reason: "schedule_missing"` медиҳад — ин ҲОЛАТИ ОДДИИ корист. Саҳифа онро
// ҳамчун «холӣ + тугмаи сохтан» нишон медиҳад. `POST` ҳамон роҳ ИДЕМПОТЕНТ аст
// (ҷадвали мавҷуд 200 бармегардад), бинобар ин ду клики паиҳам ду ҷадвал
// намесозад.
//
// *** ЧАРО `expected_version`-и ГРАФ ***
// Вобастагиҳо ва baseline версияи САТРИ ҶАДВАЛро мефиристанд, на версияи худи
// вобастагӣ: ду камон, ки ҷудогона дурустанд, якҷоя ДАВРА месозанд ва танҳо
// қулфи тамоми граф инро мебинад.

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { PermissionGate } from "@buildhub/permissions";
import type { ScheduleEntry, TaskDependency } from "@buildhub/types/src/construction";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../../../locale";
import { useQueryState } from "../../../../../components/unit/useQueryState";
import {
  ConstructionDialog,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  isNotFoundError,
  localToday,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../../../../../features/construction/shared";
import {
  BaselinePanel,
  DependencyPanel,
  PLAN_PERMISSIONS,
  SCHEDULE_FILTER_DEFAULTS,
  ScheduleEntryDialog,
  ScheduleTimeline,
  buildTimelineRows,
  constructionRoutes,
  filterTimelineRows,
  isArchivedNode,
  routeParam,
  summarizeTimeline,
  timelineBounds,
  useBaselineCompare,
  useBaselines,
  useCriticalPath,
  useDependencies,
  usePlanApi,
  useProject,
  useSchedule,
  useScheduleEntries,
  useWbsTree,
  type BaselineCaptureDraft,
  type DependencyDraft,
  type ScheduleEntryDialogMode,
  type ScheduleEntryValues,
  type ScheduleFilterValues,
} from "../../../../../features/construction/plan";

/** `""` -> `null`: сервер «сана нест»-ро маҳз ҳамчун `null` интизор аст. */
function dateOrNull(value: string): string | null {
  return value.trim() === "" ? null : value;
}

function SchedulePageBody({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useConstructionError();
  const { api, available } = usePlanApi();
  useConstructionSharedStyles();

  const [filters, setFilters] = useQueryState<ScheduleFilterValues>(SCHEDULE_FILTER_DEFAULTS);
  const project = useProject(projectId);
  const schedule = useSchedule(projectId);
  const hasSchedule = schedule.data !== null;

  const tree = useWbsTree(projectId, false);
  const entries = useScheduleEntries(projectId, hasSchedule);
  const criticalPath = useCriticalPath(projectId, hasSchedule);
  const dependencies = useDependencies(projectId, hasSchedule);
  const baselines = useBaselines(projectId, hasSchedule);
  const comparison = useBaselineCompare(projectId, hasSchedule ? filters.baseline : "");

  const [entryDialog, setEntryDialog] = useState<ScheduleEntryDialogMode | null>(null);
  const [entryTarget, setEntryTarget] = useState<ScheduleEntry | null>(null);
  const [dependencyTarget, setDependencyTarget] = useState<TaskDependency | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);

  const canPlan = hasPermission(PLAN_PERMISSIONS.plan);
  const canArchive = hasPermission(PLAN_PERMISSIONS.archive);

  const today = localToday();
  const nodes = useMemo(() => tree.data ?? [], [tree.data]);
  const activeNodes = useMemo(() => nodes.filter((node) => !isArchivedNode(node)), [nodes]);

  const allRows = useMemo(
    () =>
      buildTimelineRows({
        entries: entries.data ?? [],
        criticalPath: criticalPath.data?.nodes ?? [],
        baselineRows: comparison.data?.rows ?? [],
        today,
      }),
    [comparison.data, criticalPath.data, entries.data, today]
  );

  const rows = useMemo(
    () =>
      filterTimelineRows(allRows, {
        query: filters.q,
        criticalOnly: filters.critical_only,
        riskOnly: filters.risk_only,
      }),
    [allRows, filters.critical_only, filters.q, filters.risk_only]
  );

  const summary = useMemo(() => summarizeTimeline(allRows), [allRows]);
  const bounds = useMemo(() => timelineBounds(rows), [rows]);

  /** Гиреҳҳое, ки ҳанӯз сатри ҷадвал надоранд — танҳо онҳо иловашавандаанд. */
  const availableNodes = useMemo(() => {
    const used = new Set((entries.data ?? []).map((entry) => entry.node));
    return activeNodes.filter((node) => !used.has(node.id));
  }, [activeNodes, entries.data]);

  const reloadAll = useCallback(() => {
    schedule.reload();
    entries.reload();
    criticalPath.reload();
    dependencies.reload();
    baselines.reload();
    if (filters.baseline !== "") comparison.reload();
  }, [baselines, comparison, criticalPath, dependencies, entries, filters.baseline, schedule]);

  const mutation = useConstructionMutation<[() => Promise<unknown>], unknown>((run) => run(), {
    onSuccess: () => {
      setEntryDialog(null);
      setEntryTarget(null);
      setDependencyTarget(null);
      reloadAll();
    },
    onStale: (error) => setStaleError(error),
  });

  const fieldErrors = errors.fieldErrors(mutation.error);
  const errorText = mutation.error === null ? null : errors.message(mutation.error);

  // --- амалҳо ------------------------------------------------------------------
  const createSchedule = useCallback(() => {
    if (api === null) return;
    void mutation.mutate(() => api.schedule.create(projectId, {}));
  }, [api, mutation, projectId]);

  const submitEntry = useCallback(
    (mode: ScheduleEntryDialogMode, values: ScheduleEntryValues) => {
      if (api === null) return;

      if (mode === "create") {
        void mutation.mutate(() =>
          api.schedule.createEntry(projectId, {
            node: values.node,
            planned_start: dateOrNull(values.planned_start),
            planned_end: dateOrNull(values.planned_end),
            actual_start: dateOrNull(values.actual_start),
            actual_end: dateOrNull(values.actual_end),
            forecast_end: dateOrNull(values.forecast_end),
            deadline: dateOrNull(values.deadline),
          })
        );
        return;
      }

      const target = entryTarget;
      if (target === null) return;

      if (mode === "delete") {
        void mutation.mutate(() =>
          api.schedule.deleteEntry(projectId, target.id, target.row_version)
        );
        return;
      }

      void mutation.mutate(() =>
        api.schedule.updateEntry(
          projectId,
          target.id,
          {
            expected_version: target.row_version,
            planned_start: dateOrNull(values.planned_start),
            planned_end: dateOrNull(values.planned_end),
            actual_start: dateOrNull(values.actual_start),
            actual_end: dateOrNull(values.actual_end),
            forecast_end: dateOrNull(values.forecast_end),
            deadline: dateOrNull(values.deadline),
          },
          target.row_version
        )
      );
    },
    [api, entryTarget, mutation, projectId]
  );

  const createDependency = useCallback(
    (draft: DependencyDraft) => {
      const graphVersion = schedule.data?.row_version;
      if (api === null || graphVersion === undefined) return;
      const lag = Number(draft.lag_days);
      void mutation.mutate(() =>
        api.dependencies.create(
          projectId,
          {
            expected_version: graphVersion,
            predecessor: draft.predecessor,
            successor: draft.successor,
            dependency_type: draft.dependency_type,
            lag_days: Number.isFinite(lag) ? Math.trunc(lag) : 0,
            notes: draft.notes,
          },
          graphVersion
        )
      );
    },
    [api, mutation, projectId, schedule.data]
  );

  const deleteDependency = useCallback(() => {
    const graphVersion = schedule.data?.row_version;
    const target = dependencyTarget;
    if (api === null || target === null || graphVersion === undefined) return;
    void mutation.mutate(() => api.dependencies.remove(projectId, target.id, graphVersion));
  }, [api, dependencyTarget, mutation, projectId, schedule.data]);

  const captureBaseline = useCallback(
    (draft: BaselineCaptureDraft) => {
      const graphVersion = schedule.data?.row_version;
      if (api === null || graphVersion === undefined) return;
      void mutation.mutate(() =>
        api.baselines.capture(
          projectId,
          {
            expected_version: graphVersion,
            name: draft.name,
            reason: draft.reason,
            supersede: draft.supersede,
          },
          graphVersion
        )
      );
    },
    [api, mutation, projectId, schedule.data]
  );

  // --- render -------------------------------------------------------------------
  if (!available) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        hint={t("construction.common.errorHint")}
      />
    );
  }

  const scheduleMissing = schedule.error !== null && isNotFoundError(schedule.error);
  const projectName = project.data?.name ?? "";
  const filterActive =
    filters.q !== "" || filters.critical_only || filters.risk_only;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.schedule.title")}
        subtitle={t("construction.schedule.subtitle")}
        backHref={constructionRoutes.project(projectId)}
        backLabel={projectName === "" ? projectId : projectName}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle"), href: constructionRoutes.root() },
          {
            label: projectName === "" ? projectId : projectName,
            href: constructionRoutes.project(projectId),
          },
          { label: t("construction.schedule.title") },
        ]}
        badges={
          hasSchedule ? (
            <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <ConstructionStatusBadge
                code={schedule.data?.status ?? null}
                namespace="construction.scheduleStatus"
              />
              {summary.overdue > 0 ? (
                <ConstructionStatusBadge
                  label={`${t("construction.schedule.summary.overdue")}: ${summary.overdue}`}
                  tone="danger"
                />
              ) : null}
              {summary.atRisk > 0 ? (
                <ConstructionStatusBadge
                  label={`${t("construction.schedule.summary.atRisk")}: ${summary.atRisk}`}
                  tone="warning"
                />
              ) : null}
              {summary.critical > 0 ? (
                <ConstructionStatusBadge
                  label={`${t("construction.schedule.summary.critical")}: ${summary.critical}`}
                  tone="accent"
                />
              ) : null}
            </span>
          ) : null
        }
        actions={
          hasSchedule && canPlan ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              disabled={mutation.loading || availableNodes.length === 0}
              onClick={() => {
                setEntryTarget(null);
                setEntryDialog("create");
              }}
            >
              <IconAdd size={16} />
              {t("construction.schedule.entry.createTitle")}
            </button>
          ) : null
        }
      />

      {schedule.loading ? <ConstructionLoadingState rows={4} /> : null}

      {scheduleMissing ? (
        <div className="stack" style={{ gap: 10 }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{t("construction.schedule.emptyTitle")}</p>
          <p className="muted" style={{ margin: 0 }}>
            {t("construction.schedule.emptyHint")}
          </p>
          {canPlan ? (
            <span className="row">
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                disabled={mutation.loading}
                onClick={createSchedule}
              >
                <IconAdd size={16} />
                {t("construction.schedule.createTitle")}
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      {schedule.error !== null && !scheduleMissing ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(schedule.error) ? "businessRule" : "error"}
          message={errors.message(schedule.error)}
          requestId={errors.requestId(schedule.error)}
          requiredPermission={errors.requiredPermission(schedule.error)}
          onRetry={schedule.reload}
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

      {hasSchedule ? (
        <>
          <ConstructionFilters
            activeCount={
              (filters.q === "" ? 0 : 1) +
              (filters.critical_only ? 1 : 0) +
              (filters.risk_only ? 1 : 0)
            }
            onClear={() => setFilters(SCHEDULE_FILTER_DEFAULTS)}
            toolbar={
              <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
                <legend className="muted" style={{ fontSize: 12 }}>
                  {t("construction.schedule.view.label")}
                </legend>
                <span className="row" style={{ gap: 12 }}>
                  {(["timeline", "table"] as const).map((mode) => (
                    <label key={mode} className="row" style={{ gap: 6, alignItems: "center" }}>
                      <input
                        type="radio"
                        name="schedule-view"
                        value={mode}
                        checked={filters.view === mode}
                        onChange={() => setFilters({ view: mode })}
                        style={checkboxStyle}
                      />
                      <span>{t(`construction.schedule.view.${mode}`)}</span>
                    </label>
                  ))}
                </span>
              </fieldset>
            }
          >
            <ConstructionField label={t("construction.common.search")} htmlFor="schedule-filter-q">
              {({ describedBy, invalid }) => (
                <input
                  id="schedule-filter-q"
                  type="search"
                  value={filters.q}
                  placeholder={t("construction.common.searchPlaceholder")}
                  aria-describedby={describedBy}
                  onChange={(event) => setFilters({ q: event.target.value })}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>

            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={filters.critical_only}
                onChange={(event) => setFilters({ critical_only: event.target.checked })}
                style={checkboxStyle}
              />
              <span>{t("construction.schedule.criticalOnly")}</span>
            </label>

            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={filters.risk_only}
                onChange={(event) => setFilters({ risk_only: event.target.checked })}
                style={checkboxStyle}
              />
              <span>{t("construction.schedule.riskOnly")}</span>
            </label>
          </ConstructionFilters>

          {entries.loading && allRows.length === 0 ? <ConstructionLoadingState rows={5} /> : null}

          {entries.error !== null ? (
            <ConstructionErrorState
              variant="error"
              message={errors.message(entries.error)}
              requestId={errors.requestId(entries.error)}
              onRetry={entries.reload}
              compact
            />
          ) : null}

          {entries.error === null && !(entries.loading && allRows.length === 0) ? (
            <ScheduleTimeline
              rows={rows}
              bounds={bounds}
              view={filters.view === "table" ? "table" : "timeline"}
              today={today}
              baselineActive={filters.baseline !== "" && comparison.data !== null}
              filtered={filterActive}
              canPlan={canPlan}
              canArchive={canArchive}
              busy={mutation.loading}
              onEdit={(row) => {
                setEntryTarget((entries.data ?? []).find((item) => item.id === row.id) ?? null);
                setEntryDialog("edit");
              }}
              onDelete={(row) => {
                setEntryTarget((entries.data ?? []).find((item) => item.id === row.id) ?? null);
                setEntryDialog("delete");
              }}
            />
          ) : null}

          <BaselinePanel
            baselines={baselines.data ?? []}
            selectedId={filters.baseline}
            onSelect={(baselineId) => setFilters({ baseline: baselineId })}
            comparison={comparison.data}
            comparing={comparison.loading}
            canPlan={canPlan}
            busy={mutation.loading}
            fieldErrors={fieldErrors}
            onCapture={captureBaseline}
          />

          <DependencyPanel
            dependencies={dependencies.data ?? []}
            nodes={activeNodes}
            canPlan={canPlan}
            busy={mutation.loading}
            fieldErrors={fieldErrors}
            onCreate={createDependency}
            onDelete={(dependency) => setDependencyTarget(dependency)}
          />
        </>
      ) : null}

      <ScheduleEntryDialog
        mode={entryDialog}
        entry={entryTarget}
        availableNodes={availableNodes}
        pending={mutation.loading}
        error={errorText}
        fieldErrors={fieldErrors}
        onSubmit={submitEntry}
        onCancel={() => {
          mutation.reset();
          setEntryDialog(null);
          setEntryTarget(null);
        }}
      />

      <ConstructionDialog
        open={dependencyTarget !== null}
        title={t("construction.schedule.dependency.deleteTitle")}
        message={
          dependencyTarget === null
            ? undefined
            : `${dependencyTarget.predecessor_code} → ${dependencyTarget.successor_code}`
        }
        confirmLabel={t("construction.common.delete")}
        danger
        pending={mutation.loading}
        error={errorText}
        onConfirm={deleteDependency}
        onCancel={() => {
          mutation.reset();
          setDependencyTarget(null);
        }}
      />

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          setEntryDialog(null);
          setDependencyTarget(null);
          reloadAll();
        }}
        onDismiss={() => setStaleError(null)}
        hasUnsavedChanges={entryDialog !== null}
      />
    </div>
  );
}

export default function ConstructionSchedulePage() {
  const params = useParams();
  const projectId = routeParam(params.projectId);

  return (
    <PermissionGate code={PLAN_PERMISSIONS.view} fallback={<ForbiddenState />}>
      {projectId === null ? <MissingProjectState /> : <SchedulePageBody projectId={projectId} />}
    </PermissionGate>
  );
}

function ForbiddenState() {
  return <ConstructionErrorState variant="forbidden" requiredPermission={PLAN_PERMISSIONS.view} />;
}

function MissingProjectState() {
  return <ConstructionErrorState variant="notFound" />;
}
