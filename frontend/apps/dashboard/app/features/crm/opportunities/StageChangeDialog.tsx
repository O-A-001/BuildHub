"use client";

// Диалоги тағйири марҳилаи deal.
//
// СЕ ВАЗИФА, ки бе ин диалог иҷро намешаванд:
//
// 1. ИНТИХОБИ МАРҲИЛА аз рӯйхати ВОҚЕИИ сервер (`allowed_stages`). Рӯйхат ҳеҷ
//    гоҳ дар frontend сохта намешавад: сервер марҳилаҳои ғайрифаъол, марҳилаи
//    ҷорӣ ва марҳилаҳои хотимавиро аллакай хориҷ кардааст.
//
// 2. ТАЛАБОТИ ИҶРОНАШУДА. Ҳар марҳила рӯйхати `missing`-и худро дорад ва он
//    ПЕШ аз пахши тугма нишон дода мешавад — корбар «Ҳадди ақал як намоиши
//    анҷомёфта лозим аст»-ро мебинад, на хатои 422-ро баъд аз кӯшиш.
//
// 3. САБАБ. Он ҳамеша ихтиёрист, ҒАЙР аз як ҳолат: агар талаботи убуршаванда
//    (`overridable`) бошад, сабаб ҲАТМӢ мешавад — маҳз ӯ убури бошууронаро аз
//    хатои системавӣ ҷудо мекунад ва дар сатри таърих мемонад. Ин қоидаро мо
//    ихтироъ намекунем: он аз худи ҷавоби сервер хонда мешавад.
//
// Диалог ҳолати худро НИГОҲ НАМЕДОРАД: ҳар кушодан онро аз нав месозад,
// вагарна сабаби deal-и пешина ба deal-и нав мерасид.

import { useEffect, useMemo, useState } from "react";
import type { OpportunityAllowedStage, OpportunityStageRequirement } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmConfirmDialog, crmColors } from "../shared/components";
import { FieldShell, fieldAria } from "./FormField";
import { StageRequirementList } from "./StageRequirementList";
import { hasOverridableRequirement } from "./requirements";

export interface StageChangeDialogProps {
  open: boolean;
  /** Марҳилаҳои дастрас — ҳамон тавре, ки сервер дод. */
  stages: readonly OpportunityAllowedStage[];
  /**
   * Марҳилаи пешакӣ интихобшуда.
   *
   * Аз тахтаи Kanban меояд: корбар аллакай кортро ба сутуни муайян кашид ва
   * дубора интихоб кардан аз ӯ талаб карда намешавад.
   */
  initialStageId?: string | null;
  /**
   * Талаботи иҷронашуда аз ХАТОи охирини сервер.
   *
   * Авлотар аз `missing`-и худи марҳила аст: он ҳолати ЛАҲЗАИ кӯшишро тасвир
   * мекунад, ва маҳз он навтар аст.
   */
  missingFromError?: readonly OpportunityStageRequirement[] | null;
  /**
   * Марҳилае, ки хатои боло ба он тааллуқ дорад.
   *
   * Бе он корбар метавонист дар диалог марҳилаи ДИГАРро интихоб кунад ва
   * талаботи марҳилаи пешинаро бинад — паёми дурӯғ. Хато танҳо он гоҳ нишон
   * дода мешавад, ки марҳилаи ҷорӣ маҳз ҳамон бошад.
   */
  errorStageId?: string | null;
  /**
   * Марҳилаи ҳадаф иваз намешавад.
   *
   * Дар тахтаи Kanban корбар аллакай кортро ба сутуни муайян кашид — рӯйхати
   * интихоб он ҷо зиёдатист ва танҳо иштибоҳ меовард.
   */
  lockTarget?: boolean;
  pending: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  /** Хатои майдони `reason`, агар сервер онро баргардонад. */
  reasonError?: string | null;
  onConfirm: (stageId: string, reason: string) => void;
  onCancel: () => void;
}

export function StageChangeDialog({
  open,
  stages,
  initialStageId = null,
  missingFromError = null,
  errorStageId = null,
  lockTarget = false,
  pending,
  error = null,
  reasonError = null,
  onConfirm,
  onCancel,
}: StageChangeDialogProps) {
  const { t } = useLocale();

  const [stageId, setStageId] = useState<string>("");
  const [reason, setReason] = useState<string>("");

  // Ҳар кушодан ҳолати тозаро мегирад. Вобастагӣ ба `initialStageId` низ ҳаст:
  // дар тахта корбар метавонад диалогро баста, кортро ба сутуни ДИГАР кашад.
  useEffect(() => {
    if (!open) return;
    setStageId(initialStageId ?? stages[0]?.stage_id ?? "");
    setReason("");
  }, [open, initialStageId, stages]);

  const selected = useMemo(
    () => stages.find((stage) => stage.stage_id === stageId) ?? null,
    [stageId, stages]
  );

  // Хатои сервер навтар аз рӯйхати кэшшуда аст — вале ТАНҲО барои ҳамон
  // марҳилае, ки он ба он тааллуқ дорад.
  const errorApplies =
    missingFromError !== null &&
    missingFromError.length > 0 &&
    (errorStageId === null || errorStageId === stageId);
  const missing: readonly OpportunityStageRequirement[] = errorApplies
    ? (missingFromError ?? [])
    : (selected?.missing ?? []);

  const overridable = hasOverridableRequirement(missing);
  const reasonRequired = overridable;
  const reasonMissing = reasonRequired && reason.trim() === "";

  // Гузариш ба марҳилаи бе талабот ё ба марҳилае, ки талаботаш убуршаванда аст
  // ва сабаб дода шудааст. Дар ҳолати боқимонда тугма баста мемонад — вале
  // ҳақиқати ниҳоӣ ба ҳар ҳол дар сервер аст.
  const blocked = missing.length > 0 && !overridable;
  const confirmDisabled = stageId === "" || blocked || reasonMissing;

  const reasonId = "crm-stage-reason";
  const stageSelectId = "crm-stage-target";

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.opportunities.stageDialogTitle")}
      message={t("crm.opportunities.stageDialogMessage")}
      confirmLabel={t("crm.opportunities.stageDialogConfirm")}
      cancelLabel={t("crm.common.cancel")}
      pending={pending}
      error={error}
      confirmDisabled={confirmDisabled}
      onConfirm={() => onConfirm(stageId, reason.trim())}
      onCancel={onCancel}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {lockTarget ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: crmColors.text }}>
              {t("crm.opportunities.stageDialogTarget")}
            </span>
            <strong data-testid="stage-dialog-target">{selected?.name ?? ""}</strong>
          </div>
        ) : (
          <FieldShell
            id={stageSelectId}
            label={t("crm.opportunities.stageDialogTarget")}
            required
          >
            <select
              {...fieldAria(stageSelectId, { required: true })}
              value={stageId}
              disabled={pending || stages.length === 0}
              onChange={(event) => setStageId(event.target.value)}
            >
              {stages.length === 0 ? (
                <option value="">{t("crm.permissions.actionUnavailable")}</option>
              ) : null}
              {stages.map((stage) => (
                <option key={stage.stage_id} value={stage.stage_id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </FieldShell>
        )}

        <section
          aria-label={t("crm.opportunities.requirementsTitle")}
          style={{
            border: `1px solid ${crmColors.border}`,
            borderRadius: 8,
            padding: 12,
            background: crmColors.surfaceMuted,
          }}
        >
          <h3 style={{ margin: "0 0 6px", fontSize: 13 }}>
            {t("crm.opportunities.requirementsTitle")}
          </h3>
          {missing.length > 0 ? (
            <>
              <p style={{ margin: "0 0 6px", fontSize: 12, color: crmColors.textMuted }}>
                {t("crm.opportunities.requirementsHint")}
              </p>
              <StageRequirementList missing={missing} />
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: crmColors.textMuted }}>
              {selected !== null && selected.requirements.length === 0
                ? t("crm.opportunities.requirementsNone")
                : t("crm.opportunities.requirementsReady")}
            </p>
          )}
        </section>

        <FieldShell
          id={reasonId}
          label={t("crm.opportunities.stageDialogReason")}
          help={t("crm.opportunities.stageDialogReasonHelp")}
          required={reasonRequired}
          error={reasonError ?? undefined}
        >
          <textarea
            {...fieldAria(reasonId, {
              help: t("crm.opportunities.stageDialogReasonHelp"),
              error: reasonError ?? undefined,
              required: reasonRequired,
            })}
            rows={2}
            maxLength={255}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.target.value)}
          />
        </FieldShell>
      </div>
    </CrmConfirmDialog>
  );
}

export default StageChangeDialog;
