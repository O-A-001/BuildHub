"use client";

// Рӯйхати қиматҳои интихобшавандаи филтрҳо — ҳамааш аз API-и ВОҚЕӢ.
//
// ЧОР САРЧАШМА ВА ЧАРО МАҲЗ ОНҲО
// ------------------------------
// * лоиҳа ва бино — `client.projects()` / `client.buildings()` (Phase 2);
// * манбаи lead, марҳилаи deal, дастаи фурӯш — `useCrmDictionaries()`, ки
//   аллакай кэши сатҳи модул дорад: рӯйхатҳо як бор дар як сессия бор мешаванд;
// * агент — `client.crm.analytics.agents()`.
//
// АГЕНТ ЧАРО АЗ ТАҲЛИЛ, НА АЗ РӮЙХАТИ КОРБАРОН. Backend endpoint-и «корбарони
// CRM» надорад, вале `analytics/agents/` айнан ҳамон рӯйхатро медиҳад, ки
// корбар ҳақ дорад бубинад — маҳз доираи permission scope-и худи ӯ. Ҳар рӯйхати
// дигар ё аз доира васеътар мешуд (ва номҳои бегона нишон медод), ё танг.
// Дархост БЕ филтри `assigned_to` меравад: вагарна интихоби ҷорӣ рӯйхатро ба як
// сатр танг мекард ва корбар дигар онро иваз карда наметавонист.
//
// Хатои ҳар сарчашма саҳифаро НАМЕШИКАНАД: интихоб холӣ мемонад ва дар назди
// панел огоҳии `crm.analytics.filters.optionsFailed` пайдо мешавад — ҳисобот
// худаш ба ҳар ҳол кор мекунад.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type { Building, CrmEnumItem, Project } from "@buildhub/types";
import { useCrmDictionaries, useCrmQuery } from "../shared/hooks";

/** Ҳадди `page_size`-и backend барои луғатҳо. */
const PAGE_SIZE = 200;

/**
 * Кодҳои иҷозати таҳлил — аз `analytics_crm.SCOPE_PERMISSIONS`.
 *
 * Ҳар яке ба танҳоӣ кифоя аст; доираи маълумотро сервер аз баландтарин коди
 * мавҷуда ҳисоб мекунад. Ин рӯйхат дар frontend қоида ИХТИРОЪ намекунад — он
 * танҳо мегӯяд, ки кадом дархостро фиристодан бефоида аст.
 */
export const CRM_ANALYTICS_PERMISSIONS: readonly string[] = [
  "crm_analytics.view_company",
  "crm_analytics.view_team",
  "crm_analytics.view",
];

/** Иҷозатҳои лентаи рӯйдодҳо — аз `timeline.VIEW_PERMISSIONS`. */
export const CRM_TIMELINE_PERMISSIONS: readonly string[] = ["crm_contact.view", "crm_lead.view"];

export interface AnalyticsOptions {
  projects: CrmEnumItem[];
  buildings: CrmEnumItem[];
  agents: CrmEnumItem[];
  leadSources: CrmEnumItem[];
  dealStages: CrmEnumItem[];
  salesTeams: CrmEnumItem[];
  loading: boolean;
  /** `true` = ҳадди аққал як рӯйхат бор нашуд. */
  failed: boolean;
  reload: () => void;
}

/** Тартиби алифбоии устувор (ҳамон забони UI, бе тағйири маълумот). */
function byLabel(a: CrmEnumItem, b: CrmEnumItem): number {
  return a.label.localeCompare(b.label);
}

/**
 * Луғат аз `useCrmDictionaries` -> `CrmEnumItem` бо ID ҳамчун `value`.
 *
 * ЭЗОҲИ МУҲИМ: филтрҳои таҳлил UUID мехоҳанд, на `code`. Барои ҳамин
 * `options(kind)`-и hook-и муштарак (ки `code` медиҳад) ин ҷо мувофиқ НЕСТ ва
 * рӯйхат аз сатрҳои хом сохта мешавад.
 */
function toIdOptions(
  rows: readonly { id: string; name: string; is_active: boolean }[]
): CrmEnumItem[] {
  return rows
    .filter((row) => row.is_active)
    .map((row) => ({ value: row.id, label: row.name }))
    .sort(byLabel);
}

export function useAnalyticsOptions(projectId: string): AnalyticsOptions {
  const { client, hasPermission } = useAuth();
  const dictionaries = useCrmDictionaries();

  const canReadAnalytics = CRM_ANALYTICS_PERMISSIONS.some((code) => hasPermission(code));

  const projectsQuery = useCrmQuery<Project[]>(
    async () => {
      const page = await client.projects({ page_size: PAGE_SIZE });
      return page.results;
    },
    { deps: [], keepPreviousData: true }
  );

  const buildingsQuery = useCrmQuery<Building[]>(
    async () => {
      const page = await client.buildings(
        projectId === "" ? { page_size: PAGE_SIZE } : { page_size: PAGE_SIZE, project: projectId }
      );
      return page.results;
    },
    { deps: [projectId], keepPreviousData: true }
  );

  const agentsQuery = useCrmQuery<CrmEnumItem[]>(
    async () => {
      const data = await client.crm.analytics.agents({});
      return data.agents.map((row) => ({ value: row.agent.id, label: row.agent.display_name }));
    },
    { enabled: canReadAnalytics, deps: [], keepPreviousData: true }
  );

  const projects = useMemo(
    () =>
      (projectsQuery.data ?? [])
        .map((row) => ({ value: row.id, label: row.name }))
        .sort(byLabel),
    [projectsQuery.data]
  );

  const buildings = useMemo(
    () =>
      (buildingsQuery.data ?? [])
        .map((row) => ({ value: row.id, label: row.name }))
        .sort(byLabel),
    [buildingsQuery.data]
  );

  const agents = useMemo(() => (agentsQuery.data ?? []).slice().sort(byLabel), [agentsQuery.data]);

  const leadSources = useMemo(
    () => toIdOptions(dictionaries.data.leadSources),
    [dictionaries.data.leadSources]
  );
  const dealStages = useMemo(
    // Марҳилаҳои хотимавӣ дар филтр маъно доранд: корбар метавонад ҳисоботро
    // маҳз аз рӯи deal-ҳои гумшуда бинад. Бинобар ин ин ҷо ҳеҷ филтри `is_closed`
    // нест — сервер худаш мегӯяд, ки кадом марҳила дар кадом ҳисобот дида
    // мешавад.
    () => toIdOptions(dictionaries.data.dealStages),
    [dictionaries.data.dealStages]
  );
  const salesTeams = useMemo(
    () => toIdOptions(dictionaries.data.salesTeams),
    [dictionaries.data.salesTeams]
  );

  // Вобастагиҳо маҳз худи функсияҳои `reload` мебошанд, на объектҳои query:
  // онҳо дар `useCrmQuery` бо `useCallback([])` сохта шудаанд ва устуворанд,
  // бинобар ин `reload`-и мо низ дар ҳар render аз нав сохта намешавад.
  //
  // Функсияҳо ба тағйирёбандаи алоҳида бароварда мешаванд, на дар массиви
  // вобастагиҳо ҳамчун `x.reload` навишта: `react-hooks/exhaustive-deps` аъзои
  // объектро «нофаҳмо» мешуморад ва тамоми объектро талаб мекунад — он гоҳ
  // `reload` дар ҲАР render аз нав сохта мешуд ва ҳар истеъмолкунандаи он
  // (масалан `useEffect`-и панел) бефоида кор мекард.
  const reloadProjects = projectsQuery.reload;
  const reloadBuildings = buildingsQuery.reload;
  const reloadAgents = agentsQuery.reload;
  const reloadDictionaries = dictionaries.reload;

  const reload = useCallback(() => {
    reloadProjects();
    reloadBuildings();
    reloadAgents();
    reloadDictionaries();
  }, [reloadAgents, reloadBuildings, reloadDictionaries, reloadProjects]);

  return {
    projects,
    buildings,
    agents,
    leadSources,
    dealStages,
    salesTeams,
    loading:
      projectsQuery.loading || buildingsQuery.loading || agentsQuery.loading || dictionaries.loading,
    failed:
      projectsQuery.error !== null ||
      buildingsQuery.error !== null ||
      agentsQuery.error !== null ||
      dictionaries.error !== null,
    reload,
  };
}
