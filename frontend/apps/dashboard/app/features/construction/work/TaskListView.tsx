"use client";

// Рӯйхати вазифаҳои сохтмон — СЕ намуд дар як саҳифа: ҷадвал, тахта, тақвим.
//
// *** ЧАРО СЕ НАМУД ВА НА СЕ САҲИФА ***
// Ҳар се ҲАМОН маҷмӯи филтршударо нишон медиҳанд ва танҳо тарзи ҷобаҷогузорӣ
// фарқ мекунад. Се саҳифаи ҷудогона се нусхаи мантиқи филтр месохт ва
// пайванди фиристодашуда («ин вазифаҳоро бинед») намуди интихобкардаи
// фиристандаро гум мекард. Барои ҳамин намуд низ дар URL аст (`?view=board`),
// вале ба СЕРВЕР намеравад — DRF параметри ношиносро нодида мегирад.
//
// *** АМАЛИ ГУРӮҲӢ: ЧАРО ПАИҲАМ ВА НА ЯК ДАРХОСТ ***
// Backend ҳеҷ роҳи bulk НАДОРАД (`views_task.py` — ҳамаи action-ҳо `detail=True`).
// Ҳар вазифа `expected_version`-и ХУДРО талаб мекунад, бинобар ин амали гурӯҳӣ
// дар ин ҷо N дархости паиҳам аст ва натиҷа метавонад ҚИСМАН муваффақ бошад.
// Маҳз барои ҳамин ҳисоботи «X аз Y» нишон дода мешавад: «ҳамааш иҷро шуд»-и
// дурӯғ хатарноктар аз хатои ошкор буд.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { ConstructionTaskListItem, ConstructionTaskStatus } from "@buildhub/types";
import { IconAdd, IconChevronLeft, IconChevronRight, IconDown, IconUp } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  ConstructionDialog,
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionPriorityBadge,
  ConstructionProgressBar,
  ConstructionStatusBadge,
  ConstructionVersionConflictDialog,
  constructionColors,
  controlStyle,
  panelStyle,
  srOnly,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../shared";
import { resolveConstructionWorkApi, type ConstructionWorkApi } from "./api";
import {
  TASK_BOARD_COLUMNS,
  TASK_ORDERING_FIELDS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  WORK_PERMISSIONS,
  isTaskOverdue,
  isTaskViewMode,
  taskRoutes,
  todayIso,
  type TaskViewMode,
} from "./constants";
import { useTaskList } from "./hooks";
import { useProjectOptions, useUserOptions } from "./lookups";

export interface TaskListViewProps {
  /** Дубли API барои тест; дар маҳсулот аз `useAuth().client` ҳал мешавад. */
  api?: ConstructionWorkApi | null;
  /** Лоиҳаи СОБИТ — саҳифаи `/construction/projects/{id}/tasks`. */
  lockedProject?: string;
  /** Номи лоиҳа барои сарлавҳа, агар аллакай маълум бошад. */
  lockedProjectName?: string;
  /** Санаи «имрӯз» — барои тести ДЕТЕРМИНИСТӢ. */
  today?: string;
}

/** Натиҷаи амали гурӯҳӣ: чанд иҷро шуд ва чанд не. */
interface BulkOutcome {
  done: number;
  failed: number;
  /** Аввалин хато — маҳз он ба корбар нишон дода мешавад. */
  error: unknown;
}

const PAGE_SIZE_OPTIONS = [25, 50, 100];

export function TaskListView({
  api: injected,
  lockedProject,
  lockedProjectName,
  today = todayIso(),
}: TaskListViewProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const api = useMemo(
    () => injected ?? resolveConstructionWorkApi(client),
    [injected, client]
  );

  const canView = hasPermission(WORK_PERMISSIONS.view);
  const canManage = hasPermission(WORK_PERMISSIONS.manage);
  const canArchive = hasPermission(WORK_PERMISSIONS.archive);

  const list = useTaskList(canView ? api : null, lockedProject);
  const projects = useProjectOptions(client, canView && lockedProject === undefined);
  const users = useUserOptions(client, canView);

  // --- интихоби гурӯҳӣ -------------------------------------------------------
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<string>("");
  const [bulkReason, setBulkReason] = useState("");
  const [bulkDialog, setBulkDialog] = useState<"transition" | "archive" | null>(null);
  const [bulkOutcome, setBulkOutcome] = useState<BulkOutcome | null>(null);

  // *** ЧАРО КАЛИДИ САТРӢ, НА ХУДИ МАССИВ ***
  // `list.items` дар ҳар render массиви НАВ аст (`data?.results ?? []`).
  // Вобастагии `useMemo`/`useEffect` ба он маънои «ҳар render нав» -> effect
  // ҳар render setState мекард -> render аз нав … — ҳалқаи беохир, ки тестро
  // мешинонад ва дар браузер tab-ро мехӯрад. Калиди сатрӣ танҳо ҳангоми
  // тағйири ВОҚЕИИ маҷмӯа иваз мешавад.
  const visibleKey = list.items.map((row) => row.id).join(",");
  const visibleIds = useMemo(
    () => (visibleKey === "" ? [] : visibleKey.split(",")),
    [visibleKey]
  );

  // Интихоб пас аз ҳар навшавии рӯйхат ба сатрҳои НАМОЁН маҳдуд мешавад:
  // вагарна корбар вазифаеро «интихобшуда» медошт, ки дигар дар экран нест ва
  // амали гурӯҳӣ ба сатри ноаён мерафт.
  useEffect(() => {
    setSelected((previous) => {
      const kept = previous.filter((id) => visibleIds.includes(id));
      // Истиноди ПЕШИНА бармегардад, агар чизе иваз нашуда бошад — вагарна
      // `setState` ҳар маротиба render-и навро ба вуҷуд меовард.
      return kept.length === previous.length ? previous : kept;
    });
  }, [visibleIds]);

  const toggleRow = useCallback((id: string) => {
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
    );
  }, []);

  const allSelected = visibleIds.length > 0 && selected.length === visibleIds.length;
  const toggleAll = useCallback(() => {
    setSelected(allSelected ? [] : visibleIds);
  }, [allSelected, visibleIds]);

  const selectedRows = useMemo(
    () => list.items.filter((row) => selected.includes(row.id)),
    [list.items, selected]
  );

  // --- амали гурӯҳӣ ----------------------------------------------------------
  const runBulk = useCallback(
    async (
      rows: readonly ConstructionTaskListItem[],
      action: (row: ConstructionTaskListItem) => Promise<unknown>
    ): Promise<BulkOutcome> => {
      let done = 0;
      let failed = 0;
      let error: unknown = null;
      // ПАИҲАМ, на `Promise.all`: даҳ дархости ҳамзамон ба ҳамон ҷадвал қулфи
      // сатрҳоро дароз мекунад ва `stale_version`-и сунъӣ месозад.
      for (const row of rows) {
        try {
          await action(row);
          done += 1;
        } catch (raised: unknown) {
          failed += 1;
          if (error === null) error = raised;
        }
      }
      return { done, failed, error };
    },
    []
  );

  const bulkTransition = useConstructionMutation(async () => {
    if (api === null) throw new Error("construction api is not wired");
    const status = bulkStatus as ConstructionTaskStatus;
    const outcome = await runBulk(selectedRows, (row) =>
      api.tasks.transition(
        row.id,
        { expected_version: row.row_version, to_status: status, reason: bulkReason },
        row.row_version
      )
    );
    // Хатои аввал баъд аз ҳисоб бароварда мешавад, то диалоги 409 (агар он
    // `stale_version` бошад) ҳамон тавр кушода шавад, ки барои як сатр.
    if (outcome.failed > 0 && outcome.error !== null) {
      setBulkOutcome(outcome);
      throw outcome.error;
    }
    return outcome;
  });

  const bulkArchive = useConstructionMutation(async () => {
    if (api === null) throw new Error("construction api is not wired");
    const outcome = await runBulk(selectedRows, (row) =>
      api.tasks.archive(
        row.id,
        { expected_version: row.row_version, reason: bulkReason },
        row.row_version
      )
    );
    if (outcome.failed > 0 && outcome.error !== null) {
      setBulkOutcome(outcome);
      throw outcome.error;
    }
    return outcome;
  });

  const activeBulk = bulkDialog === "archive" ? bulkArchive : bulkTransition;

  const closeBulk = useCallback(() => {
    setBulkDialog(null);
    setBulkReason("");
    activeBulk.reset();
  }, [activeBulk]);

  const confirmBulk = useCallback(() => {
    const runner = bulkDialog === "archive" ? bulkArchive : bulkTransition;
    void runner.mutate().then((result) => {
      if (result.status !== "success") return;
      setBulkOutcome(result.data);
      setBulkDialog(null);
      setBulkReason("");
      setSelected([]);
      list.reload();
    });
  }, [bulkDialog, bulkArchive, bulkTransition, list]);

  // --- гейтҳо ---------------------------------------------------------------
  if (!canView) {
    return (
      <ConstructionErrorState
        variant="forbidden"
        requiredPermission={WORK_PERMISSIONS.view}
      />
    );
  }

  if (api === null) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        hint={t("construction.common.errorHint")}
        onRetry={list.reload}
      />
    );
  }

  const viewMode: TaskViewMode = isTaskViewMode(String(list.filters.view))
    ? (String(list.filters.view) as TaskViewMode)
    : "list";

  const headerTitle =
    lockedProject === undefined
      ? t("construction.tasks.title")
      : `${t("construction.tasks.title")} — ${lockedProjectName ?? lockedProject}`;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={headerTitle}
        subtitle={t("construction.tasks.subtitle")}
        titleId="construction-tasks-title"
        actions={
          canManage ? (
            <Link href={taskRoutes.create} className="bh-btn" data-variant="primary">
              <IconAdd size={16} />
              {t("construction.tasks.createTitle")}
            </Link>
          ) : null
        }
        meta={
          <span>
            {t("construction.common.total")}: {list.count}
          </span>
        }
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <>
            <ConstructionField
              label={t("construction.common.search")}
              htmlFor="construction-task-search"
              style={{ flex: "1 1 220px" }}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="construction-task-search"
                  type="search"
                  value={String(list.filters.search)}
                  placeholder={t("construction.common.searchPlaceholder")}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => list.setFilters({ search: event.target.value })}
                />
              )}
            </ConstructionField>

            <ViewSwitcher
              value={viewMode}
              onChange={(next) => list.setFilters({ view: next })}
            />
          </>
        }
      >
        {lockedProject === undefined ? (
          <ConstructionField
            label={t("construction.common.selectProject")}
            htmlFor="construction-task-filter-project"
            hint={projects.failed ? t("construction.common.errorHint") : undefined}
          >
            {({ describedBy, invalid }) => (
              <select
                id="construction-task-filter-project"
                value={String(list.filters.project)}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => list.setFilters({ project: event.target.value })}
              >
                <option value="">{t("construction.common.all")}</option>
                {projects.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
        ) : null}

        <ConstructionField
          label={t("construction.tasks.filter.status")}
          htmlFor="construction-task-filter-status"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-task-filter-status"
              value={String(list.filters.status)}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("construction.common.all")}</option>
              {TASK_STATUS_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.taskStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.filter.priority")}
          htmlFor="construction-task-filter-priority"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-task-filter-priority"
              value={String(list.filters.priority)}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => list.setFilters({ priority: event.target.value })}
            >
              <option value="">{t("construction.common.all")}</option>
              {TASK_PRIORITY_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.taskPriority.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.filter.responsible")}
          htmlFor="construction-task-filter-responsible"
          hint={users.failed ? t("construction.common.errorHint") : undefined}
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-task-filter-responsible"
              value={String(list.filters.responsible_user)}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => list.setFilters({ responsible_user: event.target.value })}
            >
              <option value="">{t("construction.common.all")}</option>
              {users.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <OrderingControl
          value={String(list.filters.ordering)}
          onChange={(next) => list.setFilters({ ordering: next })}
        />

        <label className="row" style={{ gap: 8, alignItems: "center", fontSize: 13 }}>
          <input
            type="checkbox"
            checked={Boolean(list.filters.include_archived)}
            onChange={(event) => list.setFilters({ include_archived: event.target.checked })}
          />
          {t("construction.common.includeArchived")}
        </label>
      </ConstructionFilters>

      {selected.length > 0 && (canManage || canArchive) ? (
        <BulkBar
          count={selected.length}
          canManage={canManage}
          canArchive={canArchive}
          status={bulkStatus}
          onStatusChange={setBulkStatus}
          onTransition={() => setBulkDialog("transition")}
          onArchive={() => setBulkDialog("archive")}
          onClear={() => setSelected([])}
        />
      ) : null}

      {bulkOutcome !== null ? (
        <p
          role="status"
          data-testid="construction-bulk-outcome"
          style={{
            margin: 0,
            padding: 10,
            borderRadius: 8,
            background: constructionColors.surfaceMuted,
            fontSize: 13,
          }}
        >
          {t("construction.common.total")}: {bulkOutcome.done}/
          {bulkOutcome.done + bulkOutcome.failed}
          {bulkOutcome.failed > 0 ? ` — ${errors.message(bulkOutcome.error)}` : ""}
        </p>
      ) : null}

      <TaskListBody
        items={list.items}
        loading={list.loading}
        error={list.error}
        hasFilters={list.hasActiveFilters}
        viewMode={viewMode}
        today={today}
        selected={selected}
        allSelected={allSelected}
        onToggleRow={toggleRow}
        onToggleAll={toggleAll}
        selectable={canManage || canArchive}
        onRetry={list.reload}
        canCreate={canManage}
      />

      {list.count > list.pageSize ? (
        <nav
          className="row"
          aria-label={t("construction.common.page")}
          style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}
        >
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
          <span style={{ fontSize: 12, color: constructionColors.textMuted, fontVariantNumeric: "tabular-nums" }}>
            {list.page} / {list.pageCount}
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
          <label className="row" style={{ gap: 6, alignItems: "center", fontSize: 13 }}>
            <span>{t("construction.common.showing")}</span>
            <select
              value={list.pageSize}
              onChange={(event) => list.setPageSize(Number(event.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </nav>
      ) : null}

      <ConstructionDialog
        open={bulkDialog !== null}
        danger={bulkDialog === "archive"}
        title={
          bulkDialog === "archive"
            ? t("construction.tasks.archiveTitle")
            : t("construction.tasks.transitionTitle")
        }
        message={`${t("construction.common.selected")}: ${selected.length}`}
        pending={activeBulk.loading}
        error={activeBulk.error === null ? null : errors.message(activeBulk.error)}
        confirmDisabled={bulkDialog === "transition" && bulkStatus === ""}
        onConfirm={confirmBulk}
        onCancel={closeBulk}
      >
        <ConstructionField
          label={t("construction.tasks.history.field.reason")}
          htmlFor="construction-bulk-reason"
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-bulk-reason"
              rows={3}
              value={bulkReason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setBulkReason(event.target.value)}
            />
          )}
        </ConstructionField>
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={activeBulk.error}
        onReload={() => {
          activeBulk.reset();
          list.reload();
        }}
        onDismiss={() => activeBulk.reset()}
      />
    </div>
  );
}

// =============================================================================
// Намудҳо
// =============================================================================

/**
 * Калиди i18n барои ҳар намуд.
 *
 * `list` калиди ХУДРО надорад ва қасдан аз `timeline` мегирад: он ҷо ҳамон
 * матн («Ҷадвал»/«Таблица»/«Table») аллакай ҳаст ва такрори он ду тарҷумаи
 * ҷудогонаро месохт, ки бо мурури вақт аз ҳам дур мешуданд.
 */
const VIEW_MODE_KEYS: Readonly<Record<TaskViewMode, string>> = {
  list: "construction.timeline.view.table",
  board: "construction.tasks.view.board",
  calendar: "construction.tasks.view.calendar",
};

function ViewSwitcher({
  value,
  onChange,
}: {
  value: TaskViewMode;
  onChange: (next: TaskViewMode) => void;
}) {
  const { t } = useLocale();
  return (
    <div
      role="group"
      aria-label={t("construction.timeline.viewSwitch")}
      className="bhc-segmented"
    >
      {(["list", "board", "calendar"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          data-testid={`construction-task-view-${mode}`}
          onClick={() => onChange(mode)}
        >
          {t(VIEW_MODE_KEYS[mode])}
        </button>
      ))}
    </div>
  );
}

/**
 * Калиди номи майдони тартиб.
 *
 * ҲАМАИ панҷ майдон аз `views_task.ordering_fields` гирифта шудаанд ва ҳар яке
 * калиди МАВҶУДАи луғатро мегирад — калиди наве барои «тартиб» сохта нашуд.
 */
const ORDERING_LABEL_KEYS: Readonly<Record<(typeof TASK_ORDERING_FIELDS)[number], string>> = {
  created_at: "construction.common.createdAt",
  planned_end_date: "construction.tasks.field.plannedEndDate",
  planned_start_date: "construction.tasks.field.plannedStartDate",
  status: "construction.common.status",
  progress_percent: "construction.tasks.field.progressPercent",
};

/**
 * Майдони тартиб + самт.
 *
 * ЧАРО ДУ УНСУР ВА НА ЯК `<select>`-и даҳгона: рӯйхати «сана ↑ / сана ↓ /
 * ҳолат ↑ …» бо ҳар майдони нав ду маротиба дароз мешавад ва хондани он бо
 * screen reader азобовар аст. Майдон ва самт мафҳумҳои ҷудоянд.
 */
function OrderingControl({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useLocale();
  const descending = value.startsWith("-");
  const field = descending ? value.slice(1) : value;
  const known = (TASK_ORDERING_FIELDS as readonly string[]).includes(field)
    ? (field as (typeof TASK_ORDERING_FIELDS)[number])
    : "created_at";

  return (
    <div className="row" style={{ gap: 6, alignItems: "flex-end" }}>
      <ConstructionField label={t("construction.common.sort")} htmlFor="construction-task-ordering">
        {({ describedBy, invalid }) => (
          <select
            id="construction-task-ordering"
            value={known}
            aria-describedby={describedBy}
            style={controlStyle(invalid)}
            onChange={(event) => onChange(`${descending ? "-" : ""}${event.target.value}`)}
          >
            {TASK_ORDERING_FIELDS.map((item) => (
              <option key={item} value={item}>
                {t(ORDERING_LABEL_KEYS[item])}
              </option>
            ))}
          </select>
        )}
      </ConstructionField>
      <button
        type="button"
        className="bh-btn"
        data-variant="secondary"
        data-icon-only="true"
        aria-pressed={descending}
        aria-label={t("construction.common.sortOrder")}
        data-testid="construction-task-ordering-direction"
        onClick={() => onChange(`${descending ? "" : "-"}${known}`)}
      >
        {descending ? <IconDown size={16} /> : <IconUp size={16} />}
      </button>
    </div>
  );
}

function BulkBar({
  count,
  canManage,
  canArchive,
  status,
  onStatusChange,
  onTransition,
  onArchive,
  onClear,
}: {
  count: number;
  canManage: boolean;
  canArchive: boolean;
  status: string;
  onStatusChange: (value: string) => void;
  onTransition: () => void;
  onArchive: () => void;
  onClear: () => void;
}) {
  const { t } = useLocale();
  return (
    <section
      aria-label={t("construction.common.actions")}
      data-testid="construction-task-bulk-bar"
      className="row"
      style={{
        ...panelStyle,
        padding: "10px 14px",
        background: constructionColors.surfaceMuted,
        gap: 10,
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <strong style={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
        {t("construction.common.selected")}: {count}
      </strong>

      {canManage ? (
        <>
          <label htmlFor="construction-bulk-status" style={srOnly}>
            {t("construction.tasks.transition.field.toStatus")}
          </label>
          <select
            id="construction-bulk-status"
            value={status}
            style={{ width: "auto", minWidth: 180 }}
            onChange={(event) => onStatusChange(event.target.value)}
          >
            <option value="">{t("construction.common.select")}</option>
            {TASK_STATUS_OPTIONS.map((code) => (
              <option key={code} value={code}>
                {t(`construction.taskStatus.${code}`)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            disabled={status === ""}
            onClick={onTransition}
          >
            {t("construction.common.apply")}
          </button>
        </>
      ) : null}

      {canArchive ? (
        <button type="button" className="bh-btn" data-variant="secondary" onClick={onArchive}>
          {t("construction.common.archive")}
        </button>
      ) : null}

      <button type="button" className="bh-btn" data-variant="ghost" onClick={onClear}>
        {t("construction.common.clear")}
      </button>
    </section>
  );
}

interface TaskListBodyProps {
  items: readonly ConstructionTaskListItem[];
  loading: boolean;
  error: unknown;
  hasFilters: boolean;
  viewMode: TaskViewMode;
  today: string;
  selected: readonly string[];
  allSelected: boolean;
  selectable: boolean;
  canCreate: boolean;
  onToggleRow: (id: string) => void;
  onToggleAll: () => void;
  onRetry: () => void;
}

function TaskListBody(props: TaskListBodyProps) {
  const { t } = useLocale();
  const errors = useConstructionError();
  const { items, loading, error, hasFilters, viewMode } = props;

  if (loading && items.length === 0) return <ConstructionLoadingState rows={5} />;

  if (error !== null && error !== undefined) {
    const variant = errors.isConflict(error)
      ? "error"
      : errors.isBusinessRule(error)
        ? "businessRule"
        : "error";
    return (
      <ConstructionErrorState
        variant={variant}
        message={errors.message(error)}
        requestId={errors.requestId(error)}
        requiredPermission={errors.requiredPermission(error)}
        onRetry={props.onRetry}
      />
    );
  }

  if (items.length === 0) {
    return (
      <ConstructionEmptyState
        variant={hasFilters ? "noResults" : "empty"}
        title={hasFilters ? undefined : t("construction.tasks.emptyTitle")}
        hint={hasFilters ? undefined : t("construction.tasks.emptyHint")}
        action={
          props.canCreate && !hasFilters ? (
            <Link href={taskRoutes.create} className="bh-btn" data-variant="primary">
              <IconAdd size={16} />
              {t("construction.tasks.createTitle")}
            </Link>
          ) : null
        }
      />
    );
  }

  if (viewMode === "board") return <TaskBoard items={items} today={props.today} />;
  if (viewMode === "calendar") return <TaskCalendar items={items} today={props.today} />;
  return <TaskTable {...props} />;
}

/** Ҷадвал — намуди пешфарз ва ягона намуде, ки интихоби гурӯҳӣ дорад. */
function TaskTable({
  items,
  today,
  selected,
  allSelected,
  selectable,
  onToggleRow,
  onToggleAll,
}: TaskListBodyProps) {
  const { t } = useLocale();
  const label = (key: string) => (
    <span className="bhc-cell-label" aria-hidden="true">
      {t(key)}
    </span>
  );
  return (
    <div className="bhc-table-wrap">
      <table className="bhc-table">
        <caption style={srOnly}>{t("construction.tasks.title")}</caption>
        <thead>
          <tr>
            {selectable ? (
              <th scope="col" style={{ width: 40 }}>
                <label style={srOnly} htmlFor="construction-task-select-all">
                  {t("construction.common.selectAll")}
                </label>
                <input
                  id="construction-task-select-all"
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleAll}
                />
              </th>
            ) : null}
            <th scope="col">
              {t("construction.tasks.field.title")}
            </th>
            <th scope="col">
              {t("construction.tasks.field.status")}
            </th>
            <th scope="col">
              {t("construction.tasks.field.priority")}
            </th>
            <th scope="col">
              {t("construction.tasks.field.plannedEndDate")}
            </th>
            <th scope="col">
              {t("construction.tasks.field.responsibleUser")}
            </th>
            <th scope="col">
              {t("construction.tasks.field.progressPercent")}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => {
            const overdue = isTaskOverdue(row.planned_end_date, row.status, today);
            return (
              <tr key={row.id} data-testid="construction-task-row" data-task-id={row.id}>
                {selectable ? (
                  <td>
                    <label style={srOnly} htmlFor={`construction-task-select-${row.id}`}>
                      {row.title}
                    </label>
                    <input
                      id={`construction-task-select-${row.id}`}
                      type="checkbox"
                      checked={selected.includes(row.id)}
                      onChange={() => onToggleRow(row.id)}
                    />
                  </td>
                ) : null}
                <td>
                  {label("construction.tasks.field.title")}
                  <Link
                    href={taskRoutes.detail(row.id)}
                    className="bhc-focusable"
                    style={{ fontWeight: 600, color: constructionColors.text }}
                  >
                    {row.title}
                  </Link>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {row.project_name}
                    {row.wbs_node_code ? ` · ${row.wbs_node_code}` : ""}
                    {row.location_label ? ` · ${row.location_label}` : ""}
                  </div>
                  {row.archived_at !== null ? (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {t("construction.common.archived")}
                    </span>
                  ) : null}
                </td>
                <td>
                  {label("construction.tasks.field.status")}
                  <ConstructionStatusBadge code={row.status} namespace="construction.taskStatus" />
                </td>
                <td>
                  {label("construction.tasks.field.priority")}
                  <ConstructionPriorityBadge
                    code={row.priority}
                    namespace="construction.taskPriority"
                  />
                </td>
                <td>
                  {label("construction.tasks.field.plannedEndDate")}
                  {row.planned_end_date === null ? (
                    <span className="muted">{t("construction.common.noDate")}</span>
                  ) : (
                    <time dateTime={row.planned_end_date}>{row.planned_end_date}</time>
                  )}
                  {overdue ? (
                    <span
                      data-testid="construction-task-overdue"
                      style={{ color: constructionColors.danger, fontSize: 12, marginInlineStart: 6 }}
                    >
                      {t("construction.tasks.overdueBadge")}
                    </span>
                  ) : null}
                </td>
                <td>
                  {label("construction.tasks.field.responsibleUser")}
                  {row.responsible_user_name === "" ? (
                    <span className="muted">{t("construction.common.none")}</span>
                  ) : (
                    row.responsible_user_name
                  )}
                </td>
                <td style={{ minWidth: 160 }}>
                  {label("construction.tasks.field.progressPercent")}
                  <ConstructionProgressBar
                    value={row.progress_percent}
                    label={t("construction.tasks.field.progressPercent")}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Тахта — сутунҳо аз рӯи ҳолат; сутуни ХОЛӢ низ мемонад. */
function TaskBoard({
  items,
  today,
}: {
  items: readonly ConstructionTaskListItem[];
  today: string;
}) {
  const { t } = useLocale();
  const grouped = useMemo(() => {
    const map = new Map<string, ConstructionTaskListItem[]>();
    for (const status of TASK_BOARD_COLUMNS) map.set(status, []);
    for (const row of items) {
      // Ҳолати берун аз сутунҳо (`cancelled`) сутуни худро НАМЕСОЗАД — вагарна
      // тахта ҳангоми пайдо шудани ҳолати нави backend худсарона мешуд.
      const bucket = map.get(row.status);
      if (bucket) bucket.push(row);
    }
    return map;
  }, [items]);

  return (
    <div
      data-testid="construction-task-board"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
        gap: 12,
        alignItems: "start",
      }}
    >
      {TASK_BOARD_COLUMNS.map((status) => {
        const rows = grouped.get(status) ?? [];
        return (
          <section
            key={status}
            aria-label={t(`construction.taskStatus.${status}`)}
            data-status={status}
            style={{ ...panelStyle, padding: 10, background: constructionColors.surfaceMuted, minWidth: 0 }}
          >
            <header className="row" style={{ justifyContent: "space-between", gap: 8 }}>
              <ConstructionStatusBadge code={status} namespace="construction.taskStatus" />
              <span
                className="muted"
                style={{
                  fontSize: 12,
                  fontVariantNumeric: "tabular-nums",
                  background: constructionColors.surfaceSunken,
                  borderRadius: 999,
                  padding: "0 8px",
                  lineHeight: "20px",
                }}
              >
                {rows.length}
              </span>
            </header>
            <ul className="stack" style={{ listStyle: "none", margin: "10px 0 0", padding: 0, gap: 8 }}>
              {rows.map((row) => (
                <li
                  key={row.id}
                  style={{
                    border: `1px solid ${constructionColors.border}`,
                    borderRadius: 6,
                    background: constructionColors.surface,
                    padding: "10px 12px",
                  }}
                >
                  <Link
                    href={taskRoutes.detail(row.id)}
                    className="bhc-focusable"
                    style={{ fontWeight: 600, color: constructionColors.text }}
                  >
                    {row.title}
                  </Link>
                  <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                    <ConstructionPriorityBadge
                      code={row.priority}
                      namespace="construction.taskPriority"
                      withLevel={false}
                    />
                    {isTaskOverdue(row.planned_end_date, row.status, today) ? (
                      <span style={{ color: constructionColors.danger, fontSize: 12 }}>
                        {t("construction.tasks.overdueBadge")}
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
              {rows.length === 0 ? (
                <li className="muted" style={{ fontSize: 12 }}>
                  {t("construction.common.none")}
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Тақвим аз рӯи `planned_end_date`.
 *
 * *** МАҲДУДИЯТИ ОШКОРО ***
 * Тақвим танҳо сатрҳои САҲИФАИ ҶОРӢ-ро мебинад: backend филтри «сана аз/то»
 * надорад (`filterset_fields` танҳо майдонҳои дақиқ дорад), бинобар ин
 * дархости «ҳамаи вазифаҳои моҳ» вуҷуд надорад. Сохтани он дар frontend
 * маънои кашидани ҳамаи саҳифаҳоро дошт. Барои ҳамин зери тақвим огоҳии
 * ошкоро меистад — «пинҳонкории» шумораи воқеӣ хатарноктар мебуд.
 */
function TaskCalendar({
  items,
  today,
}: {
  items: readonly ConstructionTaskListItem[];
  today: string;
}) {
  const { t } = useLocale();
  const [month, setMonth] = useState(() => today.slice(0, 7));

  const byDay = useMemo(() => {
    const map = new Map<string, ConstructionTaskListItem[]>();
    for (const row of items) {
      const day = row.planned_end_date;
      if (day === null || day === "") continue;
      const bucket = map.get(day);
      if (bucket) bucket.push(row);
      else map.set(day, [row]);
    }
    return map;
  }, [items]);

  const days = useMemo(() => monthDays(month), [month]);
  const undated = items.filter((row) => row.planned_end_date === null);

  return (
    <section
      aria-label={t("construction.tasks.view.calendar")}
      data-testid="construction-task-calendar"
    >
      <header className="row" style={{ gap: 8, alignItems: "center", marginBottom: 10 }}>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <IconChevronLeft size={14} />
          {t("construction.common.previous")}
        </button>
        <strong style={{ fontVariantNumeric: "tabular-nums" }}>{month}</strong>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          {t("construction.common.next")}
          <IconChevronRight size={14} />
        </button>
      </header>

      <ul
        className="stack"
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
          gap: 8,
        }}
      >
        {days.map((day) => {
          const rows = byDay.get(day) ?? [];
          return (
            <li
              key={day}
              data-day={day}
              style={{
                border: `1px solid ${day === today ? constructionColors.accent : constructionColors.border}`,
                boxShadow: day === today ? `inset 0 0 0 1px ${constructionColors.accent}` : undefined,
                borderRadius: 8,
                background: constructionColors.surface,
                padding: 8,
                minHeight: 72,
              }}
            >
              <div className="row" style={{ justifyContent: "space-between" }}>
                <time dateTime={day} style={{ fontSize: 12, fontWeight: 600 }}>
                  {day.slice(8)}
                </time>
                {rows.length > 0 ? <span className="muted" style={{ fontSize: 12 }}>{rows.length}</span> : null}
              </div>
              <ul className="stack" style={{ listStyle: "none", margin: "4px 0 0", padding: 0, gap: 4 }}>
                {rows.map((row) => (
                  <li key={row.id} style={{ fontSize: 12 }}>
                    <Link href={taskRoutes.detail(row.id)} className="bhc-focusable">
                      {row.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>

      {undated.length > 0 ? (
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
          {t("construction.common.noDate")}: {undated.length}
        </p>
      ) : null}

      {/* Огоҳии ошкоро: тақвим танҳо сатрҳои САҲИФАИ ҶОРӢ-ро дорад. */}
      <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        {t("construction.common.showing")}: {items.length}
      </p>
    </section>
  );
}

/** Ҳамаи рӯзҳои моҳ `"YYYY-MM"` ҳамчун `"YYYY-MM-DD"`. */
export function monthDays(month: string): string[] {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7));
  if (!Number.isFinite(year) || !Number.isFinite(index) || index < 1 || index > 12) return [];
  // `new Date(year, index, 0)` рӯзи ОХИРини моҳи `index` аст (моҳ аз 1).
  const total = new Date(year, index, 0).getDate();
  const result: string[] = [];
  for (let day = 1; day <= total; day += 1) {
    result.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  return result;
}

/** Моҳро бо қадами додашуда мегардонад (`"2026-01"` -> `"2025-12"`). */
export function shiftMonth(month: string, step: number): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7));
  if (!Number.isFinite(year) || !Number.isFinite(index)) return month;
  const total = year * 12 + (index - 1) + step;
  const nextYear = Math.floor(total / 12);
  const nextIndex = total - nextYear * 12 + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextIndex).padStart(2, "0")}`;
}

