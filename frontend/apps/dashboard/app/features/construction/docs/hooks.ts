"use client";

// Ҳамаи дархостҳои бахши «Ҳуҷҷатҳо ва таҳлил» — ЯК ҷо.
//
// Ин ҷо ҳеҷ разметка нест: саҳифа танҳо ҳолат мегирад ва онро render мекунад.
// Ҳамон сарҳади `features/crm/*/hooks.ts`-и Phase 3.
//
// *** ЧАРО ФИЛТРҲО ОШКОРО БА ТИПИ API ТАБДИЛ МЕШАВАНД ***
// `useConstructionList` филтрҳоро ҳамчун қиматҳои ҲАМВОР нигоҳ медорад
// (сатр/рақам/мантиқӣ), зеро маҳз онҳо ба query string мераванд. Типи API
// бошад union-и танг мехоҳад (`status: ConstructionDocumentStatus`). Табдили
// «худкор» бо `as` тамоми ҳимояро мекушт: як хатои имло дар номи филтр
// (`doc_types` ба ҷои `doc_type`) хомӯшона мегузашт ва DRF онро НОДИДА
// мегирифт — маҳз камбудии Phase 4.5. Функсияҳои поён ҳар майдонро ОШКОРО
// мегузоранд, бинобар ин номи нодуруст компилятсияро мешиканад.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ConstructionAnalyticsQuery,
  ConstructionDocument,
  ConstructionDocumentApproval,
  ConstructionDocumentConfidentiality,
  ConstructionDocumentDiscipline,
  ConstructionDocumentDistribution,
  ConstructionDocumentFilters,
  ConstructionDocumentHistoryEntry,
  ConstructionDocumentListItem,
  ConstructionDocumentRevision,
  ConstructionDocumentStatus,
  ConstructionDocumentType,
  ConstructionTimelineEntityType,
  ConstructionTimelineEvent,
  ConstructionTimelineQuery,
  DistributionPurpose,
  DocumentTransmittal,
  DocumentTransmittalFilters,
  DocumentTransmittalListItem,
  NonWorkingDay,
  Paginated,
  Project,
  TransmittalStatus,
  UUID,
  WorkingCalendar,
  WorkingCalendarPreview,
} from "@buildhub/types";
import {
  useConstructionList,
  useConstructionQuery,
  type ConstructionListRequest,
  type ConstructionListState,
  type ConstructionQueryState,
} from "../shared";
import {
  ANALYTICS_FILTER_DEFAULTS,
  DOCUMENT_FILTER_DEFAULTS,
  TIMELINE_PAGE_SIZE,
  TRANSMITTAL_FILTER_DEFAULTS,
  type AnalyticsFilterValues,
  type DocumentFilterValues,
  type TransmittalFilterValues,
} from "./constants";

/** Сатри холиро ба `undefined` табдил медиҳад — вагарна `?status=` меравад. */
function orNone(value: string): string | undefined {
  return value === "" ? undefined : value;
}

// =============================================================================
// Ҳуҷҷатҳо
// =============================================================================
/** Филтрҳои ҳамвор -> `ConstructionDocumentFilters`-и типнок. */
export function documentQuery(
  params: ConstructionListRequest<DocumentFilterValues>
): ConstructionDocumentFilters {
  return {
    page: params.page,
    page_size: params.page_size,
    ordering: orNone(params.ordering),
    search: orNone(params.search),
    project: orNone(params.project),
    status: orNone(params.status) as ConstructionDocumentStatus | undefined,
    doc_type: orNone(params.doc_type) as ConstructionDocumentType | undefined,
    discipline: orNone(params.discipline) as ConstructionDocumentDiscipline | undefined,
    confidentiality: orNone(params.confidentiality) as
      | ConstructionDocumentConfidentiality
      | undefined,
    // `false` набояд ба query равад: `include_archived=false` ҳамон пешфарз аст
    // ва танҳо суроғаро ифлос мекард.
    include_archived: params.include_archived ? true : undefined,
  };
}

/**
 * `enabled` ҲАТМИСТ, на «хуб мебуд».
 *
 * Қоидаи hook-ҳои React иҷозат намедиҳад, ки саҳифа даъватро баъди санҷиши
 * иҷозат гузорад. Бе ин парчам саҳифа ҳатто ба корбари БЕ `construction.view`
 * дархост мефиристод: 403-и бефоида дар лог, сарбории беҳуда ва — муҳимтар —
 * тасдиқи ошкори мавҷудияти захира. Тест маҳз ҳаминро месанҷад.
 */
export function useDocumentList(enabled = true): ConstructionListState<
  ConstructionDocumentListItem,
  DocumentFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ConstructionListRequest<DocumentFilterValues>) =>
      client.construction.documents.list(documentQuery(params)),
    [client]
  );
  return useConstructionList<ConstructionDocumentListItem, DocumentFilterValues>({
    defaults: DOCUMENT_FILTER_DEFAULTS,
    fetch: fetchPage,
    enabled,
  });
}

export function useDocument(id: string): ConstructionQueryState<ConstructionDocument> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionDocument>(
    () => client.construction.documents.get(id),
    // `keepPreviousData: false` — маълумоти ҳуҷҷати ДИГАР набояд лаҳзае намоён
    // монад: корбар метавонист рақами ревизияи бегонаро дидан ва бовар кардан.
    { deps: [id], enabled: id !== "" }
  );
}

export function useDocumentRevisions(
  id: string
): ConstructionQueryState<ConstructionDocumentRevision[]> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionDocumentRevision[]>(
    () => client.construction.documents.listRevisions(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDocumentHistory(
  id: string
): ConstructionQueryState<ConstructionDocumentHistoryEntry[]> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionDocumentHistoryEntry[]>(
    () => client.construction.documents.history(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDocumentApprovals(
  id: string
): ConstructionQueryState<ConstructionDocumentApproval[]> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionDocumentApproval[]>(
    () => client.construction.documents.approvals(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDocumentDistributions(
  id: string
): ConstructionQueryState<ConstructionDocumentDistribution[]> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionDocumentDistribution[]>(
    () => client.construction.documents.distributions(id),
    { deps: [id], enabled: id !== "" }
  );
}

// =============================================================================
// Transmittal
// =============================================================================
export function transmittalQuery(
  params: ConstructionListRequest<TransmittalFilterValues>
): DocumentTransmittalFilters {
  return {
    page: params.page,
    page_size: params.page_size,
    ordering: orNone(params.ordering),
    search: orNone(params.search),
    project: orNone(params.project),
    status: orNone(params.status) as TransmittalStatus | undefined,
    purpose: orNone(params.purpose) as DistributionPurpose | undefined,
  };
}

export function useTransmittalList(enabled = true): ConstructionListState<
  DocumentTransmittalListItem,
  TransmittalFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ConstructionListRequest<TransmittalFilterValues>) =>
      client.construction.transmittals.list(transmittalQuery(params)),
    [client]
  );
  return useConstructionList<DocumentTransmittalListItem, TransmittalFilterValues>({
    defaults: TRANSMITTAL_FILTER_DEFAULTS,
    fetch: fetchPage,
    enabled,
  });
}

export function useTransmittal(id: string): ConstructionQueryState<DocumentTransmittal> {
  const { client } = useAuth();
  return useConstructionQuery<DocumentTransmittal>(
    () => client.construction.transmittals.get(id),
    { deps: [id], enabled: id !== "" }
  );
}

// =============================================================================
// Таҳлил
// =============================================================================
/** Филтрҳои ҳамвор -> `ConstructionAnalyticsQuery`. */
export function analyticsQuery(values: AnalyticsFilterValues): ConstructionAnalyticsQuery {
  return {
    date_from: orNone(values.date_from),
    date_to: orNone(values.date_to),
    project: orNone(values.project),
    building: orNone(values.building),
    phase: orNone(values.phase),
    work_package: orNone(values.work_package),
    manager: orNone(values.manager),
    status: orNone(values.status),
    severity: orNone(values.severity),
  };
}

/**
 * Ҳамон филтрҳо + объекти мушаххас барои лента.
 *
 * `entity_type` ошкоро cast мешавад: рӯйхат дар backend бо `_one_of` санҷида
 * мешавад ва қимати нодуруст 400 мегирад, бинобар ин UI бояд танҳо аз
 * `CONSTRUCTION_TIMELINE_ENTITY_TYPES` интихоб диҳад.
 */
export function timelineQuery(
  values: AnalyticsFilterValues,
  extra: { entity_type?: string; entity_id?: string; page?: number }
): ConstructionTimelineQuery {
  return {
    ...analyticsQuery(values),
    entity_type: orNone(extra.entity_type ?? "") as ConstructionTimelineEntityType | undefined,
    entity_id: orNone(extra.entity_id ?? ""),
    page: extra.page ?? 1,
    page_size: TIMELINE_PAGE_SIZE,
  };
}

/**
 * Калиди устувори филтрҳо барои `deps`.
 *
 * `JSON.stringify`-и худи объект кор намекунад: тартиби калидҳо аз `Object`
 * вобаста аст ва як тағйири бетартиб дархости нав мезад. Ин ҷо тартиб аз
 * рӯйхати САБТШУДАи пешфарзҳо гирифта мешавад.
 */
export function analyticsKey(values: AnalyticsFilterValues): string {
  return Object.keys(ANALYTICS_FILTER_DEFAULTS)
    .sort()
    .map((key) => `${key}=${values[key as keyof AnalyticsFilterValues]}`)
    .join("&");
}

/**
 * Як бахши таҳлил.
 *
 * `select` худи метод аст (`api.summary`, `api.defects` …), бинобар ин ҳашт
 * endpoint ЯК hook доранд ва ҳеҷ рӯйхати `switch` такрор намешавад.
 */
export function useAnalyticsSection<T>(
  select: (query: ConstructionAnalyticsQuery) => Promise<T>,
  values: AnalyticsFilterValues,
  enabled: boolean
): ConstructionQueryState<T> {
  const key = analyticsKey(values);
  const query = useMemo(() => analyticsQuery(values), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useConstructionQuery<T>(() => select(query), {
    deps: [key],
    enabled,
    keepPreviousData: true,
  });
}

export function useConstructionTimeline(
  values: AnalyticsFilterValues,
  extra: { entity_type?: string; entity_id?: string; page?: number },
  enabled: boolean
): ConstructionQueryState<Paginated<ConstructionTimelineEvent>> {
  const { client } = useAuth();
  const key = `${analyticsKey(values)}|${extra.entity_type ?? ""}|${extra.entity_id ?? ""}|${
    extra.page ?? 1
  }`;
  const query = useMemo(() => timelineQuery(values, extra), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useConstructionQuery<Paginated<ConstructionTimelineEvent>>(
    () => client.construction.analytics.events(query),
    { deps: [key], enabled, keepPreviousData: true }
  );
}

// =============================================================================
// Танзимот — тақвимҳо
// =============================================================================
export function useCalendars(
  projectId: string,
  enabled: boolean
): ConstructionQueryState<Paginated<WorkingCalendar>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<WorkingCalendar>>(
    () =>
      client.construction.calendars.list({
        project: orNone(projectId),
        page_size: 100,
        ordering: "code",
      }),
    { deps: [projectId], enabled, keepPreviousData: true }
  );
}

export function useNonWorkingDays(
  calendarId: string
): ConstructionQueryState<NonWorkingDay[]> {
  const { client } = useAuth();
  return useConstructionQuery<NonWorkingDay[]>(
    () => client.construction.calendars.listNonWorkingDays(calendarId),
    { deps: [calendarId], enabled: calendarId !== "" }
  );
}

export function useCalendarPreview(
  calendarId: string
): ConstructionQueryState<WorkingCalendarPreview> {
  const { client } = useAuth();
  return useConstructionQuery<WorkingCalendarPreview>(
    () => client.construction.calendars.preview(calendarId),
    { deps: [calendarId], enabled: calendarId !== "" }
  );
}

// =============================================================================
// Лоиҳаҳо — барои филтр ва формаҳо
// =============================================================================
/**
 * Рӯйхати лоиҳаҳо барои интихоб.
 *
 * ЧАРО `page_size: 100` ва на «ҳама»: рӯйхати лоиҳа дар ширкати воқеӣ даҳҳо
 * сатр аст, вале ҳадди ошкоро моро аз ҷавоби беохир ҳимоя мекунад. Агар
 * лоиҳа зиёд бошад, корбар ID-ро дастӣ дохил карда метавонад — майдон онро
 * қабул мекунад.
 */
export function useProjectOptions(enabled = true): ConstructionQueryState<Paginated<Project>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<Project>>(
    () => client.projects({ page_size: 100, ordering: "name" }),
    { deps: [], enabled, keepPreviousData: true }
  );
}

/** `{ id -> ном }` барои ҷадвалҳо; ID-и номаълум ҳамчун худи ID мемонад. */
export function useProjectNames(enabled = true): {
  names: Record<string, string>;
  loading: boolean;
  options: Project[];
} {
  const query = useProjectOptions(enabled);
  const results = query.data?.results;
  // `?? []` дар ҳар render массиви НАВ месохт ва `useMemo` ҳеҷ гоҳ кэш
  // намекард (огоҳии `react-hooks/exhaustive-deps`). Ҳоло вобастагӣ худи
  // `results` аст — он то омадани ҷавоби нав ҳамон истинод мемонад.
  const options = useMemo(() => results ?? [], [results]);
  const names = useMemo(() => {
    const map: Record<string, string> = {};
    for (const project of options) map[project.id] = project.name;
    return map;
  }, [options]);
  return { names, loading: query.loading, options };
}

export type { UUID };
