"use client";

// Амалҳои иҷозатдодашуда — МАНБАИ ЯГОНАИ ҲАҚИҚАТ барои тугмаҳо.
//
// ҚОИДАИ ҚАТЪӢ: гузаришҳои ҳолат ҲЕҶ ГОҲ дар frontend ҳисоб намешаванд. Матритсаи
// гузаришҳо дар backend аст ва ба иҷозат, ҳолати ҷорӣ ва қоидаҳои бизнес вобаста
// аст. Ҳар нусхаи маҳаллии он дер ё зуд аз сервер қафо мемонад ва корбар тугмаеро
// мебинад, ки сервер онро рад мекунад. Бинобар ин ягона роҳи дуруст —
// `GET .../{id}/allowed-actions/`.
//
// ШАКЛИ ҶАВОБ (аз `openapi.yaml` тасдиқ шуд):
//   * `leads`, `opportunities` -> `{row_version, actions: string[]}`;
//   * `activities`, `notes`, `showings`, `unit-interests`, `reservations` ->
//     ҳамон + `allowed_actions: [{action, requires_reason, required_permission}]`;
//   * `units` (Phase 2) -> `{unit_id, status, row_version, price_locked, actions,
//     allowed_status_transitions}`.
// Ҳамаи онҳо `actions: string[]` ва `row_version: number` доранд — маҳз ҳамин
// зермаҷмӯъ интерфейси `AllowedActionsPayload` аст.
//
// ЧАРО РЕЕСТРИ LOADER-ҳо. Метод-ҳои домении `apiClient.crm.<domain>` ҳоло холианд
// (онҳоро agent-ҳои домен пур мекунанд), ва `ApiClient` метод-и УМУМИИ `get`
// надорад. Ба ҷои он ки ин ҷо роҳҳоро такрор кунем ва ду сарчашмаи ҳақиқат
// созем, ҳар домен loader-и худро ЯК БОР ба реестр мебандад:
//
//   registerAllowedActionsLoader("lead", (client, id) => client.crm.leads.allowedActions(id));
//
// То он вақт саҳифа метавонад loader-ро мустақиман бо `options.load` диҳад.

import { useCallback, useMemo } from "react";
import type { ApiClient } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import type { AllowedAction, CrmAllowedActionsCore, UUID } from "@buildhub/types";
import { useCrmQuery } from "./useCrmQuery";

/**
 * Навъи объект, ки `allowed-actions` дорад.
 *
 * Рӯйхат аз `openapi.yaml` гирифта шудааст ва БАСТА аст: калиди нав бе тағйири
 * ин файл ба реестр намеафтад ва ин бояд хатои компилятсия диҳад, на дархости
 * шикаста ҳангоми иҷро.
 */
export const CRM_ALLOWED_ACTIONS_KINDS = [
  "activity",
  "lead",
  "note",
  "opportunity",
  "reservation",
  "showing",
  "unit",
  "unit_interest",
] as const;

export type CrmAllowedActionsKind = (typeof CRM_ALLOWED_ACTIONS_KINDS)[number];

/** Ядрои ҷавоб; `allowed_actions` танҳо дар як қисми домен-ҳо ҳаст. */
export interface AllowedActionsPayload extends CrmAllowedActionsCore {
  allowed_actions?: AllowedAction[];
}

export type CrmAllowedActionsLoader = (
  client: ApiClient,
  id: UUID,
  signal: AbortSignal
) => Promise<AllowedActionsPayload>;

const loaders = new Map<CrmAllowedActionsKind, CrmAllowedActionsLoader>();

/**
 * Loader-и як навъро мебандад.
 *
 * Даъвати такрорӣ қимати пешинаро иваз мекунад — ҳамин тавр модул ҳангоми
 * hot-reload дубора бор шуда, реестрро вайрон намекунад.
 */
export function registerAllowedActionsLoader(
  kind: CrmAllowedActionsKind,
  loader: CrmAllowedActionsLoader
): void {
  loaders.set(kind, loader);
}

/** Loader-и басташуда ё `null`. */
export function getAllowedActionsLoader(
  kind: CrmAllowedActionsKind
): CrmAllowedActionsLoader | null {
  return loaders.get(kind) ?? null;
}

/** Танҳо барои тест: реестрро ба ҳолати ибтидоӣ бармегардонад. */
export function resetAllowedActionsLoaders(): void {
  loaders.clear();
  registerBuiltInLoaders();
}

function registerBuiltInLoaders(): void {
  // Объект (Phase 2) — ягона доменест, ки метод-и тайёр дорад.
  loaders.set("unit", (client, id) => client.getUnitAllowedActions(id));
}

registerBuiltInLoaders();

export interface UseAllowedActionsOptions {
  /** Loader-и ошкоро — аз реестр авлотар аст. */
  load?: CrmAllowedActionsLoader;
  /** Дархостро хомӯш мекунад (масалан то кушода шудани панел). */
  enabled?: boolean;
}

export interface CrmAllowedActionsState {
  /** Рӯйхати ҳамвор — ҳамон чизе, ки сервер иҷозат медиҳад. */
  actions: string[];
  /** Тавсифи муфассал; холӣ, агар домен онро надиҳад. */
  detail: AllowedAction[];
  /** `row_version` барои `expected_version`-и амали навбатӣ. */
  rowVersion: number | null;
  /** Оё амал дастрас аст? Ҳамеша аз ҳамин пурсед, на аз ҳолати объект. */
  can: (action: string) => boolean;
  /** Оё пеш аз иҷро диалоги сабаб кушода шавад? */
  requiresReason: (action: string) => boolean;
  /** Коди иҷозати сервер барои огоҳии дуруст; `null` агар маълум набошад. */
  requiredPermission: (action: string) => string | null;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

export function useAllowedActions(
  kind: CrmAllowedActionsKind,
  id: UUID | null,
  options: UseAllowedActionsOptions = {}
): CrmAllowedActionsState {
  const { load, enabled = true } = options;
  const { client } = useAuth();

  const active = enabled && id !== null && id !== "";

  const query = useCrmQuery<AllowedActionsPayload>(
    (signal) => {
      const loader = load ?? getAllowedActionsLoader(kind);
      if (loader === null) {
        return Promise.reject(
          new Error(
            `Барои навъи «${kind}» loader-и allowed-actions баста нашудааст. ` +
              "Онро бо `registerAllowedActionsLoader` банданд ё `options.load` диҳед."
          )
        );
      }
      if (id === null) return Promise.reject(new Error("ID-и объект дода нашудааст."));
      return loader(client, id, signal);
    },
    { enabled: active, deps: [kind, id] }
  );

  const { data } = query;

  const actions = useMemo(() => data?.actions ?? [], [data]);
  const detail = useMemo(() => data?.allowed_actions ?? [], [data]);

  const can = useCallback((action: string) => actions.includes(action), [actions]);

  const requiresReason = useCallback(
    (action: string) => detail.find((item) => item.action === action)?.requires_reason ?? false,
    [detail]
  );

  const requiredPermission = useCallback(
    (action: string) => detail.find((item) => item.action === action)?.required_permission ?? null,
    [detail]
  );

  return {
    actions,
    detail,
    rowVersion: data?.row_version ?? null,
    can,
    requiresReason,
    requiredPermission,
    loading: query.loading,
    error: query.error,
    reload: query.reload,
  };
}
