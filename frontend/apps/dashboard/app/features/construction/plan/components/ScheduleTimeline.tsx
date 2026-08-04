"use client";

// График (Gantt-и содда) ва АЛТЕРНАТИВАИ ҶАДВАЛИИ он — §28.
//
// *** ЧАРО ҶАДВАЛ ҲАТМИСТ, НА «ХУБ МЕБУД» ***
// Хатҳои ранга маълумотро тавассути ҶОЙГИРШАВӢ мерасонанд: корбари screen
// reader аз `left: 34%` ҳеҷ чиз намефаҳмад, ва корбари бе муш хатро «дида»
// наметавонад. Барои ҳамин ҳамон маълумот ҲАМЕША дар намуди ҷадвал бо санаҳои
// матнӣ дастрас аст, ва гузариш байни ду намуд дар URL нигоҳ дошта мешавад.
//
// Ҳатто дар намуди график ҳар сатр матни пурраи худро дорад: код, ном ва
// санаҳо. Худи хат `aria-hidden` аст — он ТАКРОРи визуалии ҳамон рақамҳост.
//
// *** ҲЕҶ ҲИСОБИ ВАҚТ ИН ҶО НЕСТ ***
// Ҳамаи геометрия ва ҳолати хатар дар `../timeline.ts` (модули СОФ) ҳисоб
// мешаванд ва бо тест пӯшонида шудаанд. Ин файл танҳо render мекунад.

import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionStatusBadge,
  constructionColors,
  srOnly,
  useConstructionSharedStyles,
} from "../../shared";
import {
  timelineBar,
  timelineMark,
  timelineTicks,
  type TimelineBounds,
  type TimelineRisk,
  type TimelineRow,
} from "../timeline";

export type ScheduleViewMode = "timeline" | "table";

export interface ScheduleTimelineProps {
  rows: readonly TimelineRow[];
  /** `null` вақте ягон сатр сана надорад — график маъно надорад. */
  bounds: TimelineBounds | null;
  view: ScheduleViewMode;
  /** `"YYYY-MM-DD"` — ҳамеша ошкоро, то тест ва SSR детерминистӣ бошанд. */
  today: string;
  /** `true` вақте муқоисаи baseline фаъол аст — сутунҳои иловагӣ. */
  baselineActive: boolean;
  filtered: boolean;
  canPlan: boolean;
  canArchive: boolean;
  busy: boolean;
  onEdit: (row: TimelineRow) => void;
  onDelete: (row: TimelineRow) => void;
  style?: CSSProperties;
}

/** Оҳанги ҳар ҳолати хатар. Ранг ҲЕҶ ГОҲ ягона ҳомили маъно нест — матн ҳаст. */
const RISK_TONE: Readonly<Record<TimelineRisk, "danger" | "warning" | "success" | "muted">> = {
  overdue: "danger",
  at_risk: "warning",
  on_track: "success",
  unknown: "muted",
};

const BAR_COLOR: Readonly<Record<TimelineRisk, string>> = {
  overdue: "#dc2626",
  at_risk: "#f59e0b",
  on_track: "#2563eb",
  unknown: "#94a3b8",
};

const cellStyle: CSSProperties = {
  padding: "8px 10px",
  borderBottom: `1px solid ${constructionColors.border}`,
};
const headStyle: CSSProperties = {
  ...cellStyle,
  fontSize: 12,
  color: constructionColors.textMuted,
  borderBottom: `2px solid ${constructionColors.border}`,
};

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <td style={cellStyle}>
      <span className="bhc-cell-label">{label}</span>
      <span style={{ minWidth: 0 }}>{children}</span>
    </td>
  );
}

/** `null` ҳамчун «—», на ҳамчун сатри холӣ: ҳуҷайраи холӣ хатои боркуниро мепӯшонд. */
function dateText(value: string | null, fallback: string): string {
  return value === null || value === "" ? fallback : value;
}

export function ScheduleTimeline({
  rows,
  bounds,
  view,
  today,
  baselineActive,
  filtered,
  canPlan,
  canArchive,
  busy,
  onEdit,
  onDelete,
  style,
}: ScheduleTimelineProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  const notSet = t("construction.common.notSet");

  if (rows.length === 0) {
    return (
      <ConstructionEmptyState
        variant={filtered ? "noResults" : "empty"}
        title={filtered ? undefined : t("construction.schedule.emptyTitle")}
        hint={filtered ? undefined : t("construction.schedule.emptyHint")}
      />
    );
  }

  const riskBadge = (row: TimelineRow) => (
    <ConstructionStatusBadge
      code={row.risk}
      namespace="construction.schedule.risk"
      tone={RISK_TONE[row.risk]}
      title={row.daysLate > 0 ? `${t("construction.common.delay")}: ${row.daysLate}` : undefined}
    />
  );

  // --- намуди ГРАФИК ---------------------------------------------------------
  if (view === "timeline") {
    if (bounds === null) {
      return (
        <ConstructionEmptyState
          variant="empty"
          title={t("construction.schedule.emptyTitle")}
          hint={t("construction.schedule.entry.field.plannedStart")}
        />
      );
    }
    const ticks = timelineTicks(bounds, 5);
    const todayPercent = timelineMark(bounds, today);

    return (
      <section aria-label={t("construction.schedule.timelineTitle")} style={style}>
        <p className="muted" style={{ margin: "0 0 12px", fontSize: 12 }}>
          {t("construction.schedule.timelineHint")}
        </p>

        {/* Шкала — сарлавҳаи график. Бе он як сантиметр маънои номаълум дорад. */}
        <div
          aria-hidden="true"
          style={{
            position: "relative",
            height: 20,
            marginLeft: "34%",
            borderBottom: `1px solid ${constructionColors.border}`,
            fontSize: 11,
            color: constructionColors.textMuted,
          }}
        >
          {ticks.map((tick) => (
            <span
              key={tick.iso}
              style={{
                position: "absolute",
                left: `${tick.percent}%`,
                transform: tick.percent > 90 ? "translateX(-100%)" : "translateX(-50%)",
                whiteSpace: "nowrap",
              }}
            >
              {tick.iso}
            </span>
          ))}
        </div>

        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {rows.map((row) => {
            const planned = timelineBar(bounds, row.plannedStart, row.plannedEnd);
            const actual = timelineBar(bounds, row.actualStart, row.actualEnd ?? row.forecastEnd);
            const base = baselineActive
              ? timelineBar(bounds, row.baselineStart, row.baselineEnd)
              : null;
            const deadlinePercent = timelineMark(bounds, row.deadline);

            return (
              <li
                key={row.id}
                data-row-id={row.id}
                data-risk={row.risk}
                data-critical={row.isCritical ? "true" : "false"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 0",
                  borderBottom: `1px solid ${constructionColors.border}`,
                }}
              >
                {/* Матн — маҳз он чизе, ки screen reader мехонад. */}
                <div style={{ flex: "0 0 34%", minWidth: 0 }}>
                  <span className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <strong style={{ fontSize: 13 }}>{row.code}</strong>
                    <span style={{ fontSize: 13, color: constructionColors.textMuted }}>
                      {row.name}
                    </span>
                    {riskBadge(row)}
                    {row.isCritical ? (
                      <ConstructionStatusBadge
                        label={t("construction.analytics.criticalPath.field.isCritical")}
                        tone="accent"
                        withDot={false}
                      />
                    ) : null}
                  </span>
                  <span style={{ display: "block", fontSize: 12, color: constructionColors.textMuted }}>
                    {t("construction.common.planned")}: {dateText(row.plannedStart, notSet)} —{" "}
                    {dateText(row.plannedEnd, notSet)}
                    {row.deadline === null
                      ? ""
                      : ` · ${t("construction.schedule.entry.field.deadline")}: ${row.deadline}`}
                  </span>
                </div>

                {/* Хат — ТАКРОРи визуалии ҳамон рақамҳо, бинобар ин `aria-hidden`. */}
                <div
                  aria-hidden="true"
                  style={{
                    position: "relative",
                    flex: "1 1 auto",
                    height: 26,
                    background: constructionColors.surfaceMuted,
                    borderRadius: 6,
                  }}
                >
                  {base === null ? null : (
                    <span
                      style={{
                        position: "absolute",
                        left: `${base.leftPercent}%`,
                        width: `${base.widthPercent}%`,
                        top: 2,
                        height: 6,
                        borderRadius: 3,
                        background: "#cbd5e1",
                      }}
                    />
                  )}
                  {planned === null ? null : (
                    <span
                      data-bar="planned"
                      style={{
                        position: "absolute",
                        left: `${planned.leftPercent}%`,
                        width: `${planned.widthPercent}%`,
                        top: base === null ? 6 : 10,
                        height: 10,
                        borderRadius: 5,
                        background: BAR_COLOR[row.risk],
                        opacity: 0.55,
                      }}
                    />
                  )}
                  {actual === null ? null : (
                    <span
                      data-bar="actual"
                      style={{
                        position: "absolute",
                        left: `${actual.leftPercent}%`,
                        width: `${actual.widthPercent}%`,
                        bottom: 3,
                        height: 6,
                        borderRadius: 3,
                        background: BAR_COLOR[row.risk],
                      }}
                    />
                  )}
                  {deadlinePercent === null ? null : (
                    <span
                      style={{
                        position: "absolute",
                        left: `${deadlinePercent}%`,
                        top: 0,
                        bottom: 0,
                        width: 2,
                        background: constructionColors.danger,
                      }}
                    />
                  )}
                  {todayPercent === null ? null : (
                    <span
                      style={{
                        position: "absolute",
                        left: `${todayPercent}%`,
                        top: 0,
                        bottom: 0,
                        width: 1,
                        background: constructionColors.accent,
                      }}
                    />
                  )}
                </div>

                {canPlan || canArchive ? (
                  <span className="row" style={{ gap: 6, flex: "0 0 auto" }}>
                    {canPlan ? (
                      <button
                        type="button"
                        className="bhc-focusable"
                        disabled={busy}
                        onClick={() => onEdit(row)}
                      >
                        {t("construction.common.edit")}
                      </button>
                    ) : null}
                    {canArchive ? (
                      <button
                        type="button"
                        className="bhc-focusable"
                        disabled={busy}
                        onClick={() => onDelete(row)}
                      >
                        {t("construction.common.delete")}
                      </button>
                    ) : null}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>

        <p style={srOnly}>{t("construction.schedule.timelineScale")}</p>
      </section>
    );
  }

  // --- намуди ҶАДВАЛ ---------------------------------------------------------
  return (
    <div className="bhc-table-wrap" style={style}>
      <table className="bhc-table" aria-label={t("construction.schedule.entry.title")}>
        <thead>
          <tr>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.nodeCode")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.nodeName")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.plannedStart")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.plannedEnd")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.actualStart")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.actualEnd")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.deadline")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.schedule.entry.field.durationDays")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.analytics.criticalPath.field.totalFloat")}
            </th>
            {baselineActive ? (
              <>
                <th scope="col" style={headStyle}>
                  {t("construction.analytics.baseline.row.baselineStart")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.analytics.baseline.row.baselineEnd")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.analytics.baseline.row.finishVariance")}
                </th>
              </>
            ) : null}
            <th scope="col" style={headStyle}>
              {t("construction.schedule.risk.label")}
            </th>
            <th scope="col" style={headStyle}>
              {t("construction.common.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} data-row-id={row.id} data-risk={row.risk}>
              <Cell label={t("construction.schedule.entry.field.nodeCode")}>{row.code}</Cell>
              <Cell label={t("construction.schedule.entry.field.nodeName")}>{row.name}</Cell>
              <Cell label={t("construction.schedule.entry.field.plannedStart")}>
                {dateText(row.plannedStart, notSet)}
              </Cell>
              <Cell label={t("construction.schedule.entry.field.plannedEnd")}>
                {dateText(row.plannedEnd, notSet)}
              </Cell>
              <Cell label={t("construction.schedule.entry.field.actualStart")}>
                {dateText(row.actualStart, notSet)}
              </Cell>
              <Cell label={t("construction.schedule.entry.field.actualEnd")}>
                {dateText(row.actualEnd, notSet)}
              </Cell>
              <Cell label={t("construction.schedule.entry.field.deadline")}>
                {dateText(row.deadline, notSet)}
              </Cell>
              <Cell label={t("construction.schedule.entry.field.durationDays")}>
                {row.durationDays}
              </Cell>
              <Cell label={t("construction.analytics.criticalPath.field.totalFloat")}>
                {row.totalFloatDays === null ? notSet : row.totalFloatDays}
              </Cell>
              {baselineActive ? (
                <>
                  <Cell label={t("construction.analytics.baseline.row.baselineStart")}>
                    {dateText(row.baselineStart, notSet)}
                  </Cell>
                  <Cell label={t("construction.analytics.baseline.row.baselineEnd")}>
                    {dateText(row.baselineEnd, notSet)}
                  </Cell>
                  <Cell label={t("construction.analytics.baseline.row.finishVariance")}>
                    {row.finishVarianceDays === null ? notSet : row.finishVarianceDays}
                  </Cell>
                </>
              ) : null}
              <Cell label={t("construction.schedule.risk.label")}>{riskBadge(row)}</Cell>
              <td style={cellStyle}>
                <span className="bhc-cell-label">{t("construction.common.actions")}</span>
                <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  {canPlan ? (
                    <button
                      type="button"
                      className="bhc-focusable"
                      disabled={busy}
                      onClick={() => onEdit(row)}
                    >
                      {t("construction.common.edit")}
                    </button>
                  ) : null}
                  {canArchive ? (
                    <button
                      type="button"
                      className="bhc-focusable"
                      disabled={busy}
                      onClick={() => onDelete(row)}
                    >
                      {t("construction.common.delete")}
                    </button>
                  ) : null}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ScheduleTimeline;
