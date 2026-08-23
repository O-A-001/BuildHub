"use client";

// Танзимоти модули сохтмон: тақвими корӣ, рӯзҳои истисно ва сиёсати лоиҳа.
//
// *** ЧАРО ТАҚВИМ ВА «ТАҚВИМИ ҲАЛШУДА» ДУ БЛОКИ ҶУДОГОНААНД ***
// Танзимот ва натиҷаи он ду чизи ГУНОГУНАНД: `working_days`-и дуруст бо як
// рӯзи идона тамоми ҳафтаро дигар мекунад. `GET calendars/{id}/preview/` маҳз
// он чизеро медиҳад, ки ҳисобкунаки ҷадвал мебинад — бе он нақшакаш танҳо
// баъди сохтани ҷадвал мефаҳмид, ки танзимот нодуруст буд.
//
// *** ЧАРО РӮЗИ ИСТИСНО `expected_version`-и ТАҚВИМро мехоҳад ***
// Рӯзи истисно маънои ТАМОМИ тақвимро иваз мекунад, бинобар ин backend сатри
// тақвимро қулф мекунад ва `row_version`-и онро бумп мекунад
// (`views_schedule.non_working_days`). Фиристодани версияи худи РӮЗ 400 медод.
// Пас аз ҳар илова/ҳазф тақвим АЗ НАВ хонда мешавад — версияи кэшшуда фавран
// кӯҳна мешавад.
//
// *** СИЁСАТИ ЛОИҲА ЧАРО ТАНҲО-ХОНДАНӢ АСТ ***
// `ConstructionProjectSettings` (усули ҷамъи пешрафт, ҳатмӣ будани ҳисоботи
// рӯзона, `stale_progress_days`) дар backend модел ҲАСТ, вале ViewSet ва
// serializer НАДОРАД — дар `urls.py` ҳеҷ роҳе ба он намебарад. Сохтани форма
// барои роҳи мавҷуднабуда маҳз хатогии Phase 4.5 мебуд: гейтҳо сабз, браузер
// 404. Ба ҷои он блок ошкоро мегӯяд, ки танзимот ҳоло дар админ гузошта
// мешавад.

import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { IconAdd } from "@buildhub/ui";
import {
  NON_WORKING_DAY_KINDS,
  type NonWorkingDay,
  type NonWorkingDayKind,
  type WorkingCalendar,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionDialog,
  ConstructionErrorState,
  ConstructionField,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionVersionConflictDialog,
  checkboxStyle,
  constructionColors,
  controlStyle,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
} from "../../../features/construction/shared";
import {
  DocsAsyncState,
  DocsDate,
  DocsTable,
  ProjectSelect,
  type DocsColumn,
} from "../../../features/construction/docs/components/DocsPrimitives";
import {
  DOCS_PERMISSIONS,
  WEEKDAY_INDEXES,
} from "../../../features/construction/docs/constants";
import {
  useCalendarPreview,
  useCalendars,
  useNonWorkingDays,
  useProjectNames,
} from "../../../features/construction/docs/hooks";
import { useDocsText } from "../../../features/construction/docs/messages";

export default function ConstructionSettingsPage() {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const canView = hasPermission(DOCS_PERMISSIONS.view);
  const canPlan = hasPermission(DOCS_PERMISSIONS.plan);

  const [projectId, setProjectId] = useState("");
  const [selected, setSelected] = useState("");
  const [staleError, setStaleError] = useState<unknown>(null);
  const [addingDay, setAddingDay] = useState(false);
  const [dayForm, setDayForm] = useState({
    day: "",
    name: "",
    kind: "holiday",
    is_working: false,
    note: "",
  });

  const projects = useProjectNames(canView);
  const calendars = useCalendars(projectId, canView);
  const days = useNonWorkingDays(selected);
  const preview = useCalendarPreview(selected);

  const rows = calendars.data?.results ?? [];
  const current: WorkingCalendar | null = rows.find((row) => row.id === selected) ?? null;

  const reload = useCallback(() => {
    calendars.reload();
    days.reload();
    preview.reload();
  }, [calendars, days, preview]);

  const saveWorkingDays = useConstructionMutation<[number[]], WorkingCalendar | null>(
    async (workingDays) => {
      if (current === null) return null;
      return client.construction.calendars.update(
        current.id,
        { working_days: workingDays },
        current.row_version
      );
    },
    { onSuccess: () => reload(), onStale: (staleness) => setStaleError(staleness) }
  );

  const addDay = useConstructionMutation<[], NonWorkingDay | null>(
    async () => {
      if (current === null) return null;
      return client.construction.calendars.addNonWorkingDay(
        current.id,
        {
          day: dayForm.day,
          name: dayForm.name,
          kind: dayForm.kind as NonWorkingDayKind,
          is_working: dayForm.is_working,
          note: dayForm.note,
        },
        current.row_version
      );
    },
    {
      onSuccess: () => {
        setAddingDay(false);
        setDayForm({ day: "", name: "", kind: "holiday", is_working: false, note: "" });
        reload();
      },
      onStale: (staleness) => setStaleError(staleness),
      // 409-и ДОМЕН (`duplicate`): такрор кӯмак намекунад — корбар бояд санаи
      // дигар гирад. Диалоги «нав кунед» ин ҷо кушода НАМЕШАВАД.
      onDomainConflict: () => undefined,
    }
  );

  const removeDay = useConstructionMutation<[string], void>(
    async (dayId) => {
      if (current === null) return;
      await client.construction.calendars.removeNonWorkingDay(
        current.id,
        dayId,
        current.row_version
      );
    },
    { onSuccess: () => reload(), onStale: (staleness) => setStaleError(staleness) }
  );

  if (!canView) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader title={dt("construction.settings.title")} />
        <ConstructionErrorState variant="forbidden" requiredPermission={DOCS_PERMISSIONS.view} />
      </div>
    );
  }

  const calendarColumns: ReadonlyArray<DocsColumn<WorkingCalendar>> = [
    {
      key: "code",
      header: t("construction.schedule.calendar.field.code"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant={row.id === selected ? "dark" : "secondary"}
          data-size="sm"
          aria-pressed={row.id === selected}
          onClick={() => setSelected(row.id)}
        >
          {row.code}
        </button>
      ),
    },
    {
      key: "name",
      header: t("construction.schedule.calendar.field.name"),
      render: (row) => row.name,
    },
    {
      key: "project",
      header: t("construction.common.project"),
      hideOnMobile: true,
      // `project === null` маънои тақвими СИРКАТӢ дорад — он ба ҳамаи лоиҳаҳо
      // тааллуқ дорад ва набояд ҳамчун «лоиҳаи номаълум» намоён шавад.
      render: (row) =>
        row.project === null
          ? t("construction.common.all")
          : (projects.names[row.project] ?? row.project),
    },
    {
      key: "timezone",
      header: t("construction.schedule.calendar.field.timezone"),
      hideOnMobile: true,
      render: (row) => row.timezone || t("construction.common.notSet"),
    },
    {
      key: "is_default",
      header: t("construction.schedule.calendar.field.isDefault"),
      render: (row) =>
        row.is_default ? (
          <ConstructionStatusBadge label={t("construction.common.yes")} tone="success" />
        ) : (
          <span className="muted">{t("construction.common.no")}</span>
        ),
    },
  ];

  const dayColumns: ReadonlyArray<DocsColumn<NonWorkingDay>> = [
    { key: "day", header: t("construction.common.today"), render: (row) => <DocsDate value={row.day} /> },
    { key: "name", header: t("construction.common.name"), render: (row) => row.name },
    {
      key: "kind",
      header: t("construction.common.unit"),
      render: (row) => t(`construction.nonWorkingKind.${row.kind}`),
    },
    {
      key: "is_working",
      header: t("construction.schedule.exception.field.isWorking"),
      render: (row) => (row.is_working ? t("construction.common.yes") : t("construction.common.no")),
    },
    {
      key: "actions",
      header: t("construction.common.actions"),
      render: (row) =>
        canPlan ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="sm"
            disabled={removeDay.loading}
            onClick={() => void removeDay.mutate(row.id)}
          >
            {t("construction.common.remove")}
          </button>
        ) : null,
    },
  ];

  const toggleWeekday = (index: number) => {
    if (current === null) return;
    const set = new Set(current.working_days);
    if (set.has(index)) set.delete(index);
    else set.add(index);
    void saveWorkingDays.mutate([...set].sort((a, b) => a - b));
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ConstructionPageHeader
        title={dt("construction.settings.title")}
        subtitle={dt("construction.settings.subtitle")}
      />

      <ConstructionErrorBanner error={saveWorkingDays.error} />
      <ConstructionErrorBanner error={removeDay.error} />

      <section aria-label={dt("construction.settings.calendarsTitle")} className="stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{dt("construction.settings.calendarsTitle")}</h2>

        <div style={{ maxWidth: 340 }}>
          <ProjectSelect
            id="settings-project"
            value={projectId}
            onChange={(value) => {
              setProjectId(value);
              setSelected("");
            }}
            options={projects.options}
            loading={projects.loading}
            loadFailed={projects.options.length === 0 && !projects.loading}
          />
        </div>

        <DocsAsyncState
          loading={calendars.loading}
          error={calendars.error}
          empty={rows.length === 0}
          errorMessage={errors.message(calendars.error)}
          requestId={errors.requestId(calendars.error)}
          requiredPermission={errors.requiredPermission(calendars.error)}
          forbidden={Boolean(errors.requiredPermission(calendars.error))}
          onRetry={calendars.reload}
          filtered={projectId !== ""}
        >
          <DocsTable
            caption={dt("construction.settings.calendarsTitle")}
            columns={calendarColumns}
            rows={rows}
            rowKey={(row) => row.id}
          />
        </DocsAsyncState>
      </section>

      {current !== null ? (
        <>
          {/* --- рӯзҳои корӣ --- */}
          <section
            aria-label={t("construction.schedule.calendar.field.workingDays")}
            style={panelStyle}
            className="stack"
          >
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {t("construction.schedule.calendar.field.workingDays")}
            </h2>
            <div className="row" style={{ gap: 12, flexWrap: "wrap", paddingTop: 8 }}>
              {WEEKDAY_INDEXES.map((index) => (
                <label key={index} className="row" style={{ gap: 6, alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={current.working_days.includes(index)}
                    disabled={!canPlan || saveWorkingDays.loading}
                    onChange={() => toggleWeekday(index)}
                    style={checkboxStyle}
                  />
                  <span>{dt(`construction.settings.weekday.${index}`)}</span>
                </label>
              ))}
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("construction.audit.version")}: {current.row_version}
            </p>
          </section>

          {/* --- рӯзҳои истисно --- */}
          <section
            aria-label={dt("construction.settings.exceptionsTitle")}
            className="stack"
            style={{ gap: 10 }}
          >
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                {dt("construction.settings.exceptionsTitle")}
              </h2>
              {canPlan ? (
                <button type="button" className="bh-btn" data-variant="primary" onClick={() => setAddingDay(true)}>
                  <IconAdd size={16} />
                  {dt("construction.settings.addException")}
                </button>
              ) : null}
            </div>

            <DocsAsyncState
              loading={days.loading}
              error={days.error}
              empty={(days.data ?? []).length === 0}
              errorMessage={errors.message(days.error)}
              requestId={errors.requestId(days.error)}
              onRetry={days.reload}
            >
              <DocsTable
                caption={dt("construction.settings.exceptionsTitle")}
                columns={dayColumns}
                rows={days.data ?? []}
                rowKey={(row) => row.id}
              />
            </DocsAsyncState>
          </section>

          {/* --- тақвими ҳалшуда --- */}
          <section
            aria-label={dt("construction.settings.previewTitle")}
            style={panelStyle}
            className="stack"
          >
            <h2 style={{ margin: 0, fontSize: 16 }}>{dt("construction.settings.previewTitle")}</h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {dt("construction.settings.previewHint")}
            </p>
            <DocsAsyncState
              loading={preview.loading}
              error={preview.error}
              empty={preview.data === null}
              errorMessage={errors.message(preview.error)}
              requestId={errors.requestId(preview.error)}
              onRetry={preview.reload}
            >
              {preview.data !== null ? (
                <dl className="stack" style={{ gap: 8, margin: 0 }}>
                  <PreviewPair term={dt("construction.settings.today")}>
                    <DocsDate value={preview.data.today} /> ({preview.data.timezone})
                  </PreviewPair>
                  <PreviewPair term={t("construction.schedule.preview.field.workingDays")}>
                    {preview.data.working_days
                      .map((index) => dt(`construction.settings.weekday.${index}`))
                      .join(", ") || t("construction.common.none")}
                  </PreviewPair>
                  <PreviewPair term={dt("construction.settings.holidays")}>
                    {preview.data.holidays.join(", ") || t("construction.common.none")}
                  </PreviewPair>
                  <PreviewPair term={t("construction.schedule.preview.field.extraWorking")}>
                    {preview.data.extra_working.join(", ") || t("construction.common.none")}
                  </PreviewPair>
                </dl>
              ) : null}
            </DocsAsyncState>
          </section>
        </>
      ) : null}

      {/* --- сиёсати лоиҳа (танҳо-хонданӣ то пайдо шудани роҳи backend) --- */}
      <section aria-label={dt("construction.settings.policyTitle")} style={panelStyle} className="stack">
        <h2 style={{ margin: 0, fontSize: 16 }}>{dt("construction.settings.policyTitle")}</h2>
        <p style={{ margin: 0 }}>{dt("construction.settings.policyHint")}</p>
        <p
          role="note"
          style={{ margin: 0, color: constructionColors.textMuted, fontSize: 13 }}
        >
          {dt("construction.settings.policyUnavailable")}
        </p>
      </section>

      <ConstructionDialog
        open={addingDay}
        title={dt("construction.settings.addException")}
        confirmLabel={t("construction.common.add")}
        pending={addDay.loading}
        error={
          addDay.error !== null && !errors.isStale(addDay.error) ? errors.message(addDay.error) : null
        }
        onConfirm={() => void addDay.mutate()}
        onCancel={() => {
          if (addDay.loading) return;
          setAddingDay(false);
        }}
      >
        <ConstructionField label={t("construction.common.today")} htmlFor="exception-day" required>
          {({ describedBy, invalid }) => (
            <input
              id="exception-day"
              type="date"
              value={dayForm.day}
              onChange={(event) => setDayForm({ ...dayForm, day: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>
        <ConstructionField label={t("construction.common.name")} htmlFor="exception-name" required>
          {({ describedBy, invalid }) => (
            <input
              id="exception-name"
              type="text"
              value={dayForm.name}
              onChange={(event) => setDayForm({ ...dayForm, name: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>
        <ConstructionField label={t("construction.common.unit")} htmlFor="exception-kind">
          {({ describedBy, invalid }) => (
            <select
              id="exception-kind"
              value={dayForm.kind}
              onChange={(event) => setDayForm({ ...dayForm, kind: event.target.value })}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
            >
              {NON_WORKING_DAY_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`construction.nonWorkingKind.${kind}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>
        <label className="row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={dayForm.is_working}
            onChange={(event) => setDayForm({ ...dayForm, is_working: event.target.checked })}
            style={checkboxStyle}
          />
          <span>{t("construction.schedule.exception.field.isWorking")}</span>
        </label>
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          reload();
          setStaleError(null);
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

function PreviewPair({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <dt style={{ fontSize: 12, color: constructionColors.textMuted }}>{term}</dt>
      <dd style={{ margin: 0, fontSize: 13 }}>{children}</dd>
    </div>
  );
}

/** Паёми хатои mutation — ихтилофи версия ҷудо коркард мешавад. */
function ConstructionErrorBanner({ error }: { error: unknown }) {
  const errors = useConstructionError();
  if (error === null || error === undefined) return null;
  if (errors.isStale(error)) return null;
  return (
    <ConstructionErrorState
      compact
      variant={errors.isBusinessRule(error) ? "businessRule" : "error"}
      message={errors.message(error)}
      requestId={errors.requestId(error)}
      requiredPermission={errors.requiredPermission(error)}
    />
  );
}
