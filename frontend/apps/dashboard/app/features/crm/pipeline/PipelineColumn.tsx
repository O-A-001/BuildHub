"use client";

// Сутуни тахтаи Kanban — як марҳилаи қубур.
//
// Сарлавҳаи сутун ду рақами ГУНОГУНро нишон медиҳад ва фарқи онҳо муҳим аст:
//   * `count` — шумораи ВОҚЕИИ deal-ҳо дар сервер;
//   * ҷамъи маблағ — танҳо аз рӯи кортҳои БОРШУДА.
// Барои ҳамин ҷамъ бо тамғаи «Дар саҳифа» меистад: агар онро ҳамчун ҷамъбасти
// қубур нишон медодем, корбар ба рақами нопурра бовар мекард ва он ҳангоми
// пахши «Боз нишон додан» тағйир меёфт.
//
// ҶАМЪ ТАНҲО БО ЯК АСЪОР. Ҷамъи «5000 TJS + 200 USD» рақами бемаънист, бинобар
// ин ҳангоми асъори омехта ҷамъбаст умуман нишон дода намешавад.
//
// Минтақаи гузоштан (`drop`) `aria-dropeffect` НАДОРАД: он атрибут дар ARIA 1.1
// бекор шудааст ва screen reader-ҳо онро эълон намекунанд. Ба ҷои он роҳи
// клавиатурӣ бо `aria-live` кор мекунад — ниг. `PipelineBoard`.

import type { DragEvent, ReactNode } from "react";
import type { DealStage } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmCurrency, CrmEmptyState, CrmErrorState, CrmSkeleton, crmColors } from "../shared";
import { sumDecimalStrings, singleCurrency } from "./decimalSum";
import type { PipelineColumnState } from "./usePipelineBoard";

export interface PipelineColumnProps {
  column: PipelineColumnState;
  /** Кортҳо — волид онҳоро месозад, то ҳолати кашолакунӣ дар ЯК ҷо монад. */
  children: ReactNode;
  /** Ин сутун ҳадафи ҷории кашолакунист. */
  active: boolean;
  /** Оё гузоштан ба ин сутун умуман имконпазир аст? */
  droppable: boolean;
  onDropCard: (stageId: string) => void;
  onDragOverColumn: (stageId: string) => void;
  onDragLeaveColumn: (stageId: string) => void;
  onLoadMore: (stageId: string) => void;
  onRetry: () => void;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  errorMessage?: string | null;
}

export function PipelineColumn({
  column,
  children,
  active,
  droppable,
  onDropCard,
  onDragOverColumn,
  onDragLeaveColumn,
  onLoadMore,
  onRetry,
  errorMessage = null,
}: PipelineColumnProps) {
  const { t } = useLocale();

  const stage: DealStage = column.stage;
  const currency = singleCurrency(column.items.map((item) => item.currency));
  const total = currency === null ? null : sumDecimalStrings(column.items.map((i) => i.estimated_value));
  const weighted =
    currency === null ? null : sumDecimalStrings(column.items.map((i) => i.weighted_value));

  const handleDragOver = (event: DragEvent<HTMLElement>): void => {
    if (!droppable) return;
    // Бе `preventDefault` браузер `drop`-ро умуман намедиҳад.
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    onDragOverColumn(stage.id);
  };

  const headingId = `pipeline-column-${stage.id}`;

  return (
    <section
      aria-labelledby={headingId}
      aria-roledescription={t("crm.pipeline.columnLabel")}
      onDragOver={handleDragOver}
      onDragLeave={() => onDragLeaveColumn(stage.id)}
      onDrop={(event) => {
        if (!droppable) return;
        event.preventDefault();
        onDropCard(stage.id);
      }}
      className="crm-kanban-column"
      // Сутуни ҳадафи кашолакунӣ ҳошия ва заминаи норинҷӣ мегирад (CSS-и
      // муштарак); роҳи клавиатурӣ ҳамон ҳадафро бо матн эълон мекунад.
      data-active={active ? "true" : undefined}
      style={{
        minWidth: 260,
        maxWidth: 320,
        flex: "1 0 260px",
      }}
    >
      <header style={{ display: "grid", gap: 6, padding: "2px 2px 6px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <h3
            id={headingId}
            style={{
              margin: 0,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              color: crmColors.textStrong,
              minWidth: 0,
              overflowWrap: "anywhere",
            }}
          >
            {stage.name}
          </h3>
          {/* Ҳисобкунак — ягона «pill»-и иҷозатдодашуда. */}
          <span
            aria-label={`${t("crm.pipeline.columnCount")}: ${column.count}`}
            style={{
              fontSize: 12,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: crmColors.textStrong,
              background: crmColors.surface,
              border: `1px solid ${crmColors.border}`,
              borderRadius: 999,
              padding: "0 8px",
              lineHeight: "20px",
              minWidth: 20,
              textAlign: "center",
              flex: "0 0 auto",
            }}
          >
            {column.count}
          </span>
        </div>

        {total !== null && currency !== null ? (
          <dl
            aria-label={t("crm.pipeline.totalsLabel")}
            style={{ margin: 0, display: "grid", gap: 2, fontSize: 12 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <dt style={{ color: crmColors.textMuted }}>
                {t("crm.pipeline.columnTotal")} ({t("crm.pipeline.columnPartial")})
              </dt>
              <dd style={{ margin: 0, textAlign: "right", fontWeight: 600, color: crmColors.text }}>
                <CrmCurrency value={total} currency={currency} />
              </dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <dt style={{ color: crmColors.textMuted }}>{t("crm.pipeline.columnWeighted")}</dt>
              <dd style={{ margin: 0, textAlign: "right", color: crmColors.textStrong }}>
                <CrmCurrency value={weighted} currency={currency} />
              </dd>
            </div>
          </dl>
        ) : null}
      </header>

      {errorMessage !== null ? (
        <CrmErrorState compact message={errorMessage} onRetry={onRetry} />
      ) : null}

      {column.loading && column.items.length === 0 ? (
        <div aria-hidden="true" style={{ display: "grid", gap: 8 }}>
          <CrmSkeleton height={72} />
          <CrmSkeleton height={72} />
        </div>
      ) : null}

      {!column.loading && column.items.length === 0 && errorMessage === null ? (
        <CrmEmptyState compact title={t("crm.pipeline.columnEmpty")} />
      ) : null}

      <div style={{ display: "grid", gap: 8 }}>{children}</div>

      {column.hasMore ? (
        <button
          type="button"
          className="bh-btn crm-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={column.loading}
          aria-busy={column.loading || undefined}
          onClick={() => onLoadMore(stage.id)}
        >
          {column.loading ? t("crm.common.loadingMore") : t("crm.pipeline.loadMore")}
        </button>
      ) : null}
    </section>
  );
}

export default PipelineColumn;
