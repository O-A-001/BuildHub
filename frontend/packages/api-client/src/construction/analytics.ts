// API-и dashboard, analytics ва timeline — `/construction/analytics/*`,
// `/construction/timeline/`.
//
// *** РОҲҲО АЗ КУҶО МЕОЯНД ***
// `views_analytics.ANALYTICS_URLPATTERNS` онҳоро эълон мекунад ва оркестратор
// ҳамон рӯйхатро дар `urls.py` ЯК сатр дохил мекунад (ҳамон намунаи
// `SCHEDULE_URLPATTERNS`). Тести қарордод роҳҳоро аз ҳамон файл мехонад,
// бинобар ин ивази сегмент дар backend ин ҷоро СУРХ мекунад.
//
// ТАРТИБ: `analytics/…` ва `timeline/` сегментҳои СОБИТанд ва бояд ПЕШ аз
// `router.urls` истанд — вагарна `DefaultRouter` калимаи `analytics`-ро ҳамчун
// `pk` мегирад ва саҳифаи dashboard 404 мегирад (камбудии `filter-options`-и
// Phase 4).
//
// *** ЧАРО ИН ҶО ҲАМ ҲИСОБОТИ ДОМЕН ҲАСТ ***
// `criticalPath`, `baselineCompare` ва `projectProgress` роҳи ХУДРО доранд ва
// дар домени ҷадвал/пешрафт зиндагӣ мекунанд. Саҳифаи «Обзор» ҳамаашро якҷоя
// мехоҳад, бинобар ин ин ҷо танҳо ИСТИНОД ба ҳамон роҳ гузошта мешавад —
// на роҳи нав.

import type {
  BaselineCompareResponse,
  ConstructionAnalyticsQuery,
  ConstructionDailyReportAnalytics,
  ConstructionDefectAnalytics,
  ConstructionDocumentAnalytics,
  ConstructionInspectionAnalytics,
  ConstructionProgressAnalytics,
  ConstructionScheduleAnalytics,
  ConstructionSummary,
  ConstructionTaskAnalytics,
  ConstructionTimelineEntry,
  ConstructionTimelineEvent,
  ConstructionTimelineQuery,
  ConstructionTimelineSource,
  CriticalPathResponse,
  Paginated,
  ProgressSnapshot,
  ProjectProgressParams,
  ProjectProgressReport,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, projectPath, type ConstructionHttp } from "./http";

const ANALYTICS = `${CONSTRUCTION_ROOT}analytics/`;
const TIMELINE = `${CONSTRUCTION_ROOT}timeline/`;

/**
 * Сарчашмаи таърихи ЯК объект -> префикси роҳи он.
 *
 * Ҳарфҳо АЙНАН ҳамонанд, ки дар `urls.py` ҳамчун префикси router сабт шудаанд;
 * тести қарордод ҳамин харитаро бо `router.register` муқоиса мекунад.
 */
const TIMELINE_PATHS: Record<ConstructionTimelineSource, string> = {
  task: "tasks",
  daily_report: "daily-reports",
  inspection: "inspections",
  defect: "defects",
  document: "documents",
};

/**
 * Сарчашмаҳое, ки ҷавоби САҲИФАБАНДИШУДА медиҳанд.
 *
 * Танҳо `tasks` дар `history` `paginate_queryset`-ро даъват мекунад; боқимонда
 * рӯйхати ХОМ бармегардонанд. Фарқ дар типи ҷавоб дида мешавад, бинобар ин ду
 * методи ҷудогона вуҷуд дорад — як методи «ҳама чиз» даъваткунандаро маҷбур
 * мекард шакли ҷавобро тахмин кунад.
 */
export const PAGINATED_TIMELINE_SOURCES: readonly ConstructionTimelineSource[] = ["task"];

export function createConstructionAnalyticsApi(http: ConstructionHttp) {
  return {
    // --- dashboard ---
    /**
     * Сарлавҳаи dashboard — даҳ aggregate дар ЯК дархост.
     *
     * Ягона endpoint-и КЭШШАВАНДА; `response.cached` ошкоро мегӯяд, ки рақамҳо
     * аз кэш омадаанд.
     */
    summary(params?: ConstructionAnalyticsQuery): Promise<ConstructionSummary> {
      return http.get<ConstructionSummary>(`${ANALYTICS}summary/`, { ...params });
    },

    /** Нақша бар зидди воқеӣ + trend аз `ProgressSnapshot`. */
    progress(params?: ConstructionAnalyticsQuery): Promise<ConstructionProgressAnalytics> {
      return http.get<ConstructionProgressAnalytics>(`${ANALYTICS}progress/`, { ...params });
    },

    /** Дар вақт / дер / дар хатар — ҳам сатрҳо, ҳам marraҳо. */
    schedule(params?: ConstructionAnalyticsQuery): Promise<ConstructionScheduleAnalytics> {
      return http.get<ConstructionScheduleAnalytics>(`${ANALYTICS}schedule/`, { ...params });
    },

    /** Ҳолат, мӯҳлат ва вақти тасдиқи вазифаҳо. */
    tasks(params?: ConstructionAnalyticsQuery): Promise<ConstructionTaskAnalytics> {
      return http.get<ConstructionTaskAnalytics>(`${ANALYTICS}tasks/`, { ...params });
    },

    /** Интизоми ҳисоботдиҳӣ ва захираҳо (одам, техника, монеа). */
    dailyReports(
      params?: ConstructionAnalyticsQuery
    ): Promise<ConstructionDailyReportAnalytics> {
      return http.get<ConstructionDailyReportAnalytics>(`${ANALYTICS}daily-reports/`, {
        ...params,
      });
    },

    /** Сифат: гузашт/афтод, такрор, банди критикӣ ва сертификатҳо. */
    inspections(params?: ConstructionAnalyticsQuery): Promise<ConstructionInspectionAnalytics> {
      return http.get<ConstructionInspectionAnalytics>(`${ANALYTICS}inspections/`, { ...params });
    },

    /** Нуқсҳо: кушода/баста, мӯҳлат, категория ва ҷойгиршавӣ. */
    defects(params?: ConstructionAnalyticsQuery): Promise<ConstructionDefectAnalytics> {
      return http.get<ConstructionDefectAnalytics>(`${ANALYTICS}defects/`, { ...params });
    },

    /** Гардиши ҳуҷҷат: баррасӣ, тасдиқ, тақсимот ва сертификат. */
    documents(params?: ConstructionAnalyticsQuery): Promise<ConstructionDocumentAnalytics> {
      return http.get<ConstructionDocumentAnalytics>(`${ANALYTICS}documents/`, { ...params });
    },

    // --- timeline-и ЯГОНА ---
    /**
     * Лентаи рӯйдодҳои ТАМОМИ домен (`ConstructionStatusHistory`).
     *
     * Ҷавоб ҳамеша САҲИФАБАНДӢ мешавад: таърихи як лоиҳа даҳҳо ҳазор сатр
     * дорад. Ҳуҷҷати махфӣ аз рӯйхат хориҷ мешавад (санҷиши иҷозат дар view).
     */
    events(params?: ConstructionTimelineQuery): Promise<Paginated<ConstructionTimelineEvent>> {
      return http.getList<ConstructionTimelineEvent>(TIMELINE, { ...params });
    },

    // --- ҳисоботи домен (истинод, на роҳи нав) ---
    /**
     * Ҷамъбасти пешрафти ЯК лоиҳа: дарахт + нақша бар зидди воқеӣ.
     *
     * ЭЗОҲ: ин роҳ дар `urls.py` ба `ProjectProgressViewSet` баста шудааст.
     * Агар он 500 диҳад, сабаб дар frontend НЕСТ — ниг. гузориши агент.
     */
    projectProgress(
      projectId: UUID,
      params?: ProjectProgressParams
    ): Promise<ProjectProgressReport> {
      return http.get<ProjectProgressReport>(projectPath(projectId, "progress/"), { ...params });
    },

    /** Critical path — ҳамон роҳи домени ҷадвал, бе такрори мантиқ. */
    criticalPath(projectId: UUID): Promise<CriticalPathResponse> {
      return http.get<CriticalPathResponse>(projectPath(projectId, "schedule/critical-path/"));
    },

    /**
     * Суратҳои ТАЪРИХИИ ҷамъбаст (сатҳи лоиҳа, ҳадди аксар 365 сатр).
     *
     * Ҷавоб рӯйхати ХОМ аст, на саҳифабандишуда:
     * `ProjectProgressViewSet.snapshots` `Response(serializer(rows, many=True).data)`
     * бармегардонад ва ҳеҷ paginator надорад — бинобар ин `get`, на `getList`.
     */
    progressSnapshots(projectId: UUID): Promise<ProgressSnapshot[]> {
      return http.get<ProgressSnapshot[]>(projectPath(projectId, "progress/snapshots/"));
    },

    /**
     * Ҷамъбасти имрӯзро дар сурати таърихӣ мебандад (201).
     *
     * ҲАМОН роҳи `progressSnapshots`, вале бо `POST`: `urls.py` як `path`-ро
     * бо `{"get": "snapshots", "post": "capture_snapshot"}` васл мекунад, пас
     * сегменти `capture-snapshot/`-и `url_path`-и action ҲЕҶ ГОҲ дастрас нест.
     *
     * `as_of` аз QUERY хонда мешавад (`views_progress.capture_snapshot`), на
     * аз бадан, ва `ConstructionHttp.post` параметри query надорад — бинобар
     * ин он ба худи роҳ часпонда мешавад.
     */
    captureProgressSnapshot(projectId: UUID, asOf?: string): Promise<ProgressSnapshot[]> {
      const path = projectPath(projectId, "progress/snapshots/");
      const query = asOf === undefined || asOf === "" ? "" : `?as_of=${encodeURIComponent(asOf)}`;
      return http.post<ProgressSnapshot[]>(`${path}${query}`, {});
    },

    /** Муқоисаи нақшаи тасдиқшуда бо ҳолати ҷорӣ (`POST` — ниг. домени ҷадвал). */
    baselineCompare(projectId: UUID, baselineId: UUID): Promise<BaselineCompareResponse> {
      return http.post<BaselineCompareResponse>(
        projectPath(projectId, `baselines/${baselineId}/compare/`),
        {}
      );
    },

    // --- таърихи ЯК объект ---
    /**
     * Лентаи рӯйдодҳои як объект (рӯйхати ХОМ).
     *
     * Барои `source: "task"` ин метод ХАТОСТ — вазифа ҷавоби саҳифабандишуда
     * медиҳад; барои он `pagedTimeline` ҳаст.
     */
    timeline(
      source: Exclude<ConstructionTimelineSource, "task">,
      id: UUID
    ): Promise<ConstructionTimelineEntry[]> {
      return http.get<ConstructionTimelineEntry[]>(
        `${CONSTRUCTION_ROOT}${TIMELINE_PATHS[source]}/${id}/history/`
      );
    },

    /** Лентаи САҲИФАБАНДИШУДАи вазифа. */
    pagedTimeline(
      source: "task",
      id: UUID,
      params?: { page?: number; page_size?: number }
    ): Promise<Paginated<ConstructionTimelineEntry>> {
      return http.getList<ConstructionTimelineEntry>(
        `${CONSTRUCTION_ROOT}${TIMELINE_PATHS[source]}/${id}/history/`,
        { ...params }
      );
    },
  };
}

export type ConstructionAnalyticsApi = ReturnType<typeof createConstructionAnalyticsApi>;

/**
 * *** ЭЗОҲИ ТАЪРИХӢ: ин ҷо ҷои `ConstructionSnapshotPlaceholder` буд ***
 *
 * Шарҳи пешина мегуфт, ки «`urls.py` `snapshots`/`capture-snapshot`-ро САБТ
 * НАМЕКУНАД», ва аз ҳамин сабаб ду метод навишта нашуда буданд. Ин эътиқод
 * НОДУРУСТ буд: `apps/construction/urls.py` роҳи
 * `projects/<uuid:project_id>/progress/snapshots/`-ро бо ҳарду метод
 * (`get` -> `snapshots`, `post` -> `capture_snapshot`) васл мекунад ва он
 * дар стеки зинда 200 медиҳад. Дар натиҷа ду сарҳади КОРКУНАНДА бе мизоҷ
 * монданд — маҳз баръакси он камбудие, ки шарҳ пешгирӣ карданӣ буд.
 *
 * Ҳоло ҳарду метод дар боло ҳастанд (`progressSnapshots`,
 * `captureProgressSnapshot`) ва placeholder лозим нест — `ProgressSnapshot`
 * бевосита аз `@buildhub/types` меояд.
 */
