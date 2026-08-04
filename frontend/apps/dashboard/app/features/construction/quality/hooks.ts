"use client";

// Хониши маълумоти пешрафт, санҷиш ва нуқс.
//
// Ин ҷо ҲЕҶ мантиқи UI нест — танҳо бастани `client.construction.*` ба hook-ҳои
// муштараки модул. Ҳамин ҷудоӣ кафолат медиҳад, ки ҳеҷ саҳифа `fetch`-и хом
// нанависад ва ҳамаи ҳимояҳои `useConstructionQuery` (бекоркунӣ, рад кардани
// ҷавоби КӮҲНА) ба таври худкор кор кунанд.
//
// ҚОИДАИ `enabled`: ҳар дархост танҳо он гоҳ меравад, ки ID-и лозимӣ маълум
// бошад. Бе ин саҳифаи `/defects/new` дархости `defects//` мефиристод ва
// 404-и норавшан мегирифт.
//
// ҚОИДАИ `keepPreviousData`: барои ҶАДВАЛ `true` (саҳифа набояд «биларзад»),
// барои ТАФСИЛОТ `false` (маълумоти объекти ДИГАР набояд лаҳзае намоён монад —
// корбар метавонист рақами бегонаро аз они объекти ҷорӣ шуморад).

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ConstructionDefect,
  ConstructionDefectListItem,
  ConstructionLocation,
  DefectAllowedAction,
  DefectAssignment,
  DefectComment,
  DefectEvidence,
  DefectHistoryEntry,
  DefectVerification,
  Inspection,
  InspectionHistoryEntry,
  InspectionListItem,
  InspectionTemplate,
  Paginated,
  ProgressEvidence,
  ProgressUpdate,
  ProjectProgressReport,
  QualityCertificate,
} from "@buildhub/types";
import {
  useConstructionList,
  useConstructionQuery,
  type ConstructionListState,
  type ConstructionQueryState,
} from "../shared";
import {
  DEFECT_FILTER_DEFAULTS,
  INSPECTION_FILTER_DEFAULTS,
  PROGRESS_FILTER_DEFAULTS,
  TEMPLATE_FILTER_DEFAULTS,
  toQuery,
  type DefectFilterValues,
  type InspectionFilterValues,
  type ProgressFilterValues,
  type TemplateFilterValues,
} from "./constants";

// =============================================================================
// 1. Пешрафт (5.5)
// =============================================================================

/**
 * Ҳисоботи пешрафти лоиҳа (`GET /construction/projects/{id}/progress/`).
 *
 * `as_of` ихтиёрист: набошад — сервер имрӯзро мегирад (`_parse_as_of`). Он ба
 * `deps` меравад, бинобар ин иваз кардани сана дархости навро оғоз мекунад.
 */
export function useProjectProgress(
  projectId: string,
  asOf: string
): ConstructionQueryState<ProjectProgressReport> {
  const { client } = useAuth();
  return useConstructionQuery<ProjectProgressReport>(
    () => client.construction.analytics.projectProgress(projectId, toQuery({ as_of: asOf })),
    {
      enabled: projectId !== "",
      deps: [projectId, asOf],
      // Ҳангоми иваз кардани САНА рақами кӯҳна набояд лаҳзае намоён монад:
      // корбар онро аз они санаи нав мешумурд.
      keepPreviousData: false,
    }
  );
}

/** Рӯйхати эълонҳои пешрафт бо филтрҳои дар URL нигоҳдошташуда. */
export function useProgressUpdateList(): ConstructionListState<
  ProgressUpdate,
  ProgressFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ProgressFilterValues & { page: number; page_size: number }) =>
      client.construction.progress.list(toQuery(params)),
    [client]
  );
  return useConstructionList<ProgressUpdate, ProgressFilterValues>({
    defaults: PROGRESS_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/** Як эълони пешрафт. */
export function useProgressUpdate(id: string): ConstructionQueryState<ProgressUpdate> {
  const { client } = useAuth();
  return useConstructionQuery<ProgressUpdate>(
    () => client.construction.progress.get(id),
    { deps: [id], enabled: id !== "" }
  );
}

/**
 * Далелҳои як эълон.
 *
 * `progress_update` филтри ВОҚЕИИ `ProgressEvidenceViewSet` аст
 * (`filterset_fields`), бинобар ин рӯйхати умумӣ дар клиент филтр намешавад —
 * дар лоиҳаи калон он даҳҳо ҳазор сатр мебуд.
 */
export function useProgressEvidence(
  updateId: string
): ConstructionQueryState<Paginated<ProgressEvidence>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<ProgressEvidence>>(
    () =>
      client.construction.progressEvidence.list({
        progress_update: updateId,
        page_size: 100,
      }),
    { deps: [updateId], enabled: updateId !== "" }
  );
}

// =============================================================================
// 2. Санҷиш (5.6)
// =============================================================================

export function useInspectionList(): ConstructionListState<
  InspectionListItem,
  InspectionFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: InspectionFilterValues & { page: number; page_size: number }) =>
      client.construction.inspections.list(toQuery(params)),
    [client]
  );
  return useConstructionList<InspectionListItem, InspectionFilterValues>({
    defaults: INSPECTION_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useInspection(id: string): ConstructionQueryState<Inspection> {
  const { client } = useAuth();
  return useConstructionQuery<Inspection>(() => client.construction.inspections.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

export function useInspectionHistory(
  id: string
): ConstructionQueryState<InspectionHistoryEntry[]> {
  const { client } = useAuth();
  return useConstructionQuery<InspectionHistoryEntry[]>(
    () => client.construction.inspections.history(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useInspectionTemplateList(): ConstructionListState<
  InspectionTemplate,
  TemplateFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: TemplateFilterValues & { page: number; page_size: number }) =>
      client.construction.inspectionTemplates.list(toQuery(params)),
    [client]
  );
  return useConstructionList<InspectionTemplate, TemplateFilterValues>({
    defaults: TEMPLATE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/**
 * Шаблонҳои ФАЪОЛ барои интихоб дар формаи санҷиши нав.
 *
 * `page_size: 200` қасдан: рӯйхати интихоб саҳифабандӣ надорад ва шаблони
 * саҳифаи дуюм барои корбар умуман вуҷуд надошт. Шумораи шаблонҳо дар як
 * ширкат даҳҳо аст, на ҳазорҳо.
 */
export function useActiveTemplates(): ConstructionQueryState<Paginated<InspectionTemplate>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<InspectionTemplate>>(
    () =>
      client.construction.inspectionTemplates.list({
        is_active: true,
        page_size: 200,
        ordering: "code",
      }),
    { deps: [] }
  );
}

/**
 * Нуқсҳое, ки аз бандҳои афтодаи ҲАМИН санҷиш сохта шудаанд.
 *
 * `source_inspection` филтри ВОҚЕИИ `DefectFilter` аст (`views_defect.py`),
 * бинобар ин интихоб дар СЕРВЕР мегузарад — рӯйхати умумии нуқсҳо дар лоиҳаи
 * калон ҳазорҳо сатр аст ва филтри клиентӣ ҳамаи саҳифаҳоро талаб мекард.
 */
export function useInspectionDefects(
  inspectionId: string
): ConstructionQueryState<Paginated<ConstructionDefectListItem>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<ConstructionDefectListItem>>(
    () =>
      client.construction.defects.list({ source_inspection: inspectionId, page_size: 100 }),
    { deps: [inspectionId], enabled: inspectionId !== "" }
  );
}

/** Сертификатҳои як санҷиш. */
export function useInspectionCertificates(
  inspectionId: string
): ConstructionQueryState<Paginated<QualityCertificate>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<QualityCertificate>>(
    () =>
      client.construction.certificates.list({ inspection: inspectionId, page_size: 50 }),
    { deps: [inspectionId], enabled: inspectionId !== "" }
  );
}

// =============================================================================
// 3. Нуқс (5.7)
// =============================================================================

export function useDefectList(): ConstructionListState<
  ConstructionDefectListItem,
  DefectFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: DefectFilterValues & { page: number; page_size: number }) =>
      client.construction.defects.list(toQuery(params)),
    [client]
  );
  return useConstructionList<ConstructionDefectListItem, DefectFilterValues>({
    defaults: DEFECT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useDefect(id: string): ConstructionQueryState<ConstructionDefect> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionDefect>(() => client.construction.defects.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/**
 * Амалҳои ИҶОЗАТДОДАШУДА — манбаи ЯГОНАи тугмаҳо.
 *
 * Ҳеҷ гоҳ дар frontend ҳисоб намешавад: матритсаи гузариш ва санҷиши иҷозат
 * дар `services_defect` мебошанд, ва нусхаи дуюми ҳамон қоида ҳатман бо аслаш
 * ихтилоф мекард — корбар тугмаро медид, пахш мекард ва 422 мегирифт.
 */
export function useDefectActions(id: string): ConstructionQueryState<DefectAllowedAction[]> {
  const { client } = useAuth();
  return useConstructionQuery<DefectAllowedAction[]>(
    () => client.construction.defects.allowedActions(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDefectComments(id: string): ConstructionQueryState<DefectComment[]> {
  const { client } = useAuth();
  return useConstructionQuery<DefectComment[]>(
    () => client.construction.defects.listComments(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDefectEvidence(id: string): ConstructionQueryState<DefectEvidence[]> {
  const { client } = useAuth();
  return useConstructionQuery<DefectEvidence[]>(
    () => client.construction.defects.listEvidence(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDefectHistory(id: string): ConstructionQueryState<DefectHistoryEntry[]> {
  const { client } = useAuth();
  return useConstructionQuery<DefectHistoryEntry[]>(
    () => client.construction.defects.history(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDefectAssignments(id: string): ConstructionQueryState<DefectAssignment[]> {
  const { client } = useAuth();
  return useConstructionQuery<DefectAssignment[]>(
    () => client.construction.defects.assignments(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useDefectVerifications(id: string): ConstructionQueryState<DefectVerification[]> {
  const { client } = useAuth();
  return useConstructionQuery<DefectVerification[]>(
    () => client.construction.defects.verifications(id),
    { deps: [id], enabled: id !== "" }
  );
}

// =============================================================================
// 4. Умумӣ
// =============================================================================

/**
 * Ҷойгиршавиҳои лоиҳа барои `ConstructionLocationPicker`.
 *
 * `projectId` холӣ бошад, дархост НАМЕРАВАД: рӯйхати ҳамаи ҷойгиршавиҳои
 * ширкат ҳазорҳо сатр мешавад ва интихоб аз он ғайриимкон аст.
 */
export function useProjectLocations(
  projectId: string
): ConstructionQueryState<Paginated<ConstructionLocation>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<ConstructionLocation>>(
    () => client.construction.locations.list({ project: projectId, page_size: 300 }),
    { deps: [projectId], enabled: projectId !== "" }
  );
}

/**
 * ЯК ҷойгиршавӣ аз рӯи ID — барои нишон додани нишонаи он дар корти тафсилот.
 *
 * ЧАРО на `useProjectLocations`: он ТАМОМИ ҷойгиршавиҳои лоиҳаро мекашад
 * (то 300 сатр) барои интихобкунанда; корти санҷиш танҳо як нишона мехоҳад
 * ва як `GET /construction/locations/{id}/` кофист.
 */
export function useConstructionLocation(
  locationId: string
): ConstructionQueryState<ConstructionLocation> {
  const { client } = useAuth();
  return useConstructionQuery<ConstructionLocation>(
    () => client.construction.locations.get(locationId),
    { deps: [locationId], enabled: locationId !== "" }
  );
}

/**
 * Рӯйхати лоиҳаҳо барои интихобкунандаи саҳифаҳо.
 *
 * ЧАРО `client.projects()` ва на домени сохтмон: лоиҳа объекти Phase 1 аст ва
 * модули сохтмон рӯйхати худро надорад — он танҳо ба `project_id` истинод
 * мекунад.
 */
export function useProjectOptions() {
  const { client } = useAuth();
  return useConstructionQuery(() => client.projects({ page_size: 200, ordering: "name" }), {
    deps: [],
  });
}

/**
 * Кушодани URL-и кӯтоҳумр дар варақаи НАВ.
 *
 * ЧАРО ҳамин ҷо, на дар ҳар саҳифа: URL имзошуда ва кӯтоҳумр аст; агар онро
 * ба `location.href` медодем, он ба ТАЪРИХИ браузер меафтод ва аз он ҷо ба
 * screenshot ва ба дастгирӣ. `noopener` ҳатмист — вагарна варақаи нав ба
 * `window.opener` дастрасӣ мегирад.
 */
export function useOpenSignedUrl(): (url: string) => void {
  return useCallback((url: string) => {
    if (url === "" || typeof window === "undefined") return;
    window.open(url, "_blank", "noopener,noreferrer");
  }, []);
}
