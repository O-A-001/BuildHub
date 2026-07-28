"use client";

// Қубури фурӯш — `/crm/pipeline`.
//
// *** СУТУНҲО ҲЕҶ ГОҲ HARDCODE НАМЕШАВАНД ***
// Онҳо аз луғати `/crm/deal-stages/` меоянд (кэши `useCrmDictionaries`).
// Марҳилаҳои ҒАЙРИФАЪОЛ ва ХОТИМАВӢ (`is_closed`) сутун намешаванд: ба
// марҳилаи хотимавӣ гузаштан танҳо тавассути `mark-won`/`mark-lost` мумкин
// аст, ва сутуни «Бурд», ки ба он кашола кардан мумкин нест, корбарро гумроҳ
// мекард. Ҳарду парчам МАЪЛУМОТИ сервер мебошанд — на қоидаи frontend.
//
// *** ДУ НАМУДИ БАРОБАРҲУҚУҚ ***
// Тахта ва ҷадвал ҲАМОН маълумотро нишон медиҳанд. Ҷадвал «версияи камбизоат
// барои маъюбон» нест: он бо ҳамон сутунҳо ва ҳамон қиматҳо кор мекунад ва
// баъзан танҳо қулайтар аст (муқоисаи маблағҳо, чоп). Интихоб дар URL нигоҳ
// дошта мешавад, бинобар ин корбар онро як бор мекунад.
//
// *** ФИЛТРҲО ***
// Ҳамон филтрҳои рӯйхат, ғайр аз `stage` — онро ҳар сутун худаш мегузорад.

import { useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  CrmEmptyState,
  CrmErrorState,
  CrmPageHeader,
  CrmPermissionGuard,
  useCrmDictionaries,
  useCrmError,
} from "../../../features/crm/shared";
import {
  OPPORTUNITY_ENUMS,
  OPPORTUNITY_LIST_DEFAULTS,
  OPPORTUNITY_PERMISSIONS,
  OpportunityFilterPanel,
  OpportunityTable,
  opportunityNewHref,
  type OpportunityListFilterValues,
  type OpportunityListRequest,
} from "../../../features/crm/opportunities";
import { PipelineBoard, usePipelineBoard } from "../../../features/crm/pipeline";

/**
 * Ҳолати саҳифа дар URL: филтрҳо + намуд + андозаи сутун.
 *
 * `page` дар ин ҷо НЕСТ: тахта саҳифаи умумӣ надорад, ҳар сутун саҳифаи ХУДРО
 * дорад ва «Боз нишон додан» онро зиёд мекунад.
 */
type PipelineQueryState = OpportunityListFilterValues & {
  view: string;
  column_size: number;
};

const PIPELINE_DEFAULTS: PipelineQueryState = {
  ...OPPORTUNITY_LIST_DEFAULTS,
  // Марҳила дар тахта маъно надорад: он сутун аст.
  stage: "",
  view: "board",
  column_size: 20,
};

export default function PipelinePage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const crmError = useCrmError();
  const dictionaries = useCrmDictionaries();

  const [state, setState] = useQueryState<PipelineQueryState>(PIPELINE_DEFAULTS);

  // Танҳо марҳилаҳои ФАЪОЛ ва ҒАЙРИХОТИМАВӢ сутун мешаванд — ниг. шарҳи боло.
  const stages = useMemo(
    () =>
      dictionaries.data.dealStages
        .filter((stage) => stage.is_active && !stage.is_closed)
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [dictionaries.data.dealStages]
  );

  const params = useMemo<OpportunityListRequest>(() => {
    const {
      view: _view,
      column_size: columnSize,
      stage: _stage,
      ...filters
    } = state;
    return { ...filters, stage: "", page: 1, page_size: columnSize };
  }, [state]);

  const board = usePipelineBoard({
    stages,
    params,
    enabled: dictionaries.ready && stages.length > 0,
  });

  const statusOptions = useMemo(
    () => dictionaries.options(OPPORTUNITY_ENUMS.status),
    [dictionaries]
  );
  const priorityOptions = useMemo(
    () => dictionaries.options(OPPORTUNITY_ENUMS.priority),
    [dictionaries]
  );
  const activeTeams = useMemo(
    () => dictionaries.data.salesTeams.filter((team) => team.is_active),
    [dictionaries.data.salesTeams]
  );

  const activeFilterCount = useMemo(() => {
    const keys = Object.keys(OPPORTUNITY_LIST_DEFAULTS) as Array<
      keyof OpportunityListFilterValues
    >;
    return keys.filter((key) => state[key] !== OPPORTUNITY_LIST_DEFAULTS[key]).length;
  }, [state]);

  const canMove = hasPermission(OPPORTUNITY_PERMISSIONS.changeStage);
  const boardView = state.view !== "table";

  return (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.pipeline.title")}
          subtitle={t("crm.pipeline.subtitle")}
          actions={
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <fieldset
                style={{ border: 0, margin: 0, padding: 0, display: "flex", gap: 8 }}
              >
                <legend
                  style={{
                    position: "absolute",
                    width: 1,
                    height: 1,
                    overflow: "hidden",
                    clipPath: "inset(50%)",
                  }}
                >
                  {t("crm.pipeline.viewLabel")}
                </legend>
                <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 13 }}>
                  <input
                    type="radio"
                    name="pipeline-view"
                    style={{ width: 16, height: 16, minWidth: 16, margin: 0 }}
                    checked={boardView}
                    onChange={() => setState({ view: "board" })}
                  />
                  {t("crm.pipeline.viewBoard")}
                </label>
                <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 13 }}>
                  <input
                    type="radio"
                    name="pipeline-view"
                    style={{ width: 16, height: 16, minWidth: 16, margin: 0 }}
                    checked={!boardView}
                    onChange={() => setState({ view: "table" })}
                  />
                  {t("crm.pipeline.viewTable")}
                </label>
              </fieldset>

              <button type="button" className="crm-focusable" onClick={board.reload}>
                {t("crm.pipeline.refresh")}
              </button>

              <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.create} fallback={null}>
                <Link href={opportunityNewHref()} className="primary crm-focusable">
                  {t("crm.opportunities.new")}
                </Link>
              </CrmPermissionGuard>
            </div>
          }
        />

        <OpportunityFilterPanel
          hideStage
          values={state}
          onChange={(patch) => setState(patch)}
          onClear={() => setState(OPPORTUNITY_LIST_DEFAULTS)}
          activeCount={activeFilterCount}
          disabled={board.loading}
          stages={stages}
          teams={activeTeams}
          statusOptions={statusOptions}
          priorityOptions={priorityOptions}
        />

        {dictionaries.error !== null ? (
          <CrmErrorState
            compact
            message={crmError.message(dictionaries.error)}
            onRetry={dictionaries.reload}
          />
        ) : null}

        {dictionaries.ready && stages.length === 0 ? (
          <CrmEmptyState
            title={t("crm.pipeline.noStages")}
            hint={t("crm.pipeline.noStagesHint")}
          />
        ) : boardView ? (
          <PipelineBoard
            board={board}
            canMove={canMove}
            staleFilterActive={state.stale}
            staleDays={state.stale_days}
          />
        ) : (
          <OpportunityTable
            rows={board.allItems}
            loading={board.loading}
            error={board.error === null ? null : crmError.message(board.error)}
            onRetry={board.reload}
            filtered={activeFilterCount > 0}
            staleFilterActive={state.stale}
            staleDays={state.stale_days}
          />
        )}
      </div>
    </CrmPermissionGuard>
  );
}
