"use client";

// Таҳлили сохтмон — ҳашт endpoint-и `/construction/analytics/*` + лентаи ягона.
//
// *** ЧАРО ҲАШТ ДАРХОСТ, НА ЯК ***
// Backend қасдан ҳашт роҳи ҷудогона дорад ва ҳар яке даҳҳо aggregate мебарад.
// Кушодани саҳифа бо ҳамаи онҳо дар як лаҳза пойгоҳро мекушт, бинобар ин
// танҳо бахши ФАЪОЛ дархост мефиристад (`enabled: section === …`), ва бахши
// фаъол дар URL мемонад — пайванди «ин рақамҳоро бинед» кор мекунад.
//
// *** ЧАРО ДАВРАИ ПЕШФАРЗ НЕСТ ***
// `ConstructionAnalyticsQuerySerializer` ҳеҷ давраи пешфарз надорад ва ин
// қасдан аст: дар сохтмон нисфи маълумот дар ОЯНДА аст ва тирезаи пешфарз
// нақшаро пинҳон мекард. UI ҳамин рафторро такрор мекунад — санаҳо холӣ
// мемонанд, то корбар маҳз он чизеро бинад, ки backend ҳисоб кардааст.
//
// *** ЧАРО `filters`-и ҷавоб ОШКОРО НИШОН ДОДА МЕШАВАД ***
// Ин ЭХОи филтрҳои ТАТБИҚШУДА аст, на рӯйхати вариантҳо. Маҳз ҳамин ном
// (`filters`) дар Phase 4.5 нодуруст хонда шуд ва саҳифа холӣ монд. Ҳоло он
// дар блоки алоҳида бо номи ошкоро «Филтрҳои татбиқшуда» намоён аст: агар
// сервер филтрро НАТАТБИҚ кунад, корбар инро ФАВРАН мебинад.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CONSTRUCTION_TIMELINE_ENTITY_TYPES,
  type ConstructionDailyReportAnalytics,
  type ConstructionDefectAnalytics,
  type ConstructionDocumentAnalytics,
  type ConstructionInspectionAnalytics,
  type ConstructionProgressAnalytics,
  type ConstructionScheduleAnalytics,
  type ConstructionSummary,
  type ConstructionTaskAnalytics,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import { useCrmRealtimeEvent } from "../../../features/crm/shared/hooks";
import {
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionTimeline,
  constructionColors,
  controlStyle,
  panelStyle,
  useConstructionError,
} from "../../../features/construction/shared";
import {
  DocsAsyncState,
  DocsDate,
  DocsDateTime,
  DocsTable,
  MetricGroups,
  MetricList,
  ProjectSelect,
  metricUnitKey,
  type DocsColumn,
} from "../../../features/construction/docs/components/DocsPrimitives";
import {
  breakdownRows,
  certificateRows,
  dailyReportRows,
  defectRows,
  documentApprovalRows,
  documentDistributionRows,
  documentRows,
  inspectionRows,
  metricsToCsvRows,
  progressRows,
  scheduleGroups,
  summaryGroups,
  taskRows,
  type MetricGroup,
  type MetricRow,
} from "../../../features/construction/docs/analyticsMetrics";
import {
  ANALYTICS_FILTER_DEFAULTS,
  ANALYTICS_SECTIONS,
  ANALYTICS_SECTION_KEYS,
  DOCS_PERMISSIONS,
  TIMELINE_PAGE_SIZE,
  type AnalyticsFilterValues,
  type AnalyticsSection,
} from "../../../features/construction/docs/constants";
import {
  useAnalyticsSection,
  useConstructionTimeline,
  useProjectNames,
} from "../../../features/construction/docs/hooks";
import { useDocsText } from "../../../features/construction/docs/messages";
import {
  csvFileName,
  downloadCsv,
  toCsv,
} from "../../../features/construction/docs/csv";

/**
 * Қисми ПЕЧОНАи ҳар ҷавоби таҳлил (`_EnvelopeSerializer`).
 *
 * Танҳо ҳамон ду майдон эълон мешавад, ки саҳифа ВОҚЕАН мехонад. Эълони типи
 * пурраи иттиҳод (ҳашт ҷавоб) ин ҷо чизе намедод: ҳар ҳашт ҳамон печонаро
 * доранд ва фарқи онҳо дар ҷои дигар render мешавад.
 */
type AnalyticsEnvelopeLike = {
  generated_at?: string;
  filters?: Record<string, string | null>;
};

/** Ҳолати саҳифа дар URL: филтрҳо + бахш + саҳифаи лента. */
const PAGE_DEFAULTS = {
  ...ANALYTICS_FILTER_DEFAULTS,
  section: "summary" as string,
  entity_type: "",
  entity_id: "",
  tpage: 1,
};

/**
 * Номи МАЙДОНИ эхо -> калиди матни он.
 *
 * *** ЧАРО ХАРИТАИ ДАСТӢ, НА `key` ***
 * `filters_echo()`-и backend калидҳои snake_case-и англисӣ медиҳад
 * (`work_package`, `manager`). Онҳо рост ба экран мерафтанд ва корбари тоҷик
 * дар блоки «Филтрҳои татбиқшуда» сатри `work_package: —`-ро медид. Матни
 * майдонҳо АЙНАН ҳамон аст, ки дар худи филтрҳо истифода мешавад — вагарна як
 * майдон дар ду ҷои саҳифа ду ном мегирифт.
 *
 * Калиди НОШИНОС (майдони нави сервер) ҳамчун худи ном мемонад: пинҳон кардани
 * он бадтар аст — он гоҳ филтри татбиқшуда умуман нонамоён мешуд.
 */
const FILTER_ECHO_LABEL_KEYS: Record<string, string> = {
  project: "construction.common.project",
  building: "construction.common.building",
  phase: "construction.nodeType.phase",
  work_package: "construction.nodeType.work_package",
  manager: "construction.common.responsible",
  status: "construction.common.status",
  severity: "construction.common.severity",
};

function filterLabel(key: string, translate: (key: string) => string): string {
  const labelKey = FILTER_ECHO_LABEL_KEYS[key];
  return labelKey === undefined ? key : translate(labelKey);
}

export default function ConstructionAnalyticsPage() {
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const canView = hasPermission(DOCS_PERMISSIONS.view);
  const [state, setState] = useQueryState<typeof PAGE_DEFAULTS>(PAGE_DEFAULTS);
  const [exported, setExported] = useState<string | null>(null);

  const section: AnalyticsSection = (ANALYTICS_SECTIONS as readonly string[]).includes(
    state.section
  )
    ? (state.section as AnalyticsSection)
    : "summary";

  // Танҳо майдонҳои ФИЛТР ба API мераванд; `section`/`tpage` ҳолати UI-анд ва
  // фиристодани онҳо 400-и «майдони номаълум» намедиҳад, вале query-и
  // бемаъно месохт ва кэши backend-ро мешикаст.
  const values: AnalyticsFilterValues = useMemo(() => {
    const next = { ...ANALYTICS_FILTER_DEFAULTS };
    for (const key of Object.keys(ANALYTICS_FILTER_DEFAULTS) as (keyof AnalyticsFilterValues)[]) {
      next[key] = String(state[key] ?? "");
    }
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(state)]);

  const projects = useProjectNames(canView);

  const api = client.construction.analytics;
  const summary = useAnalyticsSection<ConstructionSummary>(
    (query) => api.summary(query),
    values,
    canView && section === "summary"
  );
  const progress = useAnalyticsSection<ConstructionProgressAnalytics>(
    (query) => api.progress(query),
    values,
    canView && section === "progress"
  );
  const schedule = useAnalyticsSection<ConstructionScheduleAnalytics>(
    (query) => api.schedule(query),
    values,
    canView && section === "schedule"
  );
  const tasks = useAnalyticsSection<ConstructionTaskAnalytics>(
    (query) => api.tasks(query),
    values,
    canView && section === "tasks"
  );
  const dailyReports = useAnalyticsSection<ConstructionDailyReportAnalytics>(
    (query) => api.dailyReports(query),
    values,
    canView && section === "dailyReports"
  );
  const inspections = useAnalyticsSection<ConstructionInspectionAnalytics>(
    (query) => api.inspections(query),
    values,
    canView && section === "inspections"
  );
  const defects = useAnalyticsSection<ConstructionDefectAnalytics>(
    (query) => api.defects(query),
    values,
    canView && section === "defects"
  );
  const documents = useAnalyticsSection<ConstructionDocumentAnalytics>(
    (query) => api.documents(query),
    values,
    canView && section === "documents"
  );
  const timeline = useConstructionTimeline(
    values,
    {
      entity_type: String(state.entity_type ?? ""),
      entity_id: String(state.entity_id ?? ""),
      page: Number(state.tpage) || 1,
    },
    canView && section === "timeline"
  );

  // *** ЧАРО МАЪЛУМОТ БА CONST-и МАҲАЛЛӢ ГИРИФТА МЕШАВАД ***
  // `query.data` майдони ТАҒЙИРЁБАНДАи объект аст. TypeScript танги
  // (`!== null`)-ро дар дохили callback-и `render` НИГОҲ НАМЕДОРАД: он
  // фарз мекунад, ки байни санҷиш ва даъват касе майдонро иваз карда
  // метавонад. Бо `const`-и маҳаллӣ танг устувор мемонад ва ҳеҷ `!` ё `as`
  // лозим нест — яъне ҳеҷ ҷо ҳимояи типҳо хомӯш карда намешавад.
  const summaryData = summary.data;
  const progressData = progress.data;
  const scheduleData = schedule.data;
  const tasksData = tasks.data;
  const dailyData = dailyReports.data;
  const inspectionData = inspections.data;
  const defectData = defects.data;
  const documentData = documents.data;

  const active = {
    summary,
    progress,
    schedule,
    tasks,
    dailyReports,
    inspections,
    defects,
    documents,
    timeline,
  }[section];

  // *** ЧАРО ТАҲЛИЛ БА REALTIME ОБУНА МЕШАВАД ***
  // Мизи таҳлил ягона экранест, ки роҳбар онро КУШОДА мемонад ва «ҳозир чӣ
  // шуд»-ро мебинад. Backend рӯйдодҳои сохтмонро тавассути канали ягонаи
  // огоҳинома (`wire analytics realtime celery`) пахш мекунад; бе обуна саҳифа
  // ба суратгирии лаҳзаи кушодан табдил меёфт.
  //
  // *** ЧАРО ИН ҶО ДИГАР `configureCrmRealtime` НЕСТ (Phase 14) ***
  // Танзим ба `(protected)/layout.tsx` кӯчонида шуд. Даъват ИДЕМПОТЕНТ НЕСТ:
  // он пайвасти пешинаро пурра мебандад (`shutdown()`). Аз Phase 14 зангӯлаи
  // қабати умумӣ ба ҳамон канал обуна мешавад, ва танзими такрории ин саҳифа
  // ҳангоми вуруд socket-и онро аз нав месохт, ҳангоми баромадан бошад онро
  // мекушт. Саҳифа ҳамоно ҳамаи рӯйдодҳоро мегирад: обуна ба пайвасти ЯГОНАи
  // сатҳи модул меравад ва танҳо ref-count-ро зиёд мекунад.
  //
  // Префикси холӣ — ҲАМАИ рӯйдодҳо: бахши фаъол пас аз ҳар навсозии зинда аз нав
  // хонда мешавад, то рақамҳо ба ҳолати воқеӣ мувофиқ монанд.
  useCrmRealtimeEvent("", () => {
    if (canView) active.reload();
  });

  /**
   * Сатрҳои ҲАМВОРи бахши ҷорӣ — маҳз онҳо ба CSV мераванд.
   *
   * Ҷадвалҳои иловагӣ (динамика, тақсимот аз рӯи бино) дар содирот НЕСТанд:
   * як файли CSV метавонад ЯК ҷадвал дошта бошад, ва «чандҷадвала» дар Excel
   * ба омехтаи хондашаванда табдил меёфт.
   */
  const csvRows: MetricRow[] = useMemo(() => {
    if (section === "summary" && summaryData !== null) {
      return summaryGroups(summaryData).flatMap((group) => group.rows);
    }
    if (section === "progress" && progressData !== null) return progressRows(progressData);
    if (section === "schedule" && scheduleData !== null) {
      return scheduleGroups(scheduleData).flatMap((group) => group.rows);
    }
    if (section === "tasks" && tasksData !== null) return taskRows(tasksData);
    if (section === "dailyReports" && dailyData !== null) return dailyReportRows(dailyData);
    if (section === "inspections" && inspectionData !== null) {
      return [...inspectionRows(inspectionData), ...certificateRows(inspectionData.certificates)];
    }
    if (section === "defects" && defectData !== null) return defectRows(defectData);
    if (section === "documents" && documentData !== null) {
      return [
        ...documentRows(documentData),
        ...documentApprovalRows(documentData.approvals),
        ...documentDistributionRows(documentData.distributions),
      ];
    }
    return [];
  }, [
    dailyData,
    defectData,
    documentData,
    inspectionData,
    progressData,
    scheduleData,
    section,
    summaryData,
    tasksData,
  ]);

  const exportCsv = useCallback(() => {
    const headers = [
      dt("construction.analytics.dashboard.metric"),
      dt("construction.analytics.dashboard.value"),
      dt("construction.analytics.dashboard.unit"),
    ];
    const rows = metricsToCsvRows(csvRows, dt).map((cells) => {
      const [label, value, kind] = cells as [string, string, MetricRow["kind"]];
      const unitKey = metricUnitKey(kind);
      return [label, value, unitKey === null ? "" : dt(unitKey)];
    });
    const name = csvFileName(`construction-${section}`, new Date().toISOString().slice(0, 10));
    // `downloadCsv` дар муҳити бе `document` (SSR, тест) `false` бармегардонад
    // ва саҳифа ҳеҷ гоҳ намеафтад.
    downloadCsv(name, toCsv(headers, rows));
    setExported(name);
  }, [csvRows, dt, section]);

  if (!canView) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader title={dt("construction.analytics.dashboard.title")} />
        <ConstructionErrorState variant="forbidden" requiredPermission={DOCS_PERMISSIONS.view} />
      </div>
    );
  }

  // Ҳашт ҷавоби таҳлил ҲАМА ҳамон печонаро доранд (`_EnvelopeSerializer`):
  // `date_from`, `date_to`, `generated_at`, `filters`. Лента печона надорад —
  // он ҷавоби саҳифабандишуда аст, бинобар ин ошкоро `null` мешавад.
  const envelope: AnalyticsEnvelopeLike | null =
    section === "timeline" ? null : ((active.data ?? null) as AnalyticsEnvelopeLike | null);

  const activeFilterCount = (
    Object.keys(ANALYTICS_FILTER_DEFAULTS) as (keyof AnalyticsFilterValues)[]
  ).filter((key) => values[key] !== ANALYTICS_FILTER_DEFAULTS[key]).length;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={dt("construction.analytics.dashboard.title")}
        subtitle={dt("construction.analytics.dashboard.subtitle")}
        actions={
          <>
            <button
              type="button"
              className="bhc-focusable"
              onClick={() => active.reload()}
              disabled={active.loading}
            >
              {t("construction.common.refresh")}
            </button>
            <button
              type="button"
              className="bhc-focusable"
              onClick={exportCsv}
              disabled={csvRows.length === 0}
            >
              {dt("construction.analytics.dashboard.exportCsv")}
            </button>
          </>
        }
        meta={
          <>
            {summary.data?.cached && section === "summary" ? (
              <ConstructionStatusBadge
                label={dt("construction.analytics.dashboard.cached")}
                tone="warning"
                title={dt("construction.analytics.dashboard.cachedHint")}
              />
            ) : null}
            {envelope?.generated_at ? (
              <span>
                {dt("construction.analytics.dashboard.generatedAt")}:{" "}
                <DocsDateTime value={envelope.generated_at} />
              </span>
            ) : null}
            <span>{dt("construction.analytics.dashboard.exportHint")}</span>
          </>
        }
      />

      {/* Бахшҳо ҳамчун навигатсия: ҳар яке дар URL мемонад. */}
      <nav aria-label={dt("construction.analytics.dashboard.section")}>
        <ul
          className="row"
          style={{ listStyle: "none", margin: 0, padding: 0, gap: 8, flexWrap: "wrap" }}
        >
          {ANALYTICS_SECTIONS.map((item) => (
            <li key={item}>
              <button
                type="button"
                className="bhc-focusable"
                aria-current={item === section ? "page" : undefined}
                data-section={item}
                onClick={() => setState({ section: item, tpage: 1 })}
                style={{
                  fontWeight: item === section ? 700 : 400,
                  borderBottom:
                    item === section ? `2px solid ${constructionColors.accent}` : "2px solid transparent",
                }}
              >
                {t(ANALYTICS_SECTION_KEYS[item])}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <ConstructionFilters
        activeCount={activeFilterCount}
        onClear={() => setState({ ...ANALYTICS_FILTER_DEFAULTS, tpage: 1 })}
      >
        <ConstructionField label={t("construction.common.dateFrom")} htmlFor="analytics-date-from">
          {({ describedBy }) => (
            <input
              id="analytics-date-from"
              type="date"
              value={values.date_from}
              onChange={(event) => setState({ date_from: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
        <ConstructionField label={t("construction.common.dateTo")} htmlFor="analytics-date-to">
          {({ describedBy }) => (
            <input
              id="analytics-date-to"
              type="date"
              value={values.date_to}
              onChange={(event) => setState({ date_to: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
        <ProjectSelect
          id="analytics-project"
          value={values.project}
          onChange={(value) => setState({ project: value, tpage: 1 })}
          options={projects.options}
          loading={projects.loading}
          loadFailed={projects.options.length === 0 && !projects.loading}
        />
        <ConstructionField label={t("construction.common.wbsNode")} htmlFor="analytics-phase">
          {({ describedBy }) => (
            <input
              id="analytics-phase"
              type="text"
              value={values.phase}
              placeholder={t("construction.nodeType.phase")}
              onChange={(event) => setState({ phase: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
        <ConstructionField
          label={t("construction.nodeType.work_package")}
          htmlFor="analytics-work-package"
        >
          {({ describedBy }) => (
            <input
              id="analytics-work-package"
              type="text"
              value={values.work_package}
              onChange={(event) => setState({ work_package: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
        <ConstructionField label={t("construction.common.responsible")} htmlFor="analytics-manager">
          {({ describedBy }) => (
            <input
              id="analytics-manager"
              type="text"
              value={values.manager}
              onChange={(event) => setState({ manager: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
        <ConstructionField label={t("construction.common.status")} htmlFor="analytics-status">
          {({ describedBy }) => (
            <input
              id="analytics-status"
              type="text"
              value={values.status}
              onChange={(event) => setState({ status: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
        {/* `construction.severity` НЕСТ — он namespace-и ҚИМАТҲО аст
            (`construction.severity.low` ва ғ.). Барчаспи майдон калиди ҷудо
            дорад, вагарна `translate()` худи калидро ба экран мебарорад. */}
        <ConstructionField label={t("construction.common.severity")} htmlFor="analytics-severity">
          {({ describedBy }) => (
            <input
              id="analytics-severity"
              type="text"
              value={values.severity}
              onChange={(event) => setState({ severity: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
      </ConstructionFilters>

      {/* ЭХОи филтрҳои ТАТБИҚШУДА — дарси Phase 4.5 дар як блок. */}
      {envelope?.filters ? (
        <section
          aria-label={dt("construction.analytics.dashboard.appliedFilters")}
          style={{ ...panelStyle, padding: 12 }}
        >
          <h2 style={{ margin: "0 0 6px", fontSize: 13 }}>
            {dt("construction.analytics.dashboard.appliedFilters")}
          </h2>
          <ul className="row" style={{ listStyle: "none", margin: 0, padding: 0, gap: 12, flexWrap: "wrap", fontSize: 12 }}>
            {Object.entries(envelope.filters).map(([key, value]) => (
              <li key={key}>
                <span className="muted">{filterLabel(key, t)}</span>:{" "}
                {value === null || value === "" ? "—" : value}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {exported !== null ? (
        <p role="status" aria-live="polite" className="muted" style={{ margin: 0, fontSize: 12 }}>
          {exported}
        </p>
      ) : null}

      {/* --- мазмуни бахш --- */}
      {section === "timeline" ? (
        <TimelineSection
          state={state}
          setState={setState}
          query={timeline}
          errorMessage={errors.message(timeline.error)}
        />
      ) : (
        <DocsAsyncState
          loading={active.loading}
          error={active.error}
          empty={active.data === null}
          errorMessage={errors.message(active.error)}
          requestId={errors.requestId(active.error)}
          requiredPermission={errors.requiredPermission(active.error)}
          forbidden={Boolean(errors.requiredPermission(active.error))}
          businessRule={errors.isBusinessRule(active.error)}
          onRetry={() => active.reload()}
          filtered={activeFilterCount > 0}
        >
          <div className="stack" style={{ gap: 20 }}>
            {section === "summary" && summaryData !== null ? (
              <MetricGroups groups={summaryGroups(summaryData)} />
            ) : null}

            {section === "progress" && progressData !== null ? (
              <>
                <MetricList rows={progressRows(progressData)} />
                <SubTable
                  title={dt("construction.analytics.dashboard.trend")}
                  columns={[
                    { key: "date", header: t("construction.common.today"), render: (r) => <DocsDate value={r.date} /> },
                    { key: "planned", header: t("construction.common.planned"), render: (r) => r.planned },
                    { key: "actual", header: t("construction.common.actual"), render: (r) => r.actual },
                    { key: "variance", header: dt("construction.analytics.metric.variance"), render: (r) => r.variance },
                    { key: "projects", header: dt("construction.analytics.metric.projects"), render: (r) => String(r.projects) },
                  ]}
                  rows={progressData.trend}
                  rowKey={(r) => r.date}
                />
                <SubTable
                  title={dt("construction.analytics.dashboard.byPhase")}
                  columns={[
                    { key: "code", header: t("construction.common.code"), render: (r) => r.code },
                    { key: "name", header: t("construction.common.name"), render: (r) => r.name },
                    { key: "planned", header: t("construction.common.planned"), render: (r) => r.planned },
                    { key: "actual", header: t("construction.common.actual"), render: (r) => r.actual },
                    { key: "variance", header: dt("construction.analytics.metric.variance"), render: (r) => r.variance },
                  ]}
                  rows={progressData.by_phase}
                  rowKey={(r) => r.node_id}
                />
                <SubTable
                  title={dt("construction.analytics.dashboard.byBuilding")}
                  columns={[
                    { key: "building_id", header: t("construction.common.name"), render: (r) => r.building_id },
                    { key: "node_count", header: t("construction.common.total"), render: (r) => String(r.node_count) },
                    { key: "planned", header: t("construction.common.planned"), render: (r) => r.planned },
                    { key: "actual", header: t("construction.common.actual"), render: (r) => r.actual },
                    { key: "variance", header: dt("construction.analytics.metric.variance"), render: (r) => r.variance },
                  ]}
                  rows={progressData.by_building}
                  rowKey={(r) => r.building_id}
                />
              </>
            ) : null}

            {section === "schedule" && scheduleData !== null ? (
              <MetricGroups groups={scheduleGroups(scheduleData)} />
            ) : null}

            {section === "tasks" && tasksData !== null ? (
              <>
                <MetricList rows={taskRows(tasksData)} />
                <Breakdown
                  title={dt("construction.analytics.dashboard.byStatus")}
                  rows={breakdownRows(tasksData.by_status, "construction.taskStatus")}
                />
              </>
            ) : null}

            {section === "dailyReports" && dailyData !== null ? (
              <>
                <MetricList rows={dailyReportRows(dailyData)} />
                <Breakdown
                  title={dt("construction.analytics.dashboard.byStatus")}
                  rows={breakdownRows(dailyData.by_status, "construction.dailyReportStatus")}
                />
                <SubTable
                  title={dt("construction.analytics.dashboard.missingByProject")}
                  columns={[
                    { key: "project_id", header: t("construction.common.project"), render: (r) => projects.names[r.project_id] ?? r.project_id },
                    { key: "expected_days", header: dt("construction.analytics.metric.expectedReportDays"), render: (r) => String(r.expected_days) },
                    { key: "reported_days", header: dt("construction.analytics.metric.reportedDays"), render: (r) => String(r.reported_days) },
                    { key: "missing_days", header: dt("construction.analytics.metric.missingDays"), render: (r) => String(r.missing_days) },
                  ]}
                  rows={dailyData.missing_by_project}
                  rowKey={(r) => r.project_id}
                />
              </>
            ) : null}

            {section === "inspections" && inspectionData !== null ? (
              <>
                <MetricList rows={inspectionRows(inspectionData)} />
                <Breakdown
                  title={dt("construction.analytics.dashboard.byStatus")}
                  rows={breakdownRows(inspectionData.by_status, "construction.inspectionStatus")}
                />
                <Breakdown
                  title={dt("construction.analytics.dashboard.certificates")}
                  rows={certificateRows(inspectionData.certificates)}
                />
              </>
            ) : null}

            {section === "defects" && defectData !== null ? (
              <>
                <MetricList rows={defectRows(defectData)} />
                <Breakdown
                  title={dt("construction.analytics.dashboard.byStatus")}
                  rows={breakdownRows(defectData.by_status, "construction.defectStatus")}
                />
                <Breakdown
                  title={dt("construction.analytics.dashboard.bySeverity")}
                  rows={breakdownRows(defectData.by_severity, "construction.defectSeverity")}
                />
                <SubTable
                  title={dt("construction.analytics.dashboard.byCategory")}
                  columns={[
                    { key: "name", header: t("construction.common.name"), render: (r) => r.name || r.code },
                    { key: "total", header: t("construction.common.total"), render: (r) => String(r.total) },
                    { key: "open", header: t("construction.common.open"), render: (r) => String(r.open) },
                    { key: "critical", header: dt("construction.analytics.metric.criticalOpen"), render: (r) => String(r.critical) },
                  ]}
                  rows={defectData.by_category}
                  rowKey={(r) => r.code}
                />
                <SubTable
                  title={dt("construction.analytics.dashboard.byLocation")}
                  columns={[
                    { key: "location_label", header: t("construction.common.location"), render: (r) => r.location_label || r.location_id },
                    { key: "kind", header: t("construction.common.unit"), render: (r) => t(`construction.locationKind.${r.kind}`) },
                    { key: "total", header: t("construction.common.total"), render: (r) => String(r.total) },
                    { key: "open", header: t("construction.common.open"), render: (r) => String(r.open) },
                  ]}
                  rows={defectData.by_location}
                  rowKey={(r) => r.location_id}
                />
              </>
            ) : null}

            {section === "documents" && documentData !== null ? (
              <>
                <MetricList rows={documentRows(documentData)} />
                <Breakdown
                  title={dt("construction.analytics.dashboard.byStatus")}
                  rows={breakdownRows(documentData.by_status, "construction.documentStatus")}
                />
                <Breakdown
                  title={dt("construction.analytics.dashboard.approvals")}
                  rows={documentApprovalRows(documentData.approvals)}
                />
                <Breakdown
                  title={dt("construction.analytics.dashboard.distributions")}
                  rows={documentDistributionRows(documentData.distributions)}
                />
                <Breakdown
                  title={dt("construction.analytics.dashboard.certificates")}
                  rows={certificateRows(documentData.certificates)}
                />
              </>
            ) : null}
          </div>
        </DocsAsyncState>
      )}
    </div>
  );
}

/** Гурӯҳи метрикаҳо бо сарлавҳа. */
function Breakdown({ title, rows }: { title: string; rows: readonly MetricRow[] }) {
  return (
    <section aria-label={title} className="stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>
      <MetricList rows={rows} />
    </section>
  );
}

/**
 * Ҷадвали иловагии бахш (динамика, тақсимот).
 *
 * `NoInfer` дар `columns` ва `rowKey` қасдан аст: бе он TypeScript кӯшиш
 * мекард `T`-ро аз параметри `render` (ҷои КОНТРАВАРИАНТӢ) низ ҳисоб кунад ва
 * ба `unknown` мефтод — он гоҳ ҳар `r.date` дар call-site хато медод. Ҳоло
 * ягона манбаи ҳисоб `rows` аст.
 */
function SubTable<T>({
  title,
  columns,
  rows,
  rowKey,
}: {
  title: string;
  columns: ReadonlyArray<DocsColumn<NoInfer<T>>>;
  rows: readonly T[];
  rowKey: (row: NoInfer<T>) => string;
}) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title} className="stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>
      <DocsTable caption={title} columns={columns} rows={rows} rowKey={rowKey} />
    </section>
  );
}

/** Лентаи ЯГОНАи рӯйдодҳо бо филтри объект ва саҳифабандӣ. */
function TimelineSection({
  state,
  setState,
  query,
  errorMessage,
}: {
  state: typeof PAGE_DEFAULTS;
  setState: (patch: Partial<typeof PAGE_DEFAULTS>) => void;
  query: ReturnType<typeof useConstructionTimeline>;
  errorMessage: string;
}) {
  const { t } = useLocale();
  const page = Number(state.tpage) || 1;
  const count = query.data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(count / TIMELINE_PAGE_SIZE));

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <ConstructionField
          label={t("construction.timeline.column.entity")}
          htmlFor="timeline-entity-type"
        >
          {({ describedBy }) => (
            <select
              id="timeline-entity-type"
              value={String(state.entity_type ?? "")}
              onChange={(event) => setState({ entity_type: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            >
              <option value="">{t("construction.common.all")}</option>
              {CONSTRUCTION_TIMELINE_ENTITY_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.entity.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>
        <ConstructionField label={t("construction.common.code")} htmlFor="timeline-entity-id">
          {({ describedBy }) => (
            <input
              id="timeline-entity-id"
              type="text"
              value={String(state.entity_id ?? "")}
              onChange={(event) => setState({ entity_id: event.target.value, tpage: 1 })}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>
      </div>

      {query.loading && query.data === null ? <ConstructionLoadingState rows={4} /> : null}

      <ConstructionTimeline
        entries={(query.data?.results ?? []).map((event) => ({
          id: event.id,
          entity_type: event.entity_type,
          entity_id: event.entity_id,
          from_status: event.from_status,
          to_status: event.to_status,
          reason: event.reason,
          changed_by: event.changed_by,
          changed_by_name: event.changed_by_name,
          occurred_at: event.occurred_at,
          metadata: event.metadata,
        }))}
        loading={query.loading}
        error={query.error === null ? null : errorMessage}
        onRetry={query.reload}
        hasMore={page < pageCount}
        onLoadMore={() => setState({ tpage: page + 1 })}
        loadingMore={query.loading}
      />

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("construction.common.page")} {page} {t("construction.common.of")} {pageCount} ·{" "}
        {t("construction.common.total")}: {count}
      </p>
    </div>
  );
}
