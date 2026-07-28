"use client";

// Ҳолати тахтаи Kanban: як сутун барои ҳар марҳила + ҳаракати оптимистӣ.
//
// *** ЧАРО ҲАР СУТУН ДАРХОСТИ ХУДРО ДОРАД ***
// Як дархости умумӣ бо `page_size`-и калон қубурро дар як ҷавоб меовард, вале
// он ду камбудии ҷиддӣ дошт: (1) саҳифабандии сутунҳо имконнопазир мешуд —
// сутуни «нав» бо 500 deal тамоми буҷаи саҳифаро мехӯрд ва сутунҳои дигар холӣ
// мемонданд; (2) ҳар «боз нишон додан» тамоми тахтаро аз нав бор мекард.
// Бинобар ин ҳар сутун `?stage=<id>` ва саҳифаи худро дорад.
//
// *** ЧАРО ҲАР СУТУН ФАҚАТ ЯК БОР БОР МЕШАВАД ***
// `loadedRef` барои ҳар сутун «токени» охирини дархостро нигоҳ медорад
// (`тахта|саҳифа`). Бе он пахши «Боз нишон додан» дар ЯК сутун `useEffect`-ро
// барои ҲАМАИ сутунҳо аз нав меронд ва тахта N дархости зиёдатӣ мезад.
//
// *** ҲИМОЯ АЗ ҶАВОБИ КӮҲНА ***
// Ҳар сутун ҳисобкунаки навбати ХУДРО дорад. Корбар филтрро зуд иваз мекунад,
// ду дархост дар парвозанд, ва ҷавоби кӯҳна метавонад навро пӯшонад — маҳз
// ҳамон камбудӣ, ки `useCrmQuery` барои як дархост ҳал мекунад. Ин ҷо ҳамон
// қоида ба N сутун паҳн мешавад.
//
// *** ҲАРАКАТИ ОПТИМИСТӢ ***
// Корт ФАВРАН ба сутуни нав мегузарад (вагарна кашолакунӣ «мурда» ҳис
// мешавад), вале снапшоти ПУРРАи ҳолат нигоҳ дошта мешавад ва ҳангоми ҳар хато
// айнан барқарор мегардад — ҳамон тартиб, ҳамон `count`. Ҷавоби МУВАФФАҚи
// сервер ҳақиқати ниҳоист: корт бо `row_version` ва `stage_entered_at`-и он
// навсозӣ мешавад, на бо тахмини мо. Бе ин ҳаракати НАВБАТӢ фавран 409
// `stale_version` мегирифт.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  DealStage,
  OpportunityDetail,
  OpportunityListItem,
  Paginated,
} from "@buildhub/types";
import { isAbortError } from "../shared/errors";
import {
  toOpportunityFilters,
  type OpportunityListRequest,
} from "../opportunities/listFilters";

/** Ҳолати як сутун. */
export interface PipelineColumnState {
  stage: DealStage;
  items: OpportunityListItem[];
  /** Шумораи УМУМӢ дар сервер, на дар саҳифа. */
  count: number;
  /** Оё дар сервер сатрҳои боз ҳам ҳаст? */
  hasMore: boolean;
  loading: boolean;
  error: unknown;
}

export type MoveOutcome =
  | { status: "success"; detail: OpportunityDetail }
  | { status: "error"; error: unknown }
  /** Ҳаракати пешина ҳанӯз тамом нашудааст. */
  | { status: "busy" }
  /** Корт ё марҳилаи ҳадаф дар тахта нест — ҳеҷ дархост нарафт. */
  | { status: "invalid" };

export interface PipelineBoardState {
  columns: PipelineColumnState[];
  /** Ҳамаи кортҳои боршуда — барои намуди ҷадвалӣ. */
  allItems: OpportunityListItem[];
  loading: boolean;
  /** Хатои ЯКУМИ сутунҳо; `null` агар ҳама бор шаванд. */
  error: unknown;
  reload: () => void;
  loadMore: (stageId: string) => void;
  moveCard: (cardId: string, toStageId: string, reason: string) => Promise<MoveOutcome>;
  /** Оё ҳозир ҳаракате дар парвоз аст (ҳимоя аз пахши дукарата)? */
  moving: boolean;
}

export interface UsePipelineBoardOptions {
  stages: readonly DealStage[];
  /** Филтрҳои умумӣ; `stage`-ро худи сутун мегузорад. */
  params: OpportunityListRequest;
  enabled?: boolean;
}

type ColumnMap = Record<string, PipelineColumnState>;

const NO_PAGES: Readonly<Record<string, number>> = {};

function emptyColumn(stage: DealStage): PipelineColumnState {
  return { stage, items: [], count: 0, hasMore: false, loading: true, error: null };
}

export function usePipelineBoard({
  stages,
  params,
  enabled = true,
}: UsePipelineBoardOptions): PipelineBoardState {
  const { client } = useAuth();

  const [columns, setColumns] = useState<ColumnMap>({});
  const [moving, setMoving] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  // Саҳифаи ҳар сутун ба «версияи тахта» баста аст. Агар филтр иваз шавад,
  // калид дигар мешавад ва саҳифаҳо ХУДКОР ба 1 бармегарданд — бе `useEffect`-и
  // тозакунӣ, ки як render-и зиёдатӣ ва як дархости зиёдатӣ медод.
  const [pageState, setPageState] = useState<{ key: string; pages: Record<string, number> }>({
    key: "",
    pages: {},
  });

  const movingRef = useRef(false);
  const seqRef = useRef<Record<string, number>>({});
  const loadedRef = useRef<Record<string, string>>({});
  const mountedRef = useRef(true);

  // Оинаи ҳолат барои `moveCard`: updater-и `setState` дар React 18 фавран
  // иҷро намешавад, бинобар ин хондани ҳолати ҷорӣ аз он ноустувор мебуд.
  const columnsRef = useRef<ColumnMap>(columns);
  columnsRef.current = columns;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stageIds = stages.map((stage) => stage.id).join(",");
  const paramsKey = JSON.stringify(params);
  const boardKey = `${stageIds}|${paramsKey}|${reloadToken}`;

  const pages = pageState.key === boardKey ? pageState.pages : NO_PAGES;
  const pagesKey = JSON.stringify(pages);

  // Тағйири тахта (филтр, рӯйхати марҳила, `reload`) ҳамаи сутунҳоро ба ҳолати
  // «бор шуда истодааст» мегузаронад. Кортҳои пешина дар экран мемонанд, то
  // тахта наларзад.
  useEffect(() => {
    setColumns((previous) => {
      const next: ColumnMap = {};
      for (const stage of stages) {
        const old = previous[stage.id];
        next[stage.id] =
          old === undefined ? emptyColumn(stage) : { ...old, stage, loading: true, error: null };
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardKey]);

  useEffect(() => {
    if (!enabled || stages.length === 0) return;

    const controllers: AbortController[] = [];

    for (const stage of stages) {
      const stageId = stage.id;
      const page = pages[stageId] ?? 1;
      const token = `${boardKey}|${page}`;
      // Ин сутун бо ҳамин параметрҳо аллакай пурсида шудааст — такрор лозим нест.
      if (loadedRef.current[stageId] === token) continue;
      loadedRef.current[stageId] = token;

      const seq = (seqRef.current[stageId] ?? 0) + 1;
      seqRef.current[stageId] = seq;

      const controller = new AbortController();
      controllers.push(controller);

      const accept = (): boolean => mountedRef.current && seqRef.current[stageId] === seq;

      client.crm.opportunities
        .list(toOpportunityFilters({ ...params, page }, { stage: stageId }))
        .then(
          (response: Paginated<OpportunityListItem>) => {
            if (!accept()) return;
            setColumns((previous) => {
              const current = previous[stageId];
              if (current === undefined) return previous;
              // Саҳифаи 1 рӯйхатро иваз мекунад, саҳифаи 2+ илова мекунад —
              // маҳз ҳамин «Боз нишон додан»-и сутунро кор мефармояд.
              const items =
                page === 1 ? response.results : [...current.items, ...response.results];
              return {
                ...previous,
                [stageId]: {
                  ...current,
                  items,
                  count: response.count,
                  hasMore: response.next !== null,
                  loading: false,
                  error: null,
                },
              };
            });
          },
          (raised: unknown) => {
            if (isAbortError(raised) || controller.signal.aborted) return;
            if (!accept()) return;
            // Токенро тоза мекунем: баъди хато «Боз кӯшиш кардан» бояд дархости
            // ҳақиқӣ фиристад, на аз кэши ref баргардад.
            delete loadedRef.current[stageId];
            setColumns((previous) => {
              const current = previous[stageId];
              if (current === undefined) return previous;
              return { ...previous, [stageId]: { ...current, loading: false, error: raised } };
            });
          }
        );
    }

    return () => {
      for (const controller of controllers) controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, enabled, boardKey, pagesKey]);

  const orderedColumns = useMemo(
    () => stages.map((stage) => columns[stage.id] ?? emptyColumn(stage)),
    [columns, stages]
  );

  const allItems = useMemo(
    () => orderedColumns.flatMap((column) => column.items),
    [orderedColumns]
  );

  const reload = useCallback(() => {
    loadedRef.current = {};
    setReloadToken((token) => token + 1);
  }, []);

  const loadMore = useCallback(
    (stageId: string) => {
      setPageState((previous) => {
        const base = previous.key === boardKey ? previous.pages : {};
        return { key: boardKey, pages: { ...base, [stageId]: (base[stageId] ?? 1) + 1 } };
      });
    },
    [boardKey]
  );

  const moveCard = useCallback(
    async (cardId: string, toStageId: string, reason: string): Promise<MoveOutcome> => {
      // Қулфи ФАВРӢ: `moving` дар state баъди render нав мешавад, ва байни ду
      // клики паиҳам render намеояд. Бе ин ref ду дархости `change-stage` бо
      // ҲАМОН `expected_version` мерафтанд ва дуюмаш 409 мегирифт.
      if (movingRef.current) return { status: "busy" };

      const snapshot = columnsRef.current;

      let source: OpportunityListItem | null = null;
      let fromStageId = "";
      for (const [stageId, column] of Object.entries(snapshot)) {
        const found = column.items.find((item) => item.id === cardId);
        if (found === undefined) continue;
        source = found;
        fromStageId = stageId;
        break;
      }

      if (source === null || fromStageId === "" || fromStageId === toStageId) {
        return { status: "invalid" };
      }
      if (snapshot[toStageId] === undefined) return { status: "invalid" };

      const card = source;
      movingRef.current = true;
      setMoving(true);

      setColumns((previous) => {
        const from = previous[fromStageId];
        const to = previous[toStageId];
        if (from === undefined || to === undefined) return previous;
        return {
          ...previous,
          [fromStageId]: {
            ...from,
            items: from.items.filter((item) => item.id !== cardId),
            count: Math.max(0, from.count - 1),
          },
          [toStageId]: { ...to, items: [card, ...to.items], count: to.count + 1 },
        };
      });

      try {
        const detail = await client.crm.opportunities.changeStage(
          cardId,
          reason === "" ? { to_stage: toStageId } : { to_stage: toStageId, reason },
          card.row_version
        );

        if (mountedRef.current) {
          setColumns((previous) => {
            const target = previous[detail.stage];
            if (target === undefined) return previous;
            const patched = target.items.map((item) =>
              item.id === cardId
                ? {
                    ...item,
                    stage: detail.stage,
                    stage_entered_at: detail.stage_entered_at,
                    status: detail.status,
                    row_version: detail.row_version,
                    weighted_value: detail.weighted_value,
                    estimated_value: detail.estimated_value,
                    probability_percent: detail.probability_percent,
                  }
                : item
            );
            return { ...previous, [detail.stage]: { ...target, items: patched } };
          });
        }

        return { status: "success", detail };
      } catch (error: unknown) {
        // БОЗГАШТИ ПУРРА — ҳамон объекти пешина, бе ягон «тахмини» барқарорсозӣ.
        if (mountedRef.current) setColumns(snapshot);
        return { status: "error", error };
      } finally {
        movingRef.current = false;
        if (mountedRef.current) setMoving(false);
      }
    },
    [client]
  );

  const loading = orderedColumns.some((column) => column.loading);
  const error = orderedColumns.find((column) => column.error !== null)?.error ?? null;

  return { columns: orderedColumns, allItems, loading, error, reload, loadMore, moveCard, moving };
}
