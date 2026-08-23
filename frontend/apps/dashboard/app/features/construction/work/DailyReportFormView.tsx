"use client";

// Форма-и ҳисоботи рӯзона — MOBILE-FIRST.
//
// *** ШАРТҲОИ ВОҚЕИИ ИСТИФОДА ***
// Прораб инро дар майдонча, аз телефон, дар охири рӯз пур мекунад: даст ифлос,
// офтоб дар экран, интернет ноустувор. Аз ин се чиз бармеояд:
//   1. Ҳар унсури пахшшаванда на кам аз 44px — вагарна ангушт ба ҷои дигар мезанад.
//   2. Бахшҳо ПЕЧОНИДА мешаванд (`<details>`): пурраи форма дар як экран 3000px
//      мешавад ва корбар роҳи худро гум мекунад.
//   3. Autosave-и маҳаллӣ (`./draft`) — занг ё хомӯш шудани экран набояд кори
//      ним соатаро нест кунад.
//
// *** ЧАРО «БАРҚАРОР КАРДАН?» САВОЛ АСТ, НА АМАЛИ ХУДКОР ***
// Барқарорсозии худкор метавонист сабти кӯҳнаи телефони каси дигарро болои
// маълумоти нави сервер гузорад. Ниг. шарҳи муфассал дар `./draft`.
//
// *** ЧАРО СУРАТҲО ТАНҲО ПАС АЗ НИГОҲДОРӢ ***
// `POST …/attachments/` ID-и ҲИСОБОТ ва `expected_version`-и онро талаб мекунад
// — то сатр вуҷуд надошта бошад, боркунӣ ҷои пайваст надорад. Форма инро
// ошкоро мегӯяд, на ин ки тугмаро бе шарҳ хомӯш кунад.

import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { DailySiteReport } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  ConstructionErrorState,
  ConstructionField,
  ConstructionPageHeader,
  ConstructionVersionConflictDialog,
  constructionColors,
  controlStyle,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../shared";
import { resolveConstructionWorkApi, type ConstructionWorkApi } from "./api";
import {
  DAILY_REPORT_SHIFT_OPTIONS,
  WORK_PERMISSIONS,
  dailyReportRoutes,
  todayIso,
} from "./constants";
import {
  collectionsFrom,
  createBodyFrom,
  emptyDailyForm,
  emptyEquipmentRow,
  emptyIssueRow,
  emptyMaterialRow,
  emptyWorkRow,
  emptyWorkerRow,
  reportToForm,
  updateBodyFrom,
  validateDailyForm,
  type DailyCollectionKey,
  type DailyFormValues,
} from "./dailyForm";
import { draftKey, useDailyReportDraft } from "./draft";
import { useProjectOptions } from "./lookups";

/** Enum-ҳо аз `models_daily.py` — ҳамон тартиб, ки дар backend. */
const WEATHER_OPTIONS = [
  "clear",
  "cloudy",
  "overcast",
  "rain",
  "heavy_rain",
  "snow",
  "wind",
  "fog",
  "storm",
  "unknown",
] as const;

const MATERIAL_KINDS = ["delivered", "consumed", "shortage", "remark"] as const;
const ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;

/** Ҳадди сатрҳо дар як коллексия — `serializers_daily.MAX_COLLECTION_ROWS`. */
export const MAX_COLLECTION_ROWS = 200;

export interface DailyReportFormViewProps {
  mode?: "create" | "edit";
  report?: DailySiteReport;
  api?: ConstructionWorkApi | null;
  onSaved?: (report: DailySiteReport) => void;
  onCancel?: () => void;
  today?: string;
  defaultProject?: string;
  /**
   * Санаи пешакии ҳисобот.
   *
   * ҶУДО аз `today` қасдан: `today` ҳадди боло (`max`) ва асоси санҷиши «санаи
   * оянда» аст. Агар суроға санаи дирӯзаро медод ва мо онро ба `today`
   * мегузоштем, форма санаи ИМРӮЗАро «оянда» мешумурд ва онро рад мекард.
   */
  defaultDate?: string;
}

export function DailyReportFormView({
  mode = "create",
  report,
  api: injected,
  onSaved,
  onCancel,
  today = todayIso(),
  defaultProject,
  defaultDate,
}: DailyReportFormViewProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const api = useMemo(() => injected ?? resolveConstructionWorkApi(client), [injected, client]);
  const canManage = hasPermission(WORK_PERMISSIONS.manage);

  const [values, setValues] = useState<DailyFormValues>(() =>
    report ? reportToForm(report) : emptyDailyForm(defaultDate ?? today, defaultProject ?? "")
  );
  const [touched, setTouched] = useState<ReadonlySet<DailyCollectionKey>>(() => new Set());
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  const projects = useProjectOptions(client, canManage && mode === "create");

  // --- draft ----------------------------------------------------------------
  const key = draftKey(
    report
      ? { reportId: report.id }
      : { project: values.project, reportDate: values.report_date, shift: values.shift }
  );
  const draft = useDailyReportDraft<DailyFormValues>({
    key,
    value: values,
    rowVersion: report?.row_version ?? null,
    // Ҳисоботи ТАСДИҚШУДА таҳрир намешавад — сабти маҳаллӣ танҳо ҷои холиро
    // мегирифт ва «барқарор кардан?»-и бемаъно пешниҳод мекард.
    enabled: canManage && (report === undefined || report.is_editable),
  });

  const set = useCallback(
    <K extends keyof DailyFormValues>(field: K, value: DailyFormValues[K]) => {
      setValues((previous) => ({ ...previous, [field]: value }));
    },
    []
  );

  /** Тағйири коллексия — ҳамеша бо сабти «даст расид». */
  const setCollection = useCallback(
    <K extends DailyCollectionKey>(field: K, value: DailyFormValues[K]) => {
      setValues((previous) => ({ ...previous, [field]: value }));
      setTouched((previous) => {
        if (previous.has(field)) return previous;
        const next = new Set(previous);
        next.add(field);
        return next;
      });
    },
    []
  );

  // --- нигоҳдорӣ -------------------------------------------------------------
  const save = useConstructionMutation(async () => {
    if (api === null) throw new Error("construction api is not wired");
    if (mode === "edit") {
      if (report === undefined) throw new Error("report is required in edit mode");
      return api.dailyReports.update(
        report.id,
        updateBodyFrom(values, report.row_version, touched),
        report.row_version
      );
    }
    return api.dailyReports.create(createBodyFrom(values));
  });

  const submit = useCallback(() => {
    const problems = validateDailyForm(values, mode, today);
    setLocalErrors(problems);
    if (Object.keys(problems).length > 0) return;
    void save.mutate().then((result) => {
      if (result.status !== "success") return;
      // Draft танҳо ПАС АЗ ҷавоби муваффақ бардошта мешавад: агар дархост
      // афтад, сабти маҳаллӣ ягона нусхаи кор мемонад.
      draft.clear();
      if (onSaved) onSaved(result.data);
      else router.push(dailyReportRoutes.detail(result.data.id));
    });
  }, [values, mode, today, save, draft, onSaved, router]);

  if (!canManage) {
    return (
      <ConstructionErrorState variant="forbidden" requiredPermission={WORK_PERMISSIONS.manage} />
    );
  }

  if (api === null) {
    return <ConstructionErrorState variant="error" message={t("construction.errors.unknown")} />;
  }

  if (mode === "edit" && report !== undefined && !report.is_editable) {
    return (
      <ConstructionErrorState
        variant="businessRule"
        message={t("construction.dailyReports.readOnlyNotice")}
      />
    );
  }

  const serverFields = errors.fieldErrors(save.error);
  const problemText = (name: string): string | undefined => {
    const local = localErrors[name];
    if (local === "required") return t("construction.validation.required");
    if (local === "future") return t("construction.validation.invalidDate");
    if (local === "tooLarge") return t("construction.validation.tooLarge");
    return serverFields[name];
  };

  const totals = summarize(values);

  return (
    <form
      className="stack"
      style={{ gap: 12 }}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConstructionPageHeader
        title={
          mode === "edit"
            ? t("construction.dailyReports.editTitle")
            : t("construction.dailyReports.createTitle")
        }
        titleId="construction-daily-form-title"
        backHref={mode === "create" ? dailyReportRoutes.list : undefined}
        backLabel={t("construction.dailyReports.title")}
        meta={
          draft.savedAt === null ? null : (
            <span className="muted" style={{ fontSize: 12 }} data-testid="construction-daily-autosave">
              {t("construction.common.saving")}
            </span>
          )
        }
      />

      {draft.pending !== null ? (
        <div
          role="status"
          data-testid="construction-daily-draft-banner"
          className="row"
          style={{
            ...panelStyle,
            padding: "12px 16px",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            borderLeft: `3px solid ${constructionColors.accent}`,
            background: constructionColors.accentSoft,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, flex: "1 1 200px", color: constructionColors.accentText }}>
            {t("construction.common.unsavedChanges")}
          </span>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            data-size="lg"
            onClick={() => {
              const restored = draft.accept();
              if (restored !== null) {
                setValues(restored);
                // Ҳамаи коллексияҳо «даст расид» ҳисоб мешаванд: draft метавонад
                // сатрҳоро дошта бошад, ки дар сервер нестанд.
                setTouched(new Set(["work_entries", "worker_entries", "equipment_entries", "material_notes", "issues"]));
              }
            }}
          >
            {t("construction.common.restore")}
          </button>
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="lg"
            onClick={draft.discard}
          >
            {t("construction.common.delete")}
          </button>
        </div>
      ) : null}

      {save.error !== null && save.error !== undefined && !errors.isStale(save.error) ? (
        <ConstructionErrorState
          compact
          variant={
            errors.isDomainConflict(save.error)
              ? "businessRule"
              : errors.isBusinessRule(save.error)
                ? "businessRule"
                : "error"
          }
          message={errors.message(save.error)}
          requestId={errors.requestId(save.error)}
        />
      ) : null}

      {/* --- 1. Сарлавҳа --- */}
      <Section id="header" title={t("construction.dailyReports.detailTitle")} defaultOpen>
        {mode === "create" ? (
          <>
            <ConstructionField
              label={t("construction.common.selectProject")}
              htmlFor="construction-daily-project"
              required
              error={problemText("project")}
              hint={projects.failed ? t("construction.common.errorHint") : undefined}
            >
              {({ describedBy, invalid, required }) =>
                projects.failed ? (
                  <input
                    id="construction-daily-project"
                    type="text"
                    value={values.project}
                    required={required}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) => set("project", event.target.value)}
                  />
                ) : (
                  <select
                    id="construction-daily-project"
                    value={values.project}
                    required={required}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) => set("project", event.target.value)}
                  >
                    <option value="">{t("construction.common.select")}</option>
                    {projects.options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                )
              }
            </ConstructionField>

            <ConstructionField
              label={t("construction.dailyReports.field.reportDate")}
              htmlFor="construction-daily-date"
              required
              error={problemText("report_date")}
            >
              {({ describedBy, invalid, required }) => (
                <input
                  id="construction-daily-date"
                  type="date"
                  value={values.report_date}
                  // Санаи оянда аз ҷониби сервер рад мешавад — браузер набояд
                  // онро умуман пешниҳод кунад.
                  max={today}
                  required={required}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={{ ...controlStyle(invalid), minHeight: 44 }}
                  onChange={(event) => set("report_date", event.target.value)}
                />
              )}
            </ConstructionField>
          </>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("construction.dailyReports.field.reportDate")}: {values.report_date}
          </p>
        )}

        <ConstructionField
          label={t("construction.dailyReports.field.shift")}
          htmlFor="construction-daily-shift"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-daily-shift"
              value={values.shift}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => set("shift", event.target.value)}
            >
              {DAILY_REPORT_SHIFT_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.shift.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.field.weather")}
          htmlFor="construction-daily-weather"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-daily-weather"
              value={values.weather}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => set("weather", event.target.value)}
            >
              {WEATHER_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.weather.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.field.temperature")}
          htmlFor="construction-daily-temperature"
          error={problemText("temperature_c")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-daily-temperature"
              // `inputMode="decimal"` клавиатураи РАҚАМИИ телефонро мекушояд —
              // бе он корбар ҳар маротиба забонакро иваз мекард.
              type="number"
              inputMode="decimal"
              step="0.1"
              value={values.temperature_c}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => set("temperature_c", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.field.workerCount")}
          htmlFor="construction-daily-workers"
          error={problemText("worker_count")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-daily-workers"
              type="number"
              inputMode="numeric"
              min={0}
              value={values.worker_count}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => set("worker_count", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.field.siteConditions")}
          htmlFor="construction-daily-conditions"
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-daily-conditions"
              rows={3}
              value={values.site_conditions}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => set("site_conditions", event.target.value)}
            />
          )}
        </ConstructionField>
      </Section>

      {/* --- 2. Корҳо --- */}
      <Section
        id="work"
        title={t("construction.dailyReports.work.title")}
        count={totals.work_entries}
      >
        {values.work_entries.map((row, index) => (
          <RowFrame
            key={row.key}
            testId="construction-daily-work-row"
            onRemove={() =>
              setCollection(
                "work_entries",
                values.work_entries.filter((item) => item.key !== row.key)
              )
            }
          >
            <ConstructionField
              label={t("construction.dailyReports.work.field.description")}
              htmlFor={`construction-daily-work-desc-${row.key}`}
              required
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id={`construction-daily-work-desc-${row.key}`}
                  rows={2}
                  value={row.description}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) =>
                    setCollection(
                      "work_entries",
                      values.work_entries.map((item) =>
                        item.key === row.key ? { ...item, description: event.target.value } : item
                      )
                    )
                  }
                />
              )}
            </ConstructionField>

            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.work.field.wbsNode")}
                htmlFor={`construction-daily-work-wbs-${row.key}`}
                error={problemText(`work_entries.${index}.location`)}
                style={{ flex: "1 1 140px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-work-wbs-${row.key}`}
                    type="text"
                    value={row.wbs_node}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "work_entries",
                        values.work_entries.map((item) =>
                          item.key === row.key ? { ...item, wbs_node: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.work.field.location")}
                htmlFor={`construction-daily-work-loc-${row.key}`}
                style={{ flex: "1 1 140px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-work-loc-${row.key}`}
                    type="text"
                    value={row.location}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "work_entries",
                        values.work_entries.map((item) =>
                          item.key === row.key ? { ...item, location: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>
            </div>

            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.work.field.quantity")}
                htmlFor={`construction-daily-work-qty-${row.key}`}
                style={{ flex: "1 1 120px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-work-qty-${row.key}`}
                    type="number"
                    inputMode="decimal"
                    step="0.001"
                    min={0}
                    value={row.quantity}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "work_entries",
                        values.work_entries.map((item) =>
                          item.key === row.key ? { ...item, quantity: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.work.field.unitOfMeasure")}
                htmlFor={`construction-daily-work-uom-${row.key}`}
                error={problemText(`work_entries.${index}.unit_of_measure`)}
                style={{ flex: "1 1 100px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-work-uom-${row.key}`}
                    type="text"
                    maxLength={32}
                    value={row.unit_of_measure}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "work_entries",
                        values.work_entries.map((item) =>
                          item.key === row.key
                            ? { ...item, unit_of_measure: event.target.value }
                            : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>
            </div>
          </RowFrame>
        ))}
        <AddRowButton
          label={t("construction.dailyReports.work.addAction")}
          disabled={values.work_entries.length >= MAX_COLLECTION_ROWS}
          onClick={() => setCollection("work_entries", [...values.work_entries, emptyWorkRow()])}
        />
      </Section>

      {/* --- 3. Коргарон --- */}
      <Section
        id="workers"
        title={t("construction.dailyReports.workers.title")}
        count={totals.worker_entries}
      >
        {values.worker_entries.map((row, index) => (
          <RowFrame
            key={row.key}
            testId="construction-daily-worker-row"
            onRemove={() =>
              setCollection(
                "worker_entries",
                values.worker_entries.filter((item) => item.key !== row.key)
              )
            }
          >
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.workers.field.trade")}
                htmlFor={`construction-daily-worker-trade-${row.key}`}
                required
                style={{ flex: "1 1 140px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-worker-trade-${row.key}`}
                    type="text"
                    maxLength={64}
                    value={row.trade}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "worker_entries",
                        values.worker_entries.map((item) =>
                          item.key === row.key ? { ...item, trade: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.workers.field.count")}
                htmlFor={`construction-daily-worker-count-${row.key}`}
                style={{ flex: "0 1 100px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-worker-count-${row.key}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={row.count}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "worker_entries",
                        values.worker_entries.map((item) =>
                          item.key === row.key ? { ...item, count: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.workers.field.hours")}
                htmlFor={`construction-daily-worker-hours-${row.key}`}
                error={problemText(`worker_entries.${index}.hours`)}
                style={{ flex: "0 1 100px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-worker-hours-${row.key}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={24}
                    step="0.5"
                    value={row.hours}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "worker_entries",
                        values.worker_entries.map((item) =>
                          item.key === row.key ? { ...item, hours: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>
            </div>

            <ConstructionField
              label={t("construction.dailyReports.workers.field.contractorLabel")}
              htmlFor={`construction-daily-worker-contractor-${row.key}`}
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`construction-daily-worker-contractor-${row.key}`}
                  type="text"
                  maxLength={255}
                  value={row.contractor_label}
                  aria-describedby={describedBy}
                  style={{ ...controlStyle(invalid), minHeight: 44 }}
                  onChange={(event) =>
                    setCollection(
                      "worker_entries",
                      values.worker_entries.map((item) =>
                        item.key === row.key
                          ? { ...item, contractor_label: event.target.value }
                          : item
                      )
                    )
                  }
                />
              )}
            </ConstructionField>
          </RowFrame>
        ))}
        <AddRowButton
          label={t("construction.dailyReports.workers.addAction")}
          disabled={values.worker_entries.length >= MAX_COLLECTION_ROWS}
          onClick={() =>
            setCollection("worker_entries", [...values.worker_entries, emptyWorkerRow()])
          }
        />
      </Section>

      {/* --- 4. Техника --- */}
      <Section
        id="equipment"
        title={t("construction.dailyReports.equipment.title")}
        count={totals.equipment_entries}
      >
        {values.equipment_entries.map((row, index) => (
          <RowFrame
            key={row.key}
            testId="construction-daily-equipment-row"
            onRemove={() =>
              setCollection(
                "equipment_entries",
                values.equipment_entries.filter((item) => item.key !== row.key)
              )
            }
          >
            <ConstructionField
              label={t("construction.dailyReports.equipment.field.label")}
              htmlFor={`construction-daily-equipment-label-${row.key}`}
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`construction-daily-equipment-label-${row.key}`}
                  type="text"
                  maxLength={255}
                  value={row.label}
                  aria-describedby={describedBy}
                  style={{ ...controlStyle(invalid), minHeight: 44 }}
                  onChange={(event) =>
                    setCollection(
                      "equipment_entries",
                      values.equipment_entries.map((item) =>
                        item.key === row.key ? { ...item, label: event.target.value } : item
                      )
                    )
                  }
                />
              )}
            </ConstructionField>

            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.equipment.field.hoursUsed")}
                htmlFor={`construction-daily-equipment-hours-${row.key}`}
                error={problemText(`equipment_entries.${index}.hours_used`)}
                style={{ flex: "1 1 110px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-equipment-hours-${row.key}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={24}
                    step="0.5"
                    value={row.hours_used}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "equipment_entries",
                        values.equipment_entries.map((item) =>
                          item.key === row.key ? { ...item, hours_used: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.equipment.field.downtimeHours")}
                htmlFor={`construction-daily-equipment-down-${row.key}`}
                style={{ flex: "1 1 110px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-equipment-down-${row.key}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={24}
                    step="0.5"
                    value={row.downtime_hours}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "equipment_entries",
                        values.equipment_entries.map((item) =>
                          item.key === row.key
                            ? { ...item, downtime_hours: event.target.value }
                            : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>
            </div>
          </RowFrame>
        ))}
        <AddRowButton
          label={t("construction.dailyReports.equipment.addAction")}
          disabled={values.equipment_entries.length >= MAX_COLLECTION_ROWS}
          onClick={() =>
            setCollection("equipment_entries", [...values.equipment_entries, emptyEquipmentRow()])
          }
        />
      </Section>

      {/* --- 5. Маводд --- */}
      <Section
        id="materials"
        title={t("construction.dailyReports.materials.title")}
        count={totals.material_notes}
      >
        {values.material_notes.map((row, index) => (
          <RowFrame
            key={row.key}
            testId="construction-daily-material-row"
            onRemove={() =>
              setCollection(
                "material_notes",
                values.material_notes.filter((item) => item.key !== row.key)
              )
            }
          >
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.materials.field.kind")}
                htmlFor={`construction-daily-material-kind-${row.key}`}
                style={{ flex: "1 1 130px" }}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id={`construction-daily-material-kind-${row.key}`}
                    value={row.kind}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "material_notes",
                        values.material_notes.map((item) =>
                          item.key === row.key ? { ...item, kind: event.target.value } : item
                        )
                      )
                    }
                  >
                    {MATERIAL_KINDS.map((code) => (
                      <option key={code} value={code}>
                        {t(`construction.materialNoteKind.${code}`)}
                      </option>
                    ))}
                  </select>
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.materials.field.materialLabel")}
                htmlFor={`construction-daily-material-label-${row.key}`}
                required
                style={{ flex: "1 1 160px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-material-label-${row.key}`}
                    type="text"
                    maxLength={255}
                    value={row.material_label}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "material_notes",
                        values.material_notes.map((item) =>
                          item.key === row.key
                            ? { ...item, material_label: event.target.value }
                            : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>
            </div>

            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.materials.field.quantity")}
                htmlFor={`construction-daily-material-qty-${row.key}`}
                style={{ flex: "1 1 110px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-material-qty-${row.key}`}
                    type="number"
                    inputMode="decimal"
                    step="0.001"
                    min={0}
                    value={row.quantity}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "material_notes",
                        values.material_notes.map((item) =>
                          item.key === row.key ? { ...item, quantity: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>

              <ConstructionField
                label={t("construction.dailyReports.materials.field.unitOfMeasure")}
                htmlFor={`construction-daily-material-uom-${row.key}`}
                error={problemText(`material_notes.${index}.unit_of_measure`)}
                style={{ flex: "1 1 100px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`construction-daily-material-uom-${row.key}`}
                    type="text"
                    maxLength={32}
                    value={row.unit_of_measure}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "material_notes",
                        values.material_notes.map((item) =>
                          item.key === row.key
                            ? { ...item, unit_of_measure: event.target.value }
                            : item
                        )
                      )
                    }
                  />
                )}
              </ConstructionField>
            </div>
          </RowFrame>
        ))}
        <AddRowButton
          label={t("construction.dailyReports.materials.addAction")}
          disabled={values.material_notes.length >= MAX_COLLECTION_ROWS}
          onClick={() =>
            setCollection("material_notes", [...values.material_notes, emptyMaterialRow()])
          }
        />
      </Section>

      {/* --- 6. Масъалаҳо --- */}
      <Section id="issues" title={t("construction.dailyReports.issues.title")} count={totals.issues}>
        {values.issues.some((row) => row.severity === "critical" && !row.resolved) ? (
          <p role="status" style={{ margin: 0, fontSize: 13, color: constructionColors.danger }}>
            {t("construction.dailyReports.issues.criticalNotice")}
          </p>
        ) : null}

        {values.issues.map((row) => (
          <RowFrame
            key={row.key}
            testId="construction-daily-issue-row"
            onRemove={() =>
              setCollection("issues", values.issues.filter((item) => item.key !== row.key))
            }
          >
            <ConstructionField
              label={t("construction.dailyReports.issues.field.description")}
              htmlFor={`construction-daily-issue-desc-${row.key}`}
              required
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id={`construction-daily-issue-desc-${row.key}`}
                  rows={2}
                  value={row.description}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) =>
                    setCollection(
                      "issues",
                      values.issues.map((item) =>
                        item.key === row.key ? { ...item, description: event.target.value } : item
                      )
                    )
                  }
                />
              )}
            </ConstructionField>

            <div className="row" style={{ gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
              <ConstructionField
                label={t("construction.dailyReports.issues.field.severity")}
                htmlFor={`construction-daily-issue-sev-${row.key}`}
                style={{ flex: "1 1 130px" }}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id={`construction-daily-issue-sev-${row.key}`}
                    value={row.severity}
                    aria-describedby={describedBy}
                    style={{ ...controlStyle(invalid), minHeight: 44 }}
                    onChange={(event) =>
                      setCollection(
                        "issues",
                        values.issues.map((item) =>
                          item.key === row.key ? { ...item, severity: event.target.value } : item
                        )
                      )
                    }
                  >
                    {ISSUE_SEVERITIES.map((code) => (
                      <option key={code} value={code}>
                        {t(`construction.issueSeverity.${code}`)}
                      </option>
                    ))}
                  </select>
                )}
              </ConstructionField>

              <label
                className="row"
                style={{ gap: 8, alignItems: "center", fontSize: 13, minHeight: 44 }}
              >
                <input
                  type="checkbox"
                  checked={row.resolved}
                  onChange={(event) =>
                    setCollection(
                      "issues",
                      values.issues.map((item) =>
                        item.key === row.key ? { ...item, resolved: event.target.checked } : item
                      )
                    )
                  }
                />
                {t("construction.dailyReports.issues.field.resolved")}
              </label>
            </div>
          </RowFrame>
        ))}
        <AddRowButton
          label={t("construction.dailyReports.issues.addAction")}
          disabled={values.issues.length >= MAX_COLLECTION_ROWS}
          onClick={() => setCollection("issues", [...values.issues, emptyIssueRow()])}
        />
      </Section>

      {mode === "create" ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("construction.dailyReports.attachment.title")}:{" "}
          {t("construction.dailyReports.attachment.emptyTitle")}
        </p>
      ) : null}

      <div className="row bhc-sticky-bar" style={{ gap: 8, flexWrap: "wrap", padding: "10px 0" }}>
        <button
          type="submit"
          className="bh-btn"
          data-variant="primary"
          data-size="lg"
          disabled={save.loading}
          aria-busy={save.loading || undefined}
          data-testid="construction-daily-form-submit"
        >
          {save.loading ? t("construction.common.submitInProgress") : t("construction.common.save")}
        </button>
        {onCancel ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            data-size="lg"
            disabled={save.loading}
            onClick={onCancel}
          >
            {t("construction.common.cancel")}
          </button>
        ) : null}
      </div>

      <ConstructionVersionConflictDialog
        error={save.error}
        hasUnsavedChanges
        onReload={() => {
          save.reset();
          router.refresh();
        }}
        onDismiss={() => save.reset()}
      />
    </form>
  );
}

// =============================================================================
// Кирпичҳои форма
// =============================================================================

/**
 * Бахши ПЕЧОНИДАШАВАНДА.
 *
 * `<details>` қасдан: он БЕ JavaScript кор мекунад, бинобар ин ҳатто дар
 * фосилаи то hydration корбар метавонад бахшро кушояд ва хонад.
 */
function Section({
  id,
  title,
  count,
  defaultOpen = false,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      data-testid={`construction-daily-section-${id}`}
      style={{ ...panelStyle, padding: 0 }}
    >
      <summary
        className="bhc-focusable"
        style={{
          cursor: "pointer",
          padding: "12px 16px",
          fontWeight: 600,
          fontSize: 15,
          minHeight: 44,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span>{title}</span>
        {count === undefined ? null : (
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
            {count}
          </span>
        )}
      </summary>
      <div
        className="stack"
        style={{ gap: 10, padding: "12px 16px 16px", borderTop: `1px solid ${constructionColors.border}` }}
      >
        {children}
      </div>
    </details>
  );
}

/** Печонаи як сатри коллексия бо тугмаи «бардоштан». */
function RowFrame({
  testId,
  onRemove,
  children,
}: {
  testId: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <div
      data-testid={testId}
      className="stack"
      style={{
        gap: 8,
        border: `1px solid ${constructionColors.border}`,
        borderRadius: 8,
        background: constructionColors.surfaceMuted,
        padding: 12,
      }}
    >
      {children}
      <button
        type="button"
        className="bh-btn"
        data-variant="ghost"
        data-size="lg"
        style={{ justifySelf: "start" }}
        onClick={onRemove}
      >
        {t("construction.common.delete")}
      </button>
    </div>
  );
}

function AddRowButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="bh-btn"
      data-variant="secondary"
      data-size="lg"
      disabled={disabled}
      style={{ justifySelf: "start" }}
      onClick={onClick}
    >
      <IconAdd size={16} />
      {label}
    </button>
  );
}

/** Шумораи сатрҳои ВОҚЕӢ (холиҳо ҳисоб намешаванд) — ҳамон чизе, ки меравад. */
function summarize(values: DailyFormValues): Record<string, number> {
  const collections = collectionsFrom(values);
  return {
    work_entries: collections.work_entries.length,
    worker_entries: collections.worker_entries.length,
    equipment_entries: collections.equipment_entries.length,
    material_notes: collections.material_notes.length,
    issues: collections.issues.length,
  };
}
