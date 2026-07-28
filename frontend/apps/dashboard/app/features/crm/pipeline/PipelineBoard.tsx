"use client";

// Тахтаи Kanban-и қубури фурӯш — ҷои ягонаи мантиқи кашолакунӣ.
//
// *** ЧАРО ҲАМАИ ҲОЛАТИ КАШОЛАКУНӢ ДАР ИН ҶО АСТ, НА ДАР КОРТ ***
// «Бардоштан» ҳолати ТАХТА аст, на ҳолати корт: ҳамзамон танҳо ЯК корт
// бардошта мешавад ва ҳадафи он метавонад дар сутуни дигар бошад. Агар ҳар
// корт ҳолати худро медошт, ду корт метавонистанд якбора «бардошта» шаванд ва
// эъломияҳо ба ҳам мерасиданд.
//
// *** ЧОР ҶАВОБИ СЕРВЕР, ки ҲАР ЯКЕ РАФТОРИ ҶУДОГОНА МЕХОҲАД ***
//   1. `missing_stage_requirements` -> диалог бо рӯйхати талабот. Агар талабот
//      убуршаванда бошад, ҳамон диалог сабабро мепурсад ва кӯшиши дуюм бо
//      сабаб меравад;
//   2. 409 `stale_version` -> диалоги ихтилофи версия + навсозии тахта. Ин
//      ЯГОНА ҳолатест, ки «саҳифаро нав кунед» ҷавоби дуруст аст;
//   3. 403 ё хатои дигар -> паём + бозгашти корт ба ҷои пештара;
//   4. муваффақият -> эълони `aria-live` ва маълумоти ТОЗАи сервер дар корт.
//
// Дар ҳамаи ҳолатҳои 1–3 корт аллакай ба ҷои худ баргаштааст: бозгашт дар
// `usePipelineBoard.moveCard` иҷро мешавад ва ин ҷо танҳо реаксия мемонад.

import { useCallback, useMemo, useRef, useState } from "react";
import type { OpportunityAllowedStage, OpportunityStageRequirement } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmVersionConflictDialog,
  crmColors,
  isStaleVersionError,
  srOnly,
  useCrmError,
} from "../shared";
import { StageChangeDialog } from "../opportunities/StageChangeDialog";
import { missingRequirementsFromError } from "../opportunities/requirements";
import { PipelineCard, type PipelineMoveTarget } from "./PipelineCard";
import { PipelineColumn } from "./PipelineColumn";
import type { PipelineBoardState } from "./usePipelineBoard";

export interface PipelineBoardProps {
  board: PipelineBoardState;
  /** Иҷозати `crm_opportunity.change_stage`. */
  canMove: boolean;
  staleFilterActive?: boolean;
  staleDays?: number;
  now?: Date | number;
}

interface GrabState {
  cardId: string;
  /** Индекси сутуни ҲАДАФ дар рӯйхати ҷории сутунҳо. */
  targetIndex: number;
}

interface DialogState {
  cardId: string;
  stageId: string;
  missing: readonly OpportunityStageRequirement[];
}

export function PipelineBoard({
  board,
  canMove,
  staleFilterActive = false,
  staleDays = 0,
  now,
}: PipelineBoardProps) {
  const { t } = useLocale();
  const crmError = useCrmError();

  const [grab, setGrab] = useState<GrabState | null>(null);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [conflictError, setConflictError] = useState<unknown>(null);
  const [moveError, setMoveError] = useState<unknown>(null);
  const [pendingCardId, setPendingCardId] = useState<string | null>(null);

  const hintId = useRef(`pipeline-hint-${Math.random().toString(36).slice(2, 8)}`).current;

  const { columns, moveCard, loadMore, reload } = board;

  const stageIndexOf = useCallback(
    (cardId: string): number =>
      columns.findIndex((column) => column.items.some((item) => item.id === cardId)),
    [columns]
  );

  const announce = useCallback((message: string) => setAnnouncement(message), []);

  const requestMove = useCallback(
    async (cardId: string, stageId: string, reason: string): Promise<void> => {
      if (!canMove) {
        announce(t("crm.pipeline.moveForbidden"));
        return;
      }
      setMoveError(null);
      setPendingCardId(cardId);
      announce(t("crm.pipeline.moving"));

      const outcome = await moveCard(cardId, stageId, reason);
      setPendingCardId(null);

      if (outcome.status === "success") {
        setDialog(null);
        announce(t("crm.pipeline.moved"));
        return;
      }
      if (outcome.status === "invalid") {
        announce(t("crm.pipeline.sameStage"));
        return;
      }
      if (outcome.status === "busy") return;

      const missing = missingRequirementsFromError(outcome.error);
      if (missing !== null) {
        // Талабот иҷро нашуд — диалог онро нишон медиҳад ва (агар убур
        // имконпазир бошад) сабабро мепурсад.
        setDialog({ cardId, stageId, missing: missing.missing });
        announce(t("crm.pipeline.moveFailed"));
        return;
      }
      if (isStaleVersionError(outcome.error)) {
        setConflictError(outcome.error);
        announce(t("crm.pipeline.moveFailed"));
        return;
      }
      setMoveError(outcome.error);
      announce(t("crm.pipeline.moveFailed"));
    },
    [announce, canMove, moveCard, t]
  );

  // --- клавиатура ------------------------------------------------------------
  const handleGrab = useCallback(
    (cardId: string) => {
      const index = stageIndexOf(cardId);
      if (index < 0) return;
      setGrab({ cardId, targetIndex: index });
      announce(t("crm.pipeline.grabbed"));
    },
    [announce, stageIndexOf, t]
  );

  const handleShiftTarget = useCallback(
    (cardId: string, direction: -1 | 1) => {
      setGrab((previous) => {
        if (previous === null || previous.cardId !== cardId) return previous;
        const next = Math.min(
          Math.max(previous.targetIndex + direction, 0),
          Math.max(columns.length - 1, 0)
        );
        const column = columns[next];
        // Эълон маҳз ҳамин ҷо мешавад: корбар бояд НОМИ марҳилаи ҳадафро
        // бишнавад, вагарна ҳаракати тирча барои ӯ ноаён аст.
        if (column !== undefined) announce(column.stage.name);
        return { ...previous, targetIndex: next };
      });
    },
    [announce, columns]
  );

  const handleRelease = useCallback(
    (cardId: string, commit: boolean) => {
      const current = grab;
      setGrab(null);
      if (!commit || current === null || current.cardId !== cardId) {
        if (!commit) announce(t("crm.pipeline.dropCancelled"));
        return;
      }
      const target = columns[current.targetIndex];
      const from = stageIndexOf(cardId);
      if (target === undefined || from === current.targetIndex) {
        announce(t("crm.pipeline.sameStage"));
        return;
      }
      void requestMove(cardId, target.stage.id, "");
    },
    [announce, columns, grab, requestMove, stageIndexOf, t]
  );

  // --- муш -------------------------------------------------------------------
  const handleDrop = useCallback(
    (stageId: string) => {
      const cardId = dragCardId;
      setDragCardId(null);
      setDragOverStageId(null);
      if (cardId === null) return;
      void requestMove(cardId, stageId, "");
    },
    [dragCardId, requestMove]
  );

  // --- диалоги талабот -------------------------------------------------------
  const dialogStages = useMemo<OpportunityAllowedStage[]>(() => {
    if (dialog === null) return [];
    const column = columns.find((item) => item.stage.id === dialog.stageId);
    if (column === undefined) return [];
    return [
      {
        stage_id: column.stage.id,
        code: column.stage.code,
        name: column.stage.name,
        // Тахта рӯйхати талаботи марҳиларо надорад (он аз `allowed-actions`-и
        // ЯК deal меояд), бинобар ин ин ҷо танҳо талаботи ВОҚЕИИ хатои сервер
        // дода мешавад — ҳеҷ рӯйхати тахминӣ сохта намешавад.
        requirements: [],
        missing: [],
        available: false,
      },
    ];
  }, [columns, dialog]);

  const moveTargetsFor = useCallback(
    (stageId: string): PipelineMoveTarget[] =>
      columns
        .filter((column) => column.stage.id !== stageId)
        .map((column) => ({ id: column.stage.id, name: column.stage.name })),
    [columns]
  );

  const grabbedTargetName =
    grab === null ? null : (columns[grab.targetIndex]?.stage.name ?? null);

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <p id={hintId} style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
        {t("crm.pipeline.keyboardHint")}
      </p>

      {/* Эъломияҳои кашолакунӣ — ягона роҳи «дидани» ҳаракат барои screen reader. */}
      <span role="status" aria-live="polite" aria-label={t("crm.pipeline.announcements")} style={srOnly}>
        {announcement}
      </span>

      {moveError !== null ? (
        <p role="alert" style={{ margin: 0, color: crmColors.danger, fontWeight: 600 }}>
          {crmError.message(moveError)}
        </p>
      ) : null}

      <div
        role="group"
        aria-label={t("crm.pipeline.boardLabel")}
        style={{ display: "flex", gap: 12, overflowX: "auto", alignItems: "flex-start" }}
      >
        {columns.map((column) => (
          <PipelineColumn
            key={column.stage.id}
            column={column}
            active={dragOverStageId === column.stage.id}
            droppable={canMove && dragCardId !== null}
            onDropCard={handleDrop}
            onDragOverColumn={setDragOverStageId}
            onDragLeaveColumn={(stageId) =>
              setDragOverStageId((current) => (current === stageId ? null : current))
            }
            onLoadMore={loadMore}
            onRetry={reload}
            errorMessage={column.error === null ? null : crmError.message(column.error)}
          >
            {column.items.map((card) => (
              <PipelineCard
                key={card.id}
                card={card}
                canMove={canMove}
                grabbed={grab?.cardId === card.id}
                targetStageName={grab?.cardId === card.id ? grabbedTargetName : null}
                moveTargets={moveTargetsFor(column.stage.id)}
                pending={pendingCardId === card.id}
                onGrab={handleGrab}
                onRelease={handleRelease}
                onShiftTarget={handleShiftTarget}
                onMoveTo={(cardId, stageId) => void requestMove(cardId, stageId, "")}
                onDragStart={setDragCardId}
                onDragEnd={() => {
                  setDragCardId(null);
                  setDragOverStageId(null);
                }}
                hintId={hintId}
                staleFilterActive={staleFilterActive}
                staleDays={staleDays}
                now={now}
              />
            ))}
          </PipelineColumn>
        ))}
      </div>

      <StageChangeDialog
        open={dialog !== null}
        lockTarget
        stages={dialogStages}
        initialStageId={dialog?.stageId ?? null}
        missingFromError={dialog?.missing ?? null}
        errorStageId={dialog?.stageId ?? null}
        pending={board.moving}
        onConfirm={(stageId, reason) => {
          if (dialog === null) return;
          void requestMove(dialog.cardId, stageId, reason);
        }}
        onCancel={() => setDialog(null)}
      />

      <CrmVersionConflictDialog
        error={conflictError}
        onReload={() => {
          setConflictError(null);
          reload();
        }}
        onDismiss={() => setConflictError(null)}
      />
    </div>
  );
}

export default PipelineBoard;
