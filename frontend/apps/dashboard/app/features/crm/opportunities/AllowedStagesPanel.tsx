"use client";

// Панели «марҳилаҳои дастрас» — рӯйхати ВОҚЕИИ сервер бо талаботи ҳар яке.
//
// ЧАРО МАРҲИЛАИ ДАСТНОРАС ПИНҲОН НАМЕШАВАД. Пинҳон кардани тугма ба саволи
// «чаро deal пеш намеравад?» ҳеҷ ҷавоб намедиҳад — корбар танҳо мебинад, ки
// чизе нест. Ба ҷои ин тугма ғайрифаъол мешавад ва дар зери он рӯйхати
// ТАЛАБОТИ ИҶРОНАШУДА меистад: «банди тасдиқшудаи объект лозим аст». Ҳамин
// матн ба ӯ мегӯяд, ки бояд чӣ кор кунад.
//
// Рӯйхат ҳеҷ гоҳ дар frontend сохта намешавад: сервер марҳилаи ҷорӣ,
// марҳилаҳои ғайрифаъол ва марҳилаҳои хотимавиро аллакай хориҷ кардааст, ва
// агар корбар иҷозати `change_stage` надошта бошад — рӯйхат умуман холист.

import type { OpportunityAllowedStage } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmEmptyState, crmColors, panelStyle } from "../shared/components";
import { StageRequirementList } from "./StageRequirementList";
import { hasOverridableRequirement } from "./requirements";

export interface AllowedStagesPanelProps {
  stages: readonly OpportunityAllowedStage[];
  loading: boolean;
  /** Пахши тугмаи «Гузаронидан» — диалогро бо ҳамин марҳила мекушояд. */
  onMove: (stageId: string) => void;
  disabled?: boolean;
}

export function AllowedStagesPanel({
  stages,
  loading,
  onMove,
  disabled = false,
}: AllowedStagesPanelProps) {
  const { t } = useLocale();

  return (
    <section style={panelStyle} aria-labelledby="op-section-stages">
      <h2 id="op-section-stages" style={{ margin: "0 0 12px", fontSize: 16 }}>
        {t("crm.opportunities.sectionStages")}
      </h2>

      {loading ? (
        <p aria-live="polite" style={{ margin: 0, color: crmColors.textMuted }}>
          {t("crm.common.loading")}
        </p>
      ) : stages.length === 0 ? (
        <CrmEmptyState
          compact
          title={t("crm.permissions.actionUnavailable")}
          hint={t("crm.opportunities.closedHint")}
        />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {stages.map((stage) => {
            const overridable = hasOverridableRequirement(stage.missing);
            // Тугма танҳо он гоҳ баста мешавад, ки роҳи дигар умуман нест.
            // Барои талаботи убуршаванда тугма кушода мемонад — диалог сабабро
            // мепурсад ва ҳақиқати ниҳоӣ дар сервер аст.
            const blocked = !stage.available && !overridable;
            return (
              <li
                key={stage.stage_id}
                style={{
                  border: `1px solid ${crmColors.border}`,
                  borderRadius: 8,
                  padding: 12,
                  display: "grid",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <strong>{stage.name}</strong>
                  <button
                    type="button"
                    className="crm-focusable"
                    // Амали backend ЯКест — `change-stage`; марҳилаи мақсад дар
                    // локатори дуюм меистад, то тест ҳам «ягон гузариш» ва ҳам
                    // «маҳз ин марҳила»-ро интихоб карда тавонад.
                    data-testid="crm-action-change-stage"
                    data-stage-id={stage.stage_id}
                    disabled={disabled || blocked}
                    title={blocked ? t("crm.opportunities.requirementsHint") : undefined}
                    onClick={() => onMove(stage.stage_id)}
                  >
                    {t("crm.opportunities.stageDialogConfirm")}
                  </button>
                </div>

                {stage.missing.length > 0 ? (
                  <StageRequirementList missing={stage.missing} />
                ) : (
                  <p style={{ margin: 0, fontSize: 13, color: crmColors.textMuted }}>
                    {stage.requirements.length === 0
                      ? t("crm.opportunities.requirementsNone")
                      : t("crm.opportunities.requirementsReady")}
                  </p>
                )}

                {overridable ? (
                  <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
                    {t("crm.opportunities.requirementOverridable")}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default AllowedStagesPanel;
