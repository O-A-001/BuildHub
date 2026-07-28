"use client";

// `allowed-actions`-и deal — МАНБАИ ЯГОНАИ ҲАҚИҚАТ барои тугмаҳо ва марҳилаҳо.
//
// ЧАРО HOOK-и ҶУДОГОНА, НА `useAllowedActions`-и муштарак. Hook-и муштарак
// қасдан ба зермаҷмӯи умумӣ (`row_version` + `actions`) тип шудааст, зеро ҳамаи
// домен-ҳо бояд ба он ҷой шаванд. Ҷавоби deal бошад майдони `allowed_stages`-и
// худро дорад — рӯйхати марҳилаҳо бо ТАЛАБОТИ ИҶРОНАШУДАИ ҳар яке. Маҳз ҳамин
// майдон ба тахтаи Kanban ва диалоги марҳила имкон медиҳад, ки ПЕШ аз пахши
// тугма бигӯянд «аввал банди объектро тасдиқ кунед», на он ки корбар хатои 422
// гирад.
//
// Loader барои реестри муштарак низ ҳамин ҷо баста мешавад: компоненти
// `CrmAllowedActions` (панели умумии амалҳо) онро аз реестр мегирад ва ҳеҷ
// саҳифа роҳи API-ро такрор намекунад.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  OpportunityAllowedActions,
  OpportunityAllowedStage,
  UUID,
} from "@buildhub/types";
import {
  registerAllowedActionsLoader,
  useCrmQuery,
  type CrmQueryState,
} from "../shared/hooks";

// Реестри муштарак як маротиба ҳангоми бор шудани модул пур мешавад. Даъвати
// такрорӣ (hot reload) қимати пешинаро иваз мекунад, на дубора илова.
registerAllowedActionsLoader("opportunity", (client, id) =>
  client.crm.opportunities.allowedActions(id)
);

export interface OpportunityActionsState {
  /** Ҷавоби хом — барои ҳолатҳое, ки майдони нодир лозим мешавад. */
  data: OpportunityAllowedActions | null;
  /** Амалҳои иҷозатдодашуда (`view`, `update`, `assign`, `mark_won`, `mark_lost`). */
  actions: string[];
  /**
   * Марҳилаҳое, ки ҳаракат ба онҳо УМУМАН имконпазир аст.
   *
   * Рӯйхати холӣ ду маънои гуногун дорад ва онҳоро фарқ кардан лозим аст:
   * ё корбар иҷозати `change_stage` надорад, ё deal аллакай хотимаёфта аст.
   * Барои ҳарду ҳолат UI бояд тугмаро ғайрифаъол кунад, бинобар ин ҷудокунӣ
   * дар худи компонент лозим намешавад.
   */
  stages: OpportunityAllowedStage[];
  /** `row_version`-и ТОЗА — маҳз он ба `expected_version`-и амали навбатӣ меравад. */
  rowVersion: number | null;
  /** Оё амал дастрас аст? Ҳамеша аз ҳамин пурсед, на аз ҳолати объект. */
  can: (action: string) => boolean;
  /** Марҳила аз рӯи ID — барои диалоги талабот. */
  stageById: (stageId: string) => OpportunityAllowedStage | null;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

export interface UseOpportunityActionsOptions {
  enabled?: boolean;
  /**
   * Ҳар тағйири ин рақам хонишро такрор мекунад.
   *
   * Баъди ҳар mutation `row_version` ва рӯйхати марҳилаҳо кӯҳна мешаванд.
   * Рақам (на объект) қасдан аст: вобастагии `useCrmQuery` бояд ибтидоӣ бошад.
   */
  refreshToken?: number;
}

export function useOpportunityActions(
  id: UUID | null,
  options: UseOpportunityActionsOptions = {}
): OpportunityActionsState {
  const { enabled = true, refreshToken = 0 } = options;
  const { client } = useAuth();

  const active = enabled && id !== null && id !== "";

  const query: CrmQueryState<OpportunityAllowedActions> = useCrmQuery<OpportunityAllowedActions>(
    () => {
      if (id === null || id === "") {
        return Promise.reject(new Error("ID-и deal дода нашудааст."));
      }
      return client.crm.opportunities.allowedActions(id);
    },
    { enabled: active, deps: [id ?? "", refreshToken] }
  );

  const { data } = query;

  const actions = useMemo(() => data?.actions ?? [], [data]);
  const stages = useMemo(() => data?.allowed_stages ?? [], [data]);

  const can = useCallback((action: string) => actions.includes(action), [actions]);

  const stageById = useCallback(
    (stageId: string) => stages.find((stage) => stage.stage_id === stageId) ?? null,
    [stages]
  );

  return {
    data,
    actions,
    stages,
    rowVersion: data?.row_version ?? null,
    can,
    stageById,
    loading: query.loading,
    error: query.error,
    reload: query.reload,
  };
}
