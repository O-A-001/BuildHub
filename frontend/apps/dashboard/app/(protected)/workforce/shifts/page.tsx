"use client";

// Бастҳо ва қолибҳои баст (Phase 8.5).
//
// * `planned_start/end`-ро СЕРВЕР аз template+date ҳисоб мекунад;
// * басти шабона (`crosses_midnight`) САНАИ ОҒОЗро асос мегирад;
// * bulk-schedule идемпотентист: слоти банд skip мешавад (reason=busy), на
//   хато — натиҷаи created/skipped ошкоро нишон дода мешавад.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  WORK_SHIFT_STATUSES,
  type ShiftBulkScheduleResult,
  type ShiftTemplate,
  type WorkShift,
  type WorkShiftStatus,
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
  clockText,
  controlStyle,
  dateTimeText,
  isForbiddenError,
  shortId,
  useWorkforceError,
  useWorkforceList,
  useWorkforceMutation,
  useWorkforceQuery,
  type WorkforceColumn,
} from "../../../features/workforce/operations";

const MANAGE_ATTENDANCE = "workforce.manage_attendance";

/** Санаҳои воридшударо ба рӯйхати ISO тоза мекунад (вергул/сатри нав). */
function parseBulkDates(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const piece of raw.split(/[\n,;]+/)) {
    const value = piece.trim();
    if (value === "" || seen.has(value)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

function ShiftsContent() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canManage = hasPermission(MANAGE_ATTENDANCE);

  // --- қолибҳо (барои select ва ҷадвали поён) --------------------------------
  const templates = useWorkforceQuery(
    () => client.workforce.shiftTemplates.list({ page_size: 100 }),
    { deps: [] }
  );
  const templateRows: ShiftTemplate[] = templates.data?.results ?? [];

  // --- рӯйхати бастҳо --------------------------------------------------------
  const list = useWorkforceList<WorkShift, {
    status: string;
    project: string;
    date: string;
    team: string;
  }>({
    defaults: { status: "", project: "", date: "", team: "" },
    fetch: (params) =>
      client.workforce.shifts.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status as WorkShiftStatus }),
        ...(params.project === "" ? {} : { project: params.project }),
        ...(params.date === "" ? {} : { date: params.date }),
        ...(params.team === "" ? {} : { team: params.team }),
      }),
  });

  // --- басти нав --------------------------------------------------------------
  const [createOpen, setCreateOpen] = useState(false);
  const [newProject, setNewProject] = useState("");
  const [newTemplate, setNewTemplate] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newWorker, setNewWorker] = useState("");

  const create = useWorkforceMutation(
    () =>
      client.workforce.shifts.create({
        project: newProject,
        template: newTemplate,
        date: newDate,
        ...(newWorker === "" ? {} : { worker: newWorker }),
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setNewProject("");
        setNewTemplate("");
        setNewDate("");
        setNewWorker("");
        list.reload();
      },
    }
  );

  // --- қолиби нав -------------------------------------------------------------
  const [templateOpen, setTemplateOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplStart, setTplStart] = useState("");
  const [tplEnd, setTplEnd] = useState("");
  const [tplBreak, setTplBreak] = useState("0");
  const [tplGrace, setTplGrace] = useState("0");
  const [tplNight, setTplNight] = useState(false);

  const createTemplate = useWorkforceMutation(
    () =>
      client.workforce.shiftTemplates.create({
        name: tplName,
        start_time: tplStart,
        end_time: tplEnd,
        break_minutes: Number(tplBreak),
        grace_minutes: Number(tplGrace),
        crosses_midnight: tplNight,
      }),
    {
      onSuccess: () => {
        setTemplateOpen(false);
        setTplName("");
        setTplStart("");
        setTplEnd("");
        setTplBreak("0");
        setTplGrace("0");
        setTplNight(false);
        templates.reload();
      },
    }
  );

  // --- нақшаи дастаҷамъӣ ------------------------------------------------------
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTeam, setBulkTeam] = useState("");
  const [bulkProject, setBulkProject] = useState("");
  const [bulkTemplate, setBulkTemplate] = useState("");
  const [bulkDatesRaw, setBulkDatesRaw] = useState("");
  const [bulkResult, setBulkResult] = useState<ShiftBulkScheduleResult | null>(null);

  const bulk = useWorkforceMutation(
    () =>
      client.workforce.shifts.bulkSchedule({
        team: bulkTeam,
        project: bulkProject,
        template: bulkTemplate,
        dates: parseBulkDates(bulkDatesRaw),
      }),
    {
      onSuccess: (result) => {
        setBulkResult(result);
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<WorkforceColumn<WorkShift>> = [
    {
      key: "date",
      header: t("workforce.common.field.date"),
      render: (row) => row.date,
    },
    {
      key: "target",
      header: t("workforce.common.field.worker"),
      // Ном/рақам, на UUID: serializer `worker_display`/`worker_number` ва
      // `team_code`/`team_name`-ро медиҳад (ҳамаашон аз `select_related`).
      // UUID танҳо дар `title` барои дастгирӣ мемонад.
      render: (row) =>
        row.worker !== null ? (
          <span title={row.worker}>
            {row.worker_display ?? row.worker_number ?? shortId(row.worker)}
          </span>
        ) : row.team !== null ? (
          <span title={row.team}>
            {`${t("workforce.teams.singular")}: ${row.team_code ?? shortId(row.team)}${
              row.team_name === null || row.team_name === undefined ? "" : ` — ${row.team_name}`
            }`}
          </span>
        ) : (
          t("workforce.common.notSet")
        ),
    },
    {
      key: "template",
      header: t("workforce.shiftTemplates.title"),
      render: (row) => {
        const template = templateRows.find((item) => item.id === row.template);
        const night = template?.crosses_midnight === true;
        return (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <span>{row.template_name}</span>
            {night ? (
              <WorkforceStatusBadge
                label={t("workforce.shiftTemplates.crossesMidnight")}
                tone="accent"
                withDot={false}
              />
            ) : null}
          </span>
        );
      },
    },
    {
      key: "planned_start",
      header: t("workforce.shifts.plannedStart"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.planned_start, locale),
    },
    {
      key: "planned_end",
      header: t("workforce.shifts.plannedEnd"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.planned_end, locale),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace="workforce.shiftStatus" />
      ),
    },
  ];

  const templateColumns: ReadonlyArray<WorkforceColumn<ShiftTemplate>> = [
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "start",
      header: t("workforce.shiftTemplates.startTime"),
      render: (row) => clockText(row.start_time),
    },
    {
      key: "end",
      header: t("workforce.shiftTemplates.endTime"),
      render: (row) => clockText(row.end_time),
    },
    {
      key: "break",
      header: t("workforce.shiftTemplates.breakMinutes"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => `${row.break_minutes}`,
    },
    {
      key: "grace",
      header: t("workforce.shiftTemplates.graceMinutes"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => `${row.grace_minutes}`,
    },
    {
      key: "night",
      header: t("workforce.shiftTemplates.crossesMidnight"),
      render: (row) =>
        row.crosses_midnight ? (
          <WorkforceStatusBadge
            label={t("workforce.common.yes")}
            tone="accent"
            withDot={false}
          />
        ) : (
          t("workforce.common.no")
        ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.shifts.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.common.nav.shifts") },
        ]}
        actions={
          canManage ? (
            <>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                onClick={() => {
                  createTemplate.reset();
                  setTemplateOpen(true);
                }}
              >
                {t("workforce.shiftTemplates.new")}
              </button>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                onClick={() => {
                  bulk.reset();
                  setBulkResult(null);
                  setBulkOpen(true);
                }}
              >
                {t("workforce.shifts.bulkSchedule")}
              </button>
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                onClick={() => {
                  create.reset();
                  setCreateOpen(true);
                }}
              >
                {t("workforce.shifts.new")}
              </button>
            </>
          ) : undefined
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="shift-status">
          {({ describedBy, invalid }) => (
            <select
              id="shift-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {WORK_SHIFT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`workforce.shiftStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.project")} htmlFor="shift-project">
          {({ describedBy, invalid }) => (
            <input
              id="shift-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            />
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.date")} htmlFor="shift-date">
          {({ describedBy, invalid }) => (
            <input
              id="shift-date"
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
          caption={t("workforce.shifts.title")}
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

      {/* --- қолибҳо ----------------------------------------------------------- */}
      <h2 style={{ margin: "8px 0 0", fontSize: 18 }}>{t("workforce.shiftTemplates.title")}</h2>
      {templates.error !== null ? (
        <WorkforceErrorState
          compact
          message={errors.message(templates.error)}
          requestId={errors.requestId(templates.error)}
          onRetry={templates.reload}
        />
      ) : templateRows.length === 0 && !templates.loading ? (
        <WorkforceEmptyState compact />
      ) : (
        <WorkforceTable
          caption={t("workforce.shiftTemplates.title")}
          columns={templateColumns}
          rows={templateRows}
          rowKey={(row) => row.id}
          loading={templates.loading}
        />
      )}

      {/* --- диалоги басти нав -------------------------------------------------- */}
      <WorkforceDialog
        open={createOpen}
        title={t("workforce.shifts.new")}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={newProject.trim() === "" || newTemplate === "" || newDate === ""}
        onConfirm={() => {
          void create.mutate();
        }}
        onCancel={() => {
          setCreateOpen(false);
          create.reset();
        }}
      >
        <WorkforceField
          label={t("workforce.common.field.project")}
          htmlFor="new-shift-project"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-shift-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newProject}
              onChange={(event) => setNewProject(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.shiftTemplates.title")}
          htmlFor="new-shift-template"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="new-shift-template"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newTemplate}
              onChange={(event) => setNewTemplate(event.target.value)}
            >
              <option value="">{t("workforce.common.notSet")}</option>
              {templateRows.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.date")}
          htmlFor="new-shift-date"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="new-shift-date"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newDate}
              onChange={(event) => setNewDate(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="new-shift-worker">
          {({ describedBy, invalid }) => (
            <input
              id="new-shift-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={newWorker}
              onChange={(event) => setNewWorker(event.target.value)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      {/* --- диалоги қолиби нав ------------------------------------------------- */}
      <WorkforceDialog
        open={templateOpen}
        title={t("workforce.shiftTemplates.new")}
        pending={createTemplate.loading}
        error={createTemplate.error === null ? null : errors.message(createTemplate.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={tplName.trim() === "" || tplStart === "" || tplEnd === ""}
        onConfirm={() => {
          void createTemplate.mutate();
        }}
        onCancel={() => {
          setTemplateOpen(false);
          createTemplate.reset();
        }}
      >
        <WorkforceField label={t("workforce.common.field.name")} htmlFor="tpl-name" required>
          {({ describedBy, invalid }) => (
            <input
              id="tpl-name"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={tplName}
              onChange={(event) => setTplName(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.shiftTemplates.startTime")}
          htmlFor="tpl-start"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="tpl-start"
              type="time"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={tplStart}
              onChange={(event) => setTplStart(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.shiftTemplates.endTime")} htmlFor="tpl-end" required>
          {({ describedBy, invalid }) => (
            <input
              id="tpl-end"
              type="time"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={tplEnd}
              onChange={(event) => setTplEnd(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.shiftTemplates.breakMinutes")} htmlFor="tpl-break">
          {({ describedBy, invalid }) => (
            <input
              id="tpl-break"
              type="number"
              min={0}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={tplBreak}
              onChange={(event) => setTplBreak(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.shiftTemplates.graceMinutes")} htmlFor="tpl-grace">
          {({ describedBy, invalid }) => (
            <input
              id="tpl-grace"
              type="number"
              min={0}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={tplGrace}
              onChange={(event) => setTplGrace(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.shiftTemplates.crossesMidnight")}
          htmlFor="tpl-night"
        >
          {({ describedBy }) => (
            <input
              id="tpl-night"
              type="checkbox"
              aria-describedby={describedBy}
              checked={tplNight}
              onChange={(event) => setTplNight(event.target.checked)}
            />
          )}
        </WorkforceField>
      </WorkforceDialog>

      {/* --- диалоги нақшаи дастаҷамъӣ ------------------------------------------ */}
      <WorkforceDialog
        open={bulkOpen}
        title={t("workforce.shifts.bulkSchedule")}
        pending={bulk.loading}
        error={bulk.error === null ? null : errors.message(bulk.error)}
        confirmLabel={t("workforce.common.action.create")}
        confirmDisabled={
          bulkTeam.trim() === "" ||
          bulkProject.trim() === "" ||
          bulkTemplate === "" ||
          parseBulkDates(bulkDatesRaw).length === 0
        }
        onConfirm={() => {
          void bulk.mutate();
        }}
        onCancel={() => {
          setBulkOpen(false);
          setBulkResult(null);
          bulk.reset();
        }}
      >
        <WorkforceField label={t("workforce.teams.singular")} htmlFor="bulk-team" required>
          {({ describedBy, invalid }) => (
            <input
              id="bulk-team"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={bulkTeam}
              onChange={(event) => setBulkTeam(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.common.field.project")}
          htmlFor="bulk-project"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="bulk-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={bulkProject}
              onChange={(event) => setBulkProject(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.shiftTemplates.title")}
          htmlFor="bulk-template"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="bulk-template"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={bulkTemplate}
              onChange={(event) => setBulkTemplate(event.target.value)}
            >
              <option value="">{t("workforce.common.notSet")}</option>
              {templateRows.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
        <WorkforceField
          label={t("workforce.shifts.bulkDates")}
          htmlFor="bulk-dates"
          hint={t("workforce.shifts.bulkDatesHint")}
          required
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="bulk-dates"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={bulkDatesRaw}
              onChange={(event) => setBulkDatesRaw(event.target.value)}
            />
          )}
        </WorkforceField>

        {bulkResult !== null ? (
          <div className="stack" style={{ gap: 6 }} data-testid="bulk-result">
            <p style={{ margin: 0, fontWeight: 600 }}>
              {`${t("workforce.shifts.bulkCreated")}: ${bulkResult.created.length}`}
            </p>
            <p style={{ margin: 0, fontWeight: 600 }}>
              {`${t("workforce.shifts.bulkSkipped")}: ${bulkResult.skipped.length}`}
            </p>
            {bulkResult.skipped.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
                {bulkResult.skipped.map((row, index) => (
                  <li key={`${row.worker}-${row.date ?? index}`} title={row.worker}>
                    {`${row.worker_display} (${row.worker_number}) · ${row.date ?? ""} · ${
                      row.reason
                    }`}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={create.error}
        onReload={() => {
          create.reset();
          list.reload();
        }}
        onDismiss={create.reset}
      />
    </div>
  );
}

export default function WorkforceShiftsPage() {
  return (
    <WorkforceGuard code="workforce.view_attendance">
      <ShiftsContent />
    </WorkforceGuard>
  );
}
