"use client";

// Экрани «Ҳисоботи рӯзона» — `/field/daily-report`.
//
// =============================================================================
// *** ЧАРО ЯК ЭКРАН, НА РӮЙХАТ + ФОРМАИ ҶУДО ***
// =============================================================================
//
// Дар dashboard ҳисоботи рӯзона се саҳифа дорад: рӯйхат, тафсилот, форма. Дар
// телефон ин се гузариш ба ҳамон ЯК коре мебарад, ки прораб ҳар бегоҳ иҷро
// мекунад — «ҳисоботи имрӯзаи объекти ман». Аз ин рӯ экран аз калиди табиӣ сар
// мешавад (лоиҳа + сана + баст) ва ХУДАШ мефаҳмад, ки ҳисобот аллакай ҳаст ё
// не. Прораб рӯйхатро наметалабад — ӯ калидро аллакай медонад.
//
// =============================================================================
// *** DRAFT-И МАҲАЛЛӢ ЧАРО ҲАТМИСТ (§15.4) ***
// =============================================================================
//
// Ҳисобот дар охири рӯз, дар объект, аз телефон пур карда мешавад. Занг,
// кушодани камера ё хомӯш шудани экран tab-ро аз хотира мебарорад — ва интернет
// дар майдонча ноустувор аст. Бе сабти маҳаллӣ кори ним соата нест мешуд ва
// прораб рӯзи дигар ҳамонро аз нав менавишт.
//
// Панҷ қоидаи сабт дар `reporting-shared.tsx` ҳуҷҷат шудаанд ва ин ҷо ду банди
// муҳимтарини онҳо дида мешаванд:
//   * барқарорсозӣ ҲЕҶ ГОҲ худкор нест — корбар онро ошкоро қабул мекунад;
//   * пас аз нигоҳдории муваффақ дар сервер сабт ФАВРАН бардошта мешавад,
//     вагарна кушодани навбатӣ ҳамон сабти кӯҳнаро аз нав пешниҳод мекард.
//
// =============================================================================
// *** ҶУДОИИ ВАЗИФА ***
// =============================================================================
//
// `services_daily._ensure_not_self_approval` муаллифро аз тасдиқи ҳисоботи
// ХУДАШ манъ мекунад. `allowed_transitions` инро НАМЕДОНАД: он танҳо аз ҳолати
// сатр ҳисоб мешавад ва актёрро намебинад. Бинобар ин экран ду кор мекунад:
//   1. агар муаллиф ҳамин корбар бошад, гузариши `approved` аз рӯйхат бароварда
//      мешавад ва ба ҷои он ҷумлаи ОШКОР намоён мегардад — прораб набояд тугмаи
//      мурдаро пахш кунад, то сабабро фаҳмад;
//   2. агар сервер ба ҳар ҳол рад кунад (масалан муаллиф баъд иваз шуд), коди
//      `details.reason = "author_cannot_approve"` ба ҳамон ҷумла табдил меёбад,
//      на ба «Хатои номаълум».

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import {
  DAILY_REPORT_ISSUE_SEVERITIES,
  DAILY_REPORT_MATERIAL_KINDS,
  DAILY_REPORT_SHIFTS,
  DAILY_REPORT_WEATHER_CONDITIONS,
  type DailyReportIssueSeverity,
  type DailyReportMaterialKind,
  type DailyReportShift,
  type DailySiteReport,
  type DailySiteReportCreateBody,
  type DailySiteReportUpdateBody,
  type WeatherCondition,
} from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldEmptyState,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  fieldColors,
  useOnline,
} from "../shared";
import {
  FieldActionBar,
  FieldApiMissing,
  FieldConflictDialog,
  FieldDialog,
  FieldFormField,
  FieldSection,
  FieldStatusBadge,
  fieldDraftKey,
  fieldErrorDetailString,
  fieldToday,
  resolveFieldDailyReportsApi,
  useFieldDraft,
  useFieldErrorText,
  useFieldMutation,
  useFieldProjectOptions,
  useFieldQuery,
  type FieldServerAction,
} from "./reporting-shared";

// =============================================================================
// Шакли форма
// =============================================================================
//
// Ҳар сатри коллексия калиди МАҲАЛЛӢ дорад (`key`), зеро сатри нав то нигоҳ
// доштан `id`-и сервер надорад ва `index` ҳамчун калиди React ҳангоми
// бардоштани сатри миёна майдонҳоро ба сатри ҳамсоя мебурд.

let rowCounter = 0;
function nextKey(): string {
  rowCounter += 1;
  return `r${rowCounter}`;
}

interface WorkRow {
  key: string;
  description: string;
  quantity: string;
  unit_of_measure: string;
}

interface WorkerRow {
  key: string;
  trade: string;
  count: string;
  hours: string;
}

interface EquipmentRow {
  key: string;
  label: string;
  hours_used: string;
  downtime_hours: string;
}

interface MaterialRow {
  key: string;
  kind: DailyReportMaterialKind;
  material_label: string;
  quantity: string;
  unit_of_measure: string;
}

interface IssueRow {
  key: string;
  /** `id`-и сервер, агар сатр аллакай мавҷуд бошад — ниг. шарҳи типи backend. */
  id?: string;
  severity: DailyReportIssueSeverity;
  description: string;
}

export interface DailyFormValues {
  shift: DailyReportShift;
  weather: WeatherCondition;
  temperature_c: string;
  site_conditions: string;
  worker_count: string;
  work_entries: WorkRow[];
  worker_entries: WorkerRow[];
  equipment_entries: EquipmentRow[];
  material_notes: MaterialRow[];
  issues: IssueRow[];
}

export function emptyDailyForm(shift: DailyReportShift = "day"): DailyFormValues {
  return {
    shift,
    weather: "unknown",
    temperature_c: "",
    site_conditions: "",
    worker_count: "",
    work_entries: [],
    worker_entries: [],
    equipment_entries: [],
    material_notes: [],
    issues: [],
  };
}

/** Ҳисоботи серверро ба шакли форма мегардонад. */
export function dailyFormFromReport(report: DailySiteReport): DailyFormValues {
  return {
    shift: report.shift,
    weather: report.weather,
    temperature_c: report.temperature_c ?? "",
    site_conditions: report.site_conditions,
    worker_count: `${report.worker_count}`,
    work_entries: report.work_entries.map((row) => ({
      key: nextKey(),
      description: row.description,
      quantity: row.quantity ?? "",
      unit_of_measure: row.unit_of_measure,
    })),
    worker_entries: report.worker_entries.map((row) => ({
      key: nextKey(),
      trade: row.trade,
      count: `${row.count}`,
      hours: row.hours,
    })),
    equipment_entries: report.equipment_entries.map((row) => ({
      key: nextKey(),
      label: row.label,
      hours_used: row.hours_used,
      downtime_hours: row.downtime_hours,
    })),
    material_notes: report.material_notes.map((row) => ({
      key: nextKey(),
      kind: row.kind,
      material_label: row.material_label,
      quantity: row.quantity ?? "",
      unit_of_measure: row.unit_of_measure,
    })),
    issues: report.issues.map((row) => ({
      key: nextKey(),
      id: row.id,
      severity: row.severity,
      description: row.description,
    })),
  };
}

/** Матни рақамӣ -> `DecimalString` ё `null` (сатри холӣ маънои «надодан»). */
function decimalOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Матни рақамӣ -> бутун; ҳар чизи нофаҳмо -> 0 (сервер онро аз нав месанҷад). */
function intOrZero(value: string): number {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Шакли форма -> коллексияҳои дархост.
 *
 * ДИҚҚАТ: ҳар коллексия ҲАМЕША фиристода мешавад, ҳатто холӣ. Дар қарордоди
 * backend калиди набуда «даст нарасон» аст ва калиди бо `[]` «ҳамаро тоза кун».
 * Азбаски форма ҳолати ПУРРАи ҳисоботро нигоҳ медорад, «даст нарасон» ин ҷо
 * дурӯғ мебуд: сатри дар экран бардоштаи корбар дар сервер мемонд.
 */
function collectionsOf(values: DailyFormValues) {
  return {
    work_entries: values.work_entries
      .filter((row) => row.description.trim() !== "")
      .map((row, index) => ({
        description: row.description.trim(),
        quantity: decimalOrNull(row.quantity),
        unit_of_measure: row.unit_of_measure.trim(),
        sort_order: index,
      })),
    worker_entries: values.worker_entries
      .filter((row) => row.trade.trim() !== "")
      .map((row, index) => ({
        trade: row.trade.trim(),
        count: intOrZero(row.count),
        hours: row.hours.trim() === "" ? "0" : row.hours.trim(),
        sort_order: index,
      })),
    equipment_entries: values.equipment_entries
      .filter((row) => row.label.trim() !== "")
      .map((row, index) => ({
        label: row.label.trim(),
        hours_used: row.hours_used.trim() === "" ? "0" : row.hours_used.trim(),
        downtime_hours: row.downtime_hours.trim() === "" ? "0" : row.downtime_hours.trim(),
        sort_order: index,
      })),
    material_notes: values.material_notes
      .filter((row) => row.material_label.trim() !== "")
      .map((row, index) => ({
        kind: row.kind,
        material_label: row.material_label.trim(),
        quantity: decimalOrNull(row.quantity),
        unit_of_measure: row.unit_of_measure.trim(),
        sort_order: index,
      })),
    issues: values.issues
      .filter((row) => row.description.trim() !== "")
      .map((row, index) => ({
        // `id` ягона майдони «ID-и сатр» дар коллексияҳост ва он ҚАСДАН
        // баргардонида мешавад: замимаи монеа маҳз ба ҳамин сатр пайваст аст ва
        // бе `id` сатр аз нав сохта мешуд, сурат бесоҳиб мемонд.
        ...(row.id === undefined ? {} : { id: row.id }),
        severity: row.severity,
        description: row.description.trim(),
        sort_order: index,
      })),
  };
}

// =============================================================================
// Экран
// =============================================================================

export function FieldDailyReportView() {
  const { t } = useLocale();
  const { client, hasPermission, me } = useAuth();
  const online = useOnline();
  const errorText = useFieldErrorText();

  const api = useMemo(() => resolveFieldDailyReportsApi(client), [client]);

  // --- калиди табиии ҳисобот ---
  const [project, setProject] = useState("");
  const [reportDate, setReportDate] = useState(() => fieldToday());
  const [shiftKey, setShiftKey] = useState<DailyReportShift>("day");

  const projects = useFieldProjectOptions(client, api !== null);

  // --- ҳисоботи ҷорӣ ---
  const ready = api !== null && project !== "" && reportDate !== "";
  const report = useFieldQuery<DailySiteReport | null>(
    ready && api
      ? async () => {
          const page = await api.list({
            project,
            report_date: reportDate,
            shift: shiftKey,
            page_size: 1,
          });
          const row = page.results[0];
          return row === undefined ? null : await api.get(row.id);
        }
      : null,
    [api, project, reportDate, shiftKey]
  );

  const current = report.data;

  // --- форма ---
  const [values, setValues] = useState<DailyFormValues>(() => emptyDailyForm());
  const [loadedId, setLoadedId] = useState<string | null>(null);

  // Ҳисоботи серверро ба форма мегузорем ТАНҲО вақте сатри ДИГАР омад. Такрори
  // он дар ҳар render навиштаи корбарро мепӯшонд.
  const currentId = current?.id ?? null;
  if (currentId !== loadedId) {
    setLoadedId(currentId);
    setValues(current === null || current === undefined ? emptyDailyForm(shiftKey) : dailyFormFromReport(current));
  }

  const draftKey = fieldDraftKey({
    reportId: currentId,
    project,
    reportDate,
    shift: shiftKey,
  });

  const editable = current === null || current === undefined ? true : current.is_editable;
  const draft = useFieldDraft<DailyFormValues>({
    key: draftKey,
    value: values,
    rowVersion: current?.row_version ?? null,
    // Барои ҳисоботи ТАСДИҚШУДА autosave хомӯш аст: он таҳрир намешавад ва сабти
    // маҳаллӣ танҳо ҷои холиро мегирифт.
    enabled: ready && editable,
  });

  const save = useFieldMutation();
  const transition = useFieldMutation();

  const patch = useCallback((update: Partial<DailyFormValues>) => {
    setValues((previous) => ({ ...previous, ...update }));
  }, []);

  // --- нигоҳ доштан ---
  const onSave = useCallback(async () => {
    if (api === null || project === "") return;
    const collections = collectionsOf(values);
    const ok = await save.run(async () => {
      if (current === null || current === undefined) {
        const body: DailySiteReportCreateBody = {
          project,
          report_date: reportDate,
          shift: values.shift,
          weather: values.weather,
          temperature_c: decimalOrNull(values.temperature_c),
          site_conditions: values.site_conditions.trim(),
          worker_count: intOrZero(values.worker_count),
          ...collections,
        };
        return api.create(body);
      }
      const body: DailySiteReportUpdateBody = {
        expected_version: current.row_version,
        shift: values.shift,
        weather: values.weather,
        temperature_c: decimalOrNull(values.temperature_c),
        site_conditions: values.site_conditions.trim(),
        worker_count: intOrZero(values.worker_count),
        ...collections,
      };
      return api.update(current.id, body, current.row_version);
    });
    if (ok) {
      // Сабти маҳаллӣ ФАВРАН бардошта мешавад — маълумот акнун дар сервер аст ва
      // такрори пешниҳоди «барқарор кунам?» корбарро ба шубҳа мебурд.
      draft.clear();
      report.reload();
    }
  }, [api, current, draft, project, report, reportDate, save, values]);

  // --- гузаришҳо ---
  const isAuthor = current !== null && current !== undefined && current.author !== null && current.author === me?.user.id;

  const actions: readonly FieldServerAction[] = useMemo(() => {
    if (current === null || current === undefined) return [];
    return current.allowed_transitions
      // Ҷудоии вазифа: муаллиф ҳисоботи ХУДРО тасдиқ карда наметавонад. Сервер
      // инро ҳатман месанҷад; ин ҷо танҳо тугмаи мурда бардошта мешавад.
      .filter((row) => !(isAuthor && row.to_status === "approved"))
      .map((row) => ({
        key: row.to_status,
        label: t(`field.dailyReport.action.${row.to_status}`),
        requiresReason: row.requires_reason,
        requiredPermission: typeof row.required_permission === "string" ? row.required_permission : "",
        danger: row.to_status === "rejected",
      }));
  }, [current, isAuthor, t]);

  const onRunAction = useCallback(
    (action: FieldServerAction, reason: string) => {
      if (api === null || current === null || current === undefined) return;
      const version = current.row_version;
      const body = reason === "" ? { expected_version: version } : { expected_version: version, reason };
      void transition
        .run(async () => {
          switch (action.key) {
            case "submitted":
              return api.submit(current.id, body, version);
            case "approved":
              return api.approve(current.id, body, version);
            case "rejected":
              return api.reject(current.id, body, version);
            case "reopened":
            case "draft":
              return api.reopen(current.id, body, version);
            default:
              // Ҳолати нави backend бе роҳи маълум — беҳтараш дархост наравад,
              // вагарна корбар 404-и норавшан мегирифт.
              throw new Error(`unmapped daily report transition: ${action.key}`);
          }
        })
        .then((ok) => {
          if (ok) report.reload();
        });
    },
    [api, current, report, transition]
  );

  // Хатои `author_cannot_approve` ба ҷумлаи ФАҲМО табдил меёбад, на ба «Хатои
  // номаълум»: `details.reason` маҳз ҳамин сатрро дорад.
  const transitionError =
    fieldErrorDetailString(transition.error, "reason") === "author_cannot_approve"
      ? t("field.dailyReport.selfApprove")
      : errorText(transition.error);

  const notes: string[] = [];
  if (isAuthor) notes.push(t("field.dailyReport.selfApprove"));
  if (current !== null && current !== undefined && !current.is_editable) {
    notes.push(t("field.dailyReport.readOnly"));
  }

  if (api === null) {
    return (
      <>
        <FieldPageHeader title={t("field.dailyReport.title")} />
        <FieldApiMissing />
      </>
    );
  }

  return (
    <>
      <FieldPageHeader
        title={t("field.dailyReport.title")}
        action={
          current === null || current === undefined ? null : (
            <FieldStatusBadge code={current.status} namespace="field.dailyReport.status" />
          )
        }
      />

      {/* --- калиди табиӣ --- */}
      <FieldSection title={t("field.reporting.project")}>
        <FieldFormField
          label={t("field.reporting.project")}
          htmlFor="bhfl-dr-project"
          required
          hint={projects.failed ? t("field.reporting.lookupFailed") : undefined}
        >
          {({ describedBy }) =>
            projects.failed ? (
              <input
                id="bhfl-dr-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              />
            ) : (
              <select
                id="bhfl-dr-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              >
                <option value="">{t("field.reporting.select")}</option>
                {projects.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            )
          }
        </FieldFormField>

        <FieldFormField label={t("field.dailyReport.date")} htmlFor="bhfl-dr-date" required>
          {() => (
            <input
              id="bhfl-dr-date"
              type="date"
              className="bhfl-input"
              value={reportDate}
              onChange={(event) => setReportDate(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.dailyReport.shift")} htmlFor="bhfl-dr-shift-key">
          {() => (
            <select
              id="bhfl-dr-shift-key"
              className="bhfl-input"
              value={shiftKey}
              onChange={(event) => setShiftKey(event.target.value as DailyReportShift)}
            >
              {DAILY_REPORT_SHIFTS.map((code) => (
                <option key={code} value={code}>
                  {t(`field.dailyReport.shift.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>
      </FieldSection>

      {project === "" ? (
        <FieldEmptyState title={t("field.reporting.projectRequired")} hint={t("field.dailyReport.emptyHint")} />
      ) : report.loading ? (
        <FieldLoadingState />
      ) : report.error !== null ? (
        <FieldErrorState message={errorText(report.error)} onRetry={report.reload} />
      ) : (
        <>
          {/* --- пешниҳоди барқарорсозии draft --- */}
          <FieldDialog
            open={draft.pending !== null}
            title={t("field.dailyReport.draftFound")}
            message={t("field.dailyReport.draftFoundHint")}
            confirmLabel={t("field.dailyReport.draftRestore")}
            cancelLabel={t("field.dailyReport.draftDiscard")}
            onConfirm={() => {
              const restored = draft.accept();
              if (restored !== null) setValues(restored);
            }}
            onCancel={draft.discard}
          />

          <DailyFormBody values={values} patch={patch} disabled={!editable} />

          {draft.savedAt === null ? null : (
            <p style={{ margin: "0 0 12px", fontSize: 12, color: fieldColors.textMuted }}>
              {t("field.dailyReport.draftSaved")}
            </p>
          )}

          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            <button
              type="button"
              className="bhfl-btn bhfl-btn-primary"
              disabled={!editable || save.status === "pending" || !online}
              onClick={() => void onSave()}
            >
              {save.status === "pending" ? t("field.reporting.saving") : t("field.reporting.save")}
            </button>
            {/* Матн ҳеҷ гоҳ аз ҳақиқат пеш намеравад: «нигоҳ дошта шуд» танҳо
                баъди ҷавоби муваффақи сервер пайдо мешавад. */}
            {save.status === "done" ? (
              <p role="status" style={{ margin: 0, fontSize: 13, color: fieldColors.positive }}>
                {t("field.reporting.saved")}
              </p>
            ) : null}
            {save.status === "error" ? (
              <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: fieldColors.danger }}>
                {errorText(save.error)}
              </p>
            ) : null}
            {online ? null : (
              <p role="status" style={{ margin: 0, fontSize: 13, color: fieldColors.warning }}>
                <strong>{t("field.reporting.offlineAction")}</strong>{" "}
                {t("field.reporting.offlineActionHint")}
              </p>
            )}
          </div>

          {current === null || current === undefined ? null : (
            <FieldActionBar
              actions={actions}
              hasPermission={hasPermission}
              onRun={onRunAction}
              pending={transition.status === "pending"}
              error={transition.status === "error" ? transitionError : null}
              offline={!online}
              notes={notes}
            />
          )}

          <FieldConflictDialog
            error={save.status === "error" ? save.error : transition.error}
            hasUnsavedChanges={save.status === "error"}
            onReload={() => {
              save.reset();
              transition.reset();
              setLoadedId(null);
              report.reload();
            }}
            onDismiss={() => {
              save.reset();
              transition.reset();
            }}
          />
        </>
      )}
    </>
  );
}

// =============================================================================
// Худи форма
// =============================================================================

interface DailyFormBodyProps {
  values: DailyFormValues;
  patch: (update: Partial<DailyFormValues>) => void;
  disabled: boolean;
}

function DailyFormBody({ values, patch, disabled }: DailyFormBodyProps) {
  const { t } = useLocale();

  return (
    <>
      <FieldSection title={t("field.dailyReport.title")}>
        <FieldFormField label={t("field.dailyReport.shift")} htmlFor="bhfl-dr-shift">
          {() => (
            <select
              id="bhfl-dr-shift"
              className="bhfl-input"
              value={values.shift}
              disabled={disabled}
              onChange={(event) => patch({ shift: event.target.value as DailyReportShift })}
            >
              {DAILY_REPORT_SHIFTS.map((code) => (
                <option key={code} value={code}>
                  {t(`field.dailyReport.shift.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>

        <FieldFormField label={t("field.dailyReport.weather")} htmlFor="bhfl-dr-weather">
          {() => (
            <select
              id="bhfl-dr-weather"
              className="bhfl-input"
              value={values.weather}
              disabled={disabled}
              onChange={(event) => patch({ weather: event.target.value as WeatherCondition })}
            >
              {DAILY_REPORT_WEATHER_CONDITIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`field.dailyReport.weather.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>

        <FieldFormField label={t("field.dailyReport.temperature")} htmlFor="bhfl-dr-temp">
          {() => (
            <input
              id="bhfl-dr-temp"
              className="bhfl-input"
              // `inputMode` ба ҷои `type="number"`: дар телефон ҳамон
              // клавиатураро медиҳад, вале аломати минус ва вергулро намебарад
              // ва чархаки тасодуфии зумро намесозад.
              inputMode="decimal"
              value={values.temperature_c}
              disabled={disabled}
              onChange={(event) => patch({ temperature_c: event.target.value })}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.dailyReport.workerCount")} htmlFor="bhfl-dr-workers">
          {() => (
            <input
              id="bhfl-dr-workers"
              className="bhfl-input"
              inputMode="numeric"
              value={values.worker_count}
              disabled={disabled}
              onChange={(event) => patch({ worker_count: event.target.value })}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.dailyReport.siteConditions")} htmlFor="bhfl-dr-conditions">
          {() => (
            <textarea
              id="bhfl-dr-conditions"
              className="bhfl-input"
              rows={3}
              value={values.site_conditions}
              disabled={disabled}
              onChange={(event) => patch({ site_conditions: event.target.value })}
            />
          )}
        </FieldFormField>
      </FieldSection>

      {/* --- корҳо --- */}
      <RowsSection
        title={t("field.dailyReport.workEntries")}
        rows={values.work_entries}
        disabled={disabled}
        onAdd={() =>
          patch({
            work_entries: [
              ...values.work_entries,
              { key: nextKey(), description: "", quantity: "", unit_of_measure: "" },
            ],
          })
        }
        onRemove={(key) =>
          patch({ work_entries: values.work_entries.filter((row) => row.key !== key) })
        }
        render={(row, index) => (
          <>
            <FieldFormField
              label={t("field.dailyReport.description")}
              htmlFor={`bhfl-dr-work-desc-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-work-desc-${row.key}`}
                  className="bhfl-input"
                  value={row.description}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.work_entries];
                    next[index] = { ...row, description: event.target.value };
                    patch({ work_entries: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.quantity")}
              htmlFor={`bhfl-dr-work-qty-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-work-qty-${row.key}`}
                  className="bhfl-input"
                  inputMode="decimal"
                  value={row.quantity}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.work_entries];
                    next[index] = { ...row, quantity: event.target.value };
                    patch({ work_entries: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.unit")}
              htmlFor={`bhfl-dr-work-unit-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-work-unit-${row.key}`}
                  className="bhfl-input"
                  value={row.unit_of_measure}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.work_entries];
                    next[index] = { ...row, unit_of_measure: event.target.value };
                    patch({ work_entries: next });
                  }}
                />
              )}
            </FieldFormField>
          </>
        )}
      />

      {/* --- бригадаҳо --- */}
      <RowsSection
        title={t("field.dailyReport.workerEntries")}
        rows={values.worker_entries}
        disabled={disabled}
        onAdd={() =>
          patch({
            worker_entries: [
              ...values.worker_entries,
              { key: nextKey(), trade: "", count: "", hours: "" },
            ],
          })
        }
        onRemove={(key) =>
          patch({ worker_entries: values.worker_entries.filter((row) => row.key !== key) })
        }
        render={(row, index) => (
          <>
            <FieldFormField
              label={t("field.dailyReport.trade")}
              htmlFor={`bhfl-dr-crew-trade-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-crew-trade-${row.key}`}
                  className="bhfl-input"
                  value={row.trade}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.worker_entries];
                    next[index] = { ...row, trade: event.target.value };
                    patch({ worker_entries: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.count")}
              htmlFor={`bhfl-dr-crew-count-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-crew-count-${row.key}`}
                  className="bhfl-input"
                  inputMode="numeric"
                  value={row.count}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.worker_entries];
                    next[index] = { ...row, count: event.target.value };
                    patch({ worker_entries: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.hours")}
              htmlFor={`bhfl-dr-crew-hours-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-crew-hours-${row.key}`}
                  className="bhfl-input"
                  inputMode="decimal"
                  value={row.hours}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.worker_entries];
                    next[index] = { ...row, hours: event.target.value };
                    patch({ worker_entries: next });
                  }}
                />
              )}
            </FieldFormField>
          </>
        )}
      />

      {/* --- техника --- */}
      <RowsSection
        title={t("field.dailyReport.equipmentEntries")}
        rows={values.equipment_entries}
        disabled={disabled}
        onAdd={() =>
          patch({
            equipment_entries: [
              ...values.equipment_entries,
              { key: nextKey(), label: "", hours_used: "", downtime_hours: "" },
            ],
          })
        }
        onRemove={(key) =>
          patch({ equipment_entries: values.equipment_entries.filter((row) => row.key !== key) })
        }
        render={(row, index) => (
          <>
            <FieldFormField
              label={t("field.dailyReport.equipmentLabel")}
              htmlFor={`bhfl-dr-eq-label-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-eq-label-${row.key}`}
                  className="bhfl-input"
                  value={row.label}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.equipment_entries];
                    next[index] = { ...row, label: event.target.value };
                    patch({ equipment_entries: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.hoursUsed")}
              htmlFor={`bhfl-dr-eq-hours-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-eq-hours-${row.key}`}
                  className="bhfl-input"
                  inputMode="decimal"
                  value={row.hours_used}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.equipment_entries];
                    next[index] = { ...row, hours_used: event.target.value };
                    patch({ equipment_entries: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.downtime")}
              htmlFor={`bhfl-dr-eq-down-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-eq-down-${row.key}`}
                  className="bhfl-input"
                  inputMode="decimal"
                  value={row.downtime_hours}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.equipment_entries];
                    next[index] = { ...row, downtime_hours: event.target.value };
                    patch({ equipment_entries: next });
                  }}
                />
              )}
            </FieldFormField>
          </>
        )}
      />

      {/* --- масолеҳ --- */}
      <RowsSection
        title={t("field.dailyReport.materialNotes")}
        rows={values.material_notes}
        disabled={disabled}
        onAdd={() =>
          patch({
            material_notes: [
              ...values.material_notes,
              {
                key: nextKey(),
                kind: "delivered",
                material_label: "",
                quantity: "",
                unit_of_measure: "",
              },
            ],
          })
        }
        onRemove={(key) =>
          patch({ material_notes: values.material_notes.filter((row) => row.key !== key) })
        }
        render={(row, index) => (
          <>
            <FieldFormField
              label={t("field.dailyReport.materialKind")}
              htmlFor={`bhfl-dr-mat-kind-${row.key}`}
            >
              {() => (
                <select
                  id={`bhfl-dr-mat-kind-${row.key}`}
                  className="bhfl-input"
                  value={row.kind}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.material_notes];
                    next[index] = { ...row, kind: event.target.value as DailyReportMaterialKind };
                    patch({ material_notes: next });
                  }}
                >
                  {DAILY_REPORT_MATERIAL_KINDS.map((code) => (
                    <option key={code} value={code}>
                      {t(`field.dailyReport.materialKind.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.materialLabel")}
              htmlFor={`bhfl-dr-mat-label-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-mat-label-${row.key}`}
                  className="bhfl-input"
                  value={row.material_label}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.material_notes];
                    next[index] = { ...row, material_label: event.target.value };
                    patch({ material_notes: next });
                  }}
                />
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.quantity")}
              htmlFor={`bhfl-dr-mat-qty-${row.key}`}
            >
              {() => (
                <input
                  id={`bhfl-dr-mat-qty-${row.key}`}
                  className="bhfl-input"
                  inputMode="decimal"
                  value={row.quantity}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.material_notes];
                    next[index] = { ...row, quantity: event.target.value };
                    patch({ material_notes: next });
                  }}
                />
              )}
            </FieldFormField>
          </>
        )}
      />

      {/* --- монеаҳо --- */}
      <RowsSection
        title={t("field.dailyReport.issues")}
        rows={values.issues}
        disabled={disabled}
        onAdd={() =>
          patch({
            issues: [...values.issues, { key: nextKey(), severity: "medium", description: "" }],
          })
        }
        onRemove={(key) => patch({ issues: values.issues.filter((row) => row.key !== key) })}
        render={(row, index) => (
          <>
            <FieldFormField
              label={t("field.dailyReport.issueSeverity")}
              htmlFor={`bhfl-dr-issue-sev-${row.key}`}
            >
              {() => (
                <select
                  id={`bhfl-dr-issue-sev-${row.key}`}
                  className="bhfl-input"
                  value={row.severity}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.issues];
                    next[index] = {
                      ...row,
                      severity: event.target.value as DailyReportIssueSeverity,
                    };
                    patch({ issues: next });
                  }}
                >
                  {DAILY_REPORT_ISSUE_SEVERITIES.map((code) => (
                    <option key={code} value={code}>
                      {t(`field.dailyReport.issueSeverity.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </FieldFormField>
            <FieldFormField
              label={t("field.dailyReport.description")}
              htmlFor={`bhfl-dr-issue-desc-${row.key}`}
            >
              {() => (
                <textarea
                  id={`bhfl-dr-issue-desc-${row.key}`}
                  className="bhfl-input"
                  rows={2}
                  value={row.description}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = [...values.issues];
                    next[index] = { ...row, description: event.target.value };
                    patch({ issues: next });
                  }}
                />
              )}
            </FieldFormField>
          </>
        )}
      />
    </>
  );
}

interface RowsSectionProps<T extends { key: string }> {
  title: string;
  rows: readonly T[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (key: string) => void;
  render: (row: T, index: number) => ReactNode;
}

/**
 * Коллексияи сатрҳо.
 *
 * Тугмаи «Бардоштан» дар ҳар сатр аст ва матни ҳақиқӣ дорад, на нишонаи «×»:
 * дар нури офтоб ва бо дасткаш нишонаи хурд ҳадафи номумкин аст, ва барои
 * screen reader он умуман ном надошт.
 */
function RowsSection<T extends { key: string }>({
  title,
  rows,
  disabled,
  onAdd,
  onRemove,
  render,
}: RowsSectionProps<T>) {
  const { t } = useLocale();
  return (
    <FieldSection
      title={title}
      action={
        <button
          type="button"
          className="bhfl-btn"
          // `minHeight: 40` бардошта шуд (§15): `.bhfl-btn` худаш
          // `FIELD_TOUCH_TARGET_MIN` = 48px медиҳад ва ҳамин модул онро
          // ҳамчун қарордоди худ эълон мекунад. Услуби inline онро ба 40px
          // мебурид — 8px зери қарордоди худи модул ва зери ҳадди 44px-и §15.
          style={{ width: "auto", padding: "6px 12px" }}
          disabled={disabled}
          onClick={onAdd}
        >
          {t("field.reporting.add")}
        </button>
      }
    >
      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
          {t("field.common.empty")}
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {rows.map((row, index) => (
            <li
              key={row.key}
              style={{
                borderTop: `1px solid ${fieldColors.border}`,
                paddingTop: 12,
              }}
            >
              {render(row, index)}
              <button
                type="button"
                className="bhfl-btn"
                disabled={disabled}
                onClick={() => onRemove(row.key)}
              >
                {t("field.reporting.remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </FieldSection>
  );
}

export default FieldDailyReportView;
