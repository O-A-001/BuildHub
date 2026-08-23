"use client";

// Baseline-ҳо: рӯйхат, гирифтани нусхаи нав ва интихоби нусха барои МУҚОИСА.
//
// *** ЧАРО ИНТИХОБИ МУҚОИСА ДАР URL АСТ ***
// «Нақшаи мо аз baseline-и апрел 12 рӯз ақиб мондааст» — ин ҷумларо ба
// сармуҳандис ҳамчун ПАЙВАНД мефиристанд. Агар интихоб танҳо дар ҳолати React
// мебуд, гиранда саҳифаи бе муқоиса мекушод.
//
// *** ЧАРО `supersede` ПАРЧАМИ ОШКОРО АСТ ***
// Бе он backend baseline-и фаъолро ХОМӮШОНА иваз намекунад, балки 409 медиҳад
// (`ScheduleBaselineCaptureSerializer.supersede`). Ин қасдан аст: «нақшаи
// тасдиқшуда» набояд бо як клики тасодуфӣ гум шавад, бинобар ин парчам дар
// форма низ ошкоро аст ва пешфарз ХОМӮШ мемонад.

import { useState } from "react";
import type { CSSProperties } from "react";
import type {
  BaselineCompareResponse,
  ScheduleBaseline,
} from "@buildhub/types/src/construction";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionField,
  ConstructionStatusBadge,
  checkboxStyle,
  constructionColors,
  controlStyle,
  useConstructionSharedStyles,
  type ConstructionFieldErrors,
} from "../../shared";

export interface BaselineCaptureDraft {
  name: string;
  reason: string;
  supersede: boolean;
}

export interface BaselinePanelProps {
  baselines: readonly ScheduleBaseline[];
  /** ID-и нусхаи интихобшуда барои муқоиса; `""` = муқоиса хомӯш. */
  selectedId: string;
  onSelect: (baselineId: string) => void;
  /** Натиҷаи `baselines/{id}/compare/`; `null` то боркунӣ. */
  comparison: BaselineCompareResponse | null;
  comparing: boolean;
  canPlan: boolean;
  busy: boolean;
  fieldErrors: ConstructionFieldErrors;
  onCapture: (draft: BaselineCaptureDraft) => void;
  style?: CSSProperties;
}

const EMPTY_DRAFT: BaselineCaptureDraft = { name: "", reason: "", supersede: false };

const summaryItemStyle: CSSProperties = {
  border: `1px solid ${constructionColors.border}`,
  borderRadius: 8,
  background: constructionColors.surfaceMuted,
  padding: "8px 12px",
  minWidth: 110,
  fontVariantNumeric: "tabular-nums",
};

export function BaselinePanel({
  baselines,
  selectedId,
  onSelect,
  comparison,
  comparing,
  canPlan,
  busy,
  fieldErrors,
  onCapture,
  style,
}: BaselinePanelProps) {
  const { t } = useLocale();
  const [draft, setDraft] = useState<BaselineCaptureDraft>(EMPTY_DRAFT);
  useConstructionSharedStyles();

  const summary = comparison?.summary ?? null;

  return (
    <section className="stack" style={{ gap: 12, ...style }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
        {t("construction.schedule.baseline.title")}
      </h2>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("construction.schedule.baseline.subtitle")}
      </p>

      {baselines.length === 0 ? (
        <ConstructionEmptyState
          variant="empty"
          compact
          title={t("construction.schedule.baseline.emptyTitle")}
          hint={t("construction.schedule.baseline.emptyHint")}
        />
      ) : (
        <ConstructionField
          label={t("construction.schedule.baseline.compareTitle")}
          htmlFor="baseline-compare"
          hint={t("construction.schedule.baseline.hint")}
        >
          {({ describedBy, invalid }) => (
            <select
              id="baseline-compare"
              value={selectedId}
              aria-describedby={describedBy}
              disabled={busy}
              onChange={(event) => onSelect(event.target.value)}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.schedule.baseline.compareOff")}</option>
              {baselines.map((baseline) => (
                <option key={baseline.id} value={baseline.id}>
                  {baseline.name === "" ? baseline.captured_at : baseline.name}
                  {baseline.is_active ? ` · ${t("construction.schedule.baseline.field.isActive")}` : ""}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>
      )}

      {comparing ? (
        <p className="muted" style={{ margin: 0 }} role="status" aria-live="polite">
          {t("construction.common.loading")}
        </p>
      ) : null}

      {summary !== null ? (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }} aria-live="polite">
          <span style={summaryItemStyle}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>
              {t("construction.analytics.baseline.summary.total")}
            </span>
            <strong>{summary.total}</strong>
          </span>
          <span style={summaryItemStyle}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>
              {t("construction.analytics.baseline.summary.onTrack")}
            </span>
            <strong>{summary.on_track}</strong>
          </span>
          <span style={summaryItemStyle}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>
              {t("construction.analytics.baseline.summary.delayed")}
            </span>
            <strong>{summary.delayed}</strong>
          </span>
          <span style={summaryItemStyle}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>
              {t("construction.analytics.baseline.summary.ahead")}
            </span>
            <strong>{summary.ahead}</strong>
          </span>
          <span style={summaryItemStyle}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>
              {t("construction.analytics.baseline.summary.maxFinishSlip")}
            </span>
            <strong>{summary.max_finish_slip_days}</strong>
          </span>
          {comparison !== null && comparison.is_active ? (
            <ConstructionStatusBadge
              label={t("construction.schedule.baseline.field.isActive")}
              tone="success"
              withDot={false}
            />
          ) : null}
        </div>
      ) : null}

      {canPlan ? (
        <form
          className="stack"
          style={{ gap: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || draft.reason.trim() === "") return;
            onCapture(draft);
            setDraft(EMPTY_DRAFT);
          }}
        >
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {t("construction.schedule.baseline.captureTitle")}
          </h3>

          <ConstructionField
            label={t("construction.schedule.baseline.field.name")}
            htmlFor="baseline-name"
            error={fieldErrors.name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="baseline-name"
                value={draft.name}
                maxLength={255}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) =>
                  setDraft((previous) => ({ ...previous, name: event.target.value }))
                }
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.baseline.field.reason")}
            htmlFor="baseline-reason"
            hint={t("construction.common.reasonRequired")}
            error={fieldErrors.reason}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="baseline-reason"
                value={draft.reason}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) =>
                  setDraft((previous) => ({ ...previous, reason: event.target.value }))
                }
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <label className="row" style={{ gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.supersede}
              disabled={busy}
              onChange={(event) =>
                setDraft((previous) => ({ ...previous, supersede: event.target.checked }))
              }
              style={checkboxStyle}
            />
            <span>{t("construction.schedule.baseline.field.supersededAt")}</span>
          </label>

          <span className="row" style={{ gap: 8 }}>
            <button
              type="submit"
              className="bh-btn"
              data-variant="secondary"
              disabled={busy || draft.reason.trim() === ""}
            >
              {t("construction.schedule.baseline.captureAction")}
            </button>
          </span>
        </form>
      ) : null}
    </section>
  );
}

export default BaselinePanel;
