"use client";

// Корти deal дар тахтаи Kanban.
//
// *** КАШОЛАКУНӢ БОЯД БЕ МУШ ҲАМ КОР КУНАД ***
// HTML5 drag-and-drop ТАНҲО бо муш кор мекунад: он ҳеҷ баробари клавиатурӣ
// надорад ва барои screen reader умуман вуҷуд надорад. Бинобар ин корт СЕ роҳи
// баробарҳуқуқ дорад:
//
//   1. МУШ — `draggable` + `dragstart`/`drop`;
//   2. КЛАВИАТУРА — Space кортро «мебардорад», тирчаҳои чап/рост марҳилаи
//      ҳадафро интихоб мекунанд, Enter мегузорад, Esc бекор мекунад. Ҳангоми
//      бардоштан ва ҳар интихоб `aria-live` эълон мекунад;
//   3. МЕНЮ «Ба марҳилаи…» — рӯйхати ҳамаи марҳилаҳо. Ин роҳи КӮТОҲтарин аст
//      (як пахш ба ҷои чанд тирча) ва ҳам барои муш ва ҳам барои клавиатура
//      кор мекунад.
//
// Ҳеҷ яке аз онҳо «версияи дуюмдараҷа» нест — ҳама ҳамон як амалро иҷро
// мекунанд.
//
// Handler-и клавиатура танҳо он гоҳ кор мекунад, ки фокус дар ХУДИ корт бошад
// (`event.target === event.currentTarget`): вагарна Space дар тугмаи дохилӣ ё
// Enter дар истинод кортро мебардошт ва пахши муқаррарӣ гум мешуд.

import type { CSSProperties, DragEvent, KeyboardEvent } from "react";
import Link from "next/link";
import type { OpportunityListItem } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmActionMenu,
  CrmCurrency,
  CrmPriorityBadge,
  CrmStatusBadge,
  crmColors,
  formatPercent,
  useCrmDictionaries,
  type CrmActionMenuItem,
} from "../shared";
import { OPPORTUNITY_ENUMS, opportunityHref } from "../opportunities/constants";
import { isStaleRow, stageAgeDays } from "../opportunities/stageAge";

export interface PipelineMoveTarget {
  id: string;
  name: string;
}

export interface PipelineCardProps {
  card: OpportunityListItem;
  /** Оё корбар умуман метавонад deal-ро кӯчонад (иҷозати `change_stage`)? */
  canMove: boolean;
  /** Ин корт ҳозир «бардошта» шудааст (реҷаи клавиатурӣ). */
  grabbed: boolean;
  /** Матни марҳилаи ҳадафи интихобшуда — танҳо вақте ки `grabbed`. */
  targetStageName?: string | null;
  /** Марҳилаҳои дигар барои менюи «Ба марҳилаи…». */
  moveTargets: readonly PipelineMoveTarget[];
  /** Ин корт дар ҳоли ҳаракат аст — тугмаҳо баста мешаванд. */
  pending: boolean;
  onGrab: (cardId: string) => void;
  onRelease: (cardId: string, commit: boolean) => void;
  onShiftTarget: (cardId: string, direction: -1 | 1) => void;
  onMoveTo: (cardId: string, stageId: string) => void;
  onDragStart: (cardId: string) => void;
  onDragEnd: () => void;
  /** `id`-и матни дастури клавиатура — ҳамаи кортҳо ба ЯК матн ишора мекунанд. */
  hintId: string;
  staleFilterActive?: boolean;
  staleDays?: number;
  now?: Date | number;
}

/** Сатри «тамға — қимат»; қимат рост ва tabular, то маблағҳо ҳамсаф бошанд. */
const ROW: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  gap: 8,
  fontSize: 12,
};

const ROW_VALUE: CSSProperties = {
  margin: 0,
  textAlign: "right",
  fontVariantNumeric: "tabular-nums",
  color: crmColors.text,
};

export function PipelineCard({
  card,
  canMove,
  grabbed,
  targetStageName = null,
  moveTargets,
  pending,
  onGrab,
  onRelease,
  onShiftTarget,
  onMoveTo,
  onDragStart,
  onDragEnd,
  hintId,
  staleFilterActive = false,
  staleDays = 0,
  now,
}: PipelineCardProps) {
  const { locale, t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const age = stageAgeDays(card.stage_entered_at, now);
  const stale = isStaleRow({ staleFilterActive, staleDays, ageDays: age });

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return;
    if (!canMove) return;

    if (event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
      if (grabbed) onRelease(card.id, false);
      else onGrab(card.id);
      return;
    }
    if (!grabbed) return;

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onShiftTarget(card.id, -1);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      onShiftTarget(card.id, 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      onRelease(card.id, true);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onRelease(card.id, false);
    }
  };

  const handleDragStart = (event: DragEvent<HTMLDivElement>): void => {
    if (!canMove) {
      event.preventDefault();
      return;
    }
    // `text/plain` ҳатмист: бе он Firefox `drop`-ро умуман намедиҳад.
    event.dataTransfer.setData("text/plain", card.id);
    event.dataTransfer.effectAllowed = "move";
    onDragStart(card.id);
  };

  const menuItems: CrmActionMenuItem[] = moveTargets.map((target) => ({
    key: target.id,
    label: target.name,
    disabled: pending,
    onSelect: () => onMoveTo(card.id, target.id),
  }));

  return (
    <div
      data-card-id={card.id}
      role="group"
      aria-roledescription={t("crm.pipeline.cardLabel")}
      aria-label={card.title === "" ? t("crm.opportunities.untitled") : card.title}
      aria-describedby={canMove ? hintId : undefined}
      tabIndex={0}
      draggable={canMove && !pending}
      onDragStart={handleDragStart}
      onDragEnd={onDragEnd}
      onKeyDown={handleKeyDown}
      className="crm-kanban-card crm-focusable"
      // Ҳалқаи норинҷӣ (`data-grabbed`) аз CSS-и муштарак меояд — ҳамон ранги
      // интихоби тамоми маҳсулот. Матни «Ин ҷо гузоред: …» ҳамроҳ аст.
      data-grabbed={grabbed ? "true" : undefined}
      style={{
        opacity: pending ? 0.6 : 1,
        cursor: canMove && !pending ? "grab" : "default",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <Link
          href={opportunityHref(card.id)}
          className="crm-focusable"
          style={{ fontWeight: 600, fontSize: 14, color: crmColors.text, minWidth: 0, overflowWrap: "anywhere" }}
        >
          {card.title === "" ? t("crm.opportunities.untitled") : card.title}
        </Link>
        {menuItems.length > 0 && canMove ? (
          <CrmActionMenu items={menuItems} label={t("crm.pipeline.moveToLabel")} />
        ) : null}
      </div>

      {card.contact_name === "" ? null : (
        <div style={{ fontSize: 13, color: crmColors.textStrong }}>{card.contact_name}</div>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <CrmPriorityBadge
          label={dictionaries.label(OPPORTUNITY_ENUMS.priority, card.priority)}
          code={card.priority}
        />
        {stale ? (
          <CrmStatusBadge
            label={t("crm.opportunities.stale")}
            tone="warning"
            title={t("crm.opportunities.staleHint")}
          />
        ) : null}
      </div>

      <dl style={{ margin: 0, display: "grid", gap: 2 }}>
        <div style={ROW}>
          <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardValue")}</dt>
          <dd style={ROW_VALUE}>
            <CrmCurrency value={card.estimated_value} currency={card.currency} />
          </dd>
        </div>
        <div style={ROW}>
          <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardWeighted")}</dt>
          <dd style={ROW_VALUE}>
            <CrmCurrency value={card.weighted_value} currency={card.currency} />
          </dd>
        </div>
        <div style={ROW}>
          <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardProbability")}</dt>
          <dd style={ROW_VALUE}>{formatPercent(`${card.probability_percent}`, locale, 0)}</dd>
        </div>
        {card.primary_project_name === "" ? null : (
          <div style={ROW}>
            <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardProject")}</dt>
            <dd style={ROW_VALUE}>{card.primary_project_name}</dd>
          </div>
        )}
        {card.primary_unit_number === "" ? null : (
          <div style={ROW}>
            <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardUnit")}</dt>
            <dd style={ROW_VALUE}>{card.primary_unit_number}</dd>
          </div>
        )}
        {card.assigned_to_name === "" ? null : (
          <div style={ROW}>
            <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardOwner")}</dt>
            <dd style={ROW_VALUE}>{card.assigned_to_name}</dd>
          </div>
        )}
        <div style={ROW}>
          <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.cardStageAge")}</dt>
          <dd style={ROW_VALUE}>
            {age === null ? t("crm.common.notSet") : `${age} ${t("crm.opportunities.daysInStage")}`}
          </dd>
        </div>
      </dl>

      {grabbed && targetStageName !== null ? (
        <p
          style={{
            margin: 0,
            fontSize: 12,
            fontWeight: 600,
            color: crmColors.accentText,
          }}
        >
          {t("crm.pipeline.moveHere")}: {targetStageName}
        </p>
      ) : null}
    </div>
  );
}

export default PipelineCard;
