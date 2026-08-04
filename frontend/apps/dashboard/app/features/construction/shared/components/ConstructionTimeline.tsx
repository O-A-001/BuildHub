"use client";

// Лентаи таърихи ҳолат (`construction_status_history`).
//
// МАНБАЪ: `ConstructionStatusHistory` — ҷадвали ЯГОНА барои ҳамаи домени
// сохтмон (вазифа, ҳисобот, санҷиш, нуқс, ҳуҷҷат). Шакли сатр дар
// `contracts.ts:ConstructionHistoryRow` пин карда шудааст.
//
// *** §28: АЛТЕРНАТИВАИ ҶАДВАЛӢ ҲАТМӢ АСТ ***
// Лентаи амудӣ бо нуқтаҳо ва хатҳо чашмӣ хуб аст, вале барои корбари screen
// reader он «рӯйхати сатрҳои бесохтор» мешавад: намедонӣ кадом сутун вақт,
// кадом сабаб. Барои ҳамин ҳамон маълумот дар ҶАДВАЛИ воқеӣ (`<table>` бо
// `<th scope="col">`) низ дастрас аст, ва гузариш байни ду намуд тугмаи
// ошкоро дорад. Ҳарду намуд ҲАМОН маълумотро мегиранд — ҳеҷ чиз танҳо дар
// яке аз онҳо нест.
//
// ГУРӮҲБАНДӢ аз рӯи РӮЗИ МАҲАЛЛӢ меравад, на аз рӯи UTC: рӯйдоди соати
// 01:00-и Душанбе набояд ба «дирӯз» афтад.

import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { formatDate, formatDateTime } from "@buildhub/i18n";
import { useLocale } from "../../../../locale";
import type { ConstructionHistoryRow } from "../contracts";
import {
  CONSTRUCTION_ENTITY_TONES,
  CONSTRUCTION_TONES,
  constructionColors,
  toneFromMap,
  useConstructionSharedStyles,
} from "../styles";
import { ConstructionEmptyState, ConstructionErrorState, ConstructionLoadingState } from "./primitives";
import { ConstructionStatusBadge } from "./ConstructionStatusBadge";

/** `"2026-08-14T01:20:00Z"` -> калиди рӯзи МАҲАЛЛӢ `"2026-08-14"`. */
export function localDayKey(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface ConstructionTimelineDay {
  key: string;
  /** ISO-и рӯйдоди АВВАЛи ҳамон рӯз — барои сарлавҳаи рӯз. */
  iso: string;
  entries: ConstructionHistoryRow[];
}

/** Рӯйдодҳоро аз рӯи рӯз гурӯҳ мекунад ва тартиби вурудро нигоҳ медорад. */
export function groupHistoryByDay(
  entries: readonly ConstructionHistoryRow[]
): ConstructionTimelineDay[] {
  const days = new Map<string, ConstructionTimelineDay>();
  const order: string[] = [];

  for (const entry of entries) {
    const key = localDayKey(entry.occurred_at) ?? "unknown";
    const existing = days.get(key);
    if (existing === undefined) {
      days.set(key, { key, iso: entry.occurred_at, entries: [entry] });
      order.push(key);
    } else {
      existing.entries.push(entry);
    }
  }

  const result: ConstructionTimelineDay[] = [];
  for (const key of order) {
    const day = days.get(key);
    if (day !== undefined) result.push(day);
  }
  return result;
}

export type ConstructionTimelineView = "timeline" | "table";

export interface ConstructionTimelineProps {
  entries: readonly ConstructionHistoryRow[];
  loading?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  onRetry?: () => void;
  /** Тугмаи «Рӯйдодҳои қаблӣ». */
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
  /** Намуди ибтидоӣ. */
  defaultView?: ConstructionTimelineView;
  /**
   * Namespace-и i18n барои кодҳои ҳолат.
   *
   * Як код (`open`, `draft`) дар вазифа ва дар нуқс маънои гуногун дорад,
   * бинобар ин саҳифа namespace-и худро медиҳад.
   */
  statusNamespace?: string;
  /** Матни номи объект (`entity_type`) — агар домен номи зеботар дошта бошад. */
  entityLabel?: (entityType: string) => string;
  style?: CSSProperties;
}

export function ConstructionTimeline({
  entries,
  loading = false,
  error = null,
  onRetry,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  emptyTitle,
  emptyHint,
  defaultView = "timeline",
  statusNamespace = "construction.status",
  entityLabel,
  style,
}: ConstructionTimelineProps) {
  const { locale, t } = useLocale();
  useConstructionSharedStyles();
  const [view, setView] = useState<ConstructionTimelineView>(defaultView);

  /**
   * Печонаи ЯГОНАИ лента.
   *
   * *** ЧАРО МИНТАҚА ДАР ҲАМА ҲОЛАТ МЕМОНАД ***
   * Агар `<section aria-label>` танҳо ҳангоми мавҷудияти рӯйдод render мешуд,
   * ҳангоми боркунӣ, хато ва рӯйхати холӣ landmark комилан нопадид мешуд —
   * маҳз дар ҳолатҳое, ки шарҳ бештар лозим аст.
   */
  const frame = (children: ReactNode, toolbar: ReactNode = null) => (
    <section
      aria-label={t("construction.timeline.title")}
      className="stack"
      style={{ gap: 12, ...style }}
    >
      {toolbar}
      {children}
    </section>
  );

  if (error !== null) {
    return frame(<ConstructionErrorState message={error} onRetry={onRetry} />);
  }

  if (loading && entries.length === 0) {
    return frame(<ConstructionLoadingState rows={4} />);
  }

  if (entries.length === 0) {
    return frame(
      <ConstructionEmptyState
        title={emptyTitle ?? t("construction.timeline.empty")}
        hint={emptyHint ?? t("construction.timeline.emptyHint")}
      />
    );
  }

  const nameOf = (entityType: string): string =>
    entityLabel ? entityLabel(entityType) : t(`construction.entity.${entityType}`);

  const toolbar = (
    <div
      className="row"
      role="group"
      aria-label={t("construction.timeline.viewSwitch")}
      style={{ gap: 8 }}
    >
      {(["timeline", "table"] as const).map((candidate) => (
        <button
          key={candidate}
          type="button"
          className="bhc-focusable"
          // `aria-pressed` — на `aria-selected`: ин тугмаи иваз аст, на tab.
          aria-pressed={view === candidate}
          onClick={() => setView(candidate)}
          style={{
            fontWeight: view === candidate ? 700 : 400,
            borderColor: view === candidate ? constructionColors.accent : undefined,
          }}
        >
          {t(`construction.timeline.view.${candidate}`)}
        </button>
      ))}
    </div>
  );

  const loadMore =
    hasMore && onLoadMore ? (
      <div className="row">
        <button type="button" className="bhc-focusable" onClick={onLoadMore} disabled={loadingMore}>
          {loadingMore
            ? t("construction.common.loadingMore")
            : t("construction.timeline.loadMore")}
        </button>
      </div>
    ) : null;

  if (view === "table") {
    return frame(
      <>
        <div className="bhc-table-wrap">
          <table className="bhc-table">
            <caption style={{ textAlign: "left", paddingBottom: 8, fontSize: 12 }}>
              {t("construction.timeline.tableCaption")}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t("construction.timeline.column.occurredAt")}</th>
                <th scope="col">{t("construction.timeline.column.entity")}</th>
                <th scope="col">{t("construction.timeline.column.fromStatus")}</th>
                <th scope="col">{t("construction.timeline.column.toStatus")}</th>
                <th scope="col">{t("construction.timeline.column.reason")}</th>
                <th scope="col">{t("construction.timeline.column.changedBy")}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.timeline.column.occurredAt")}
                    </span>
                    <time dateTime={entry.occurred_at}>
                      {formatDateTime(locale, entry.occurred_at)}
                    </time>
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.timeline.column.entity")}
                    </span>
                    {nameOf(entry.entity_type)}
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.timeline.column.fromStatus")}
                    </span>
                    {entry.from_status === "" ? (
                      <span className="muted">{t("construction.common.none")}</span>
                    ) : (
                      <ConstructionStatusBadge
                        code={entry.from_status}
                        namespace={statusNamespace}
                      />
                    )}
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.timeline.column.toStatus")}
                    </span>
                    <ConstructionStatusBadge code={entry.to_status} namespace={statusNamespace} />
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.timeline.column.reason")}
                    </span>
                    {entry.reason === "" ? (
                      <span className="muted">{t("construction.common.none")}</span>
                    ) : (
                      entry.reason
                    )}
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.timeline.column.changedBy")}
                    </span>
                    {entry.changed_by_name === ""
                      ? t("construction.timeline.actorSystem")
                      : entry.changed_by_name}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loadMore}
      </>,
      toolbar
    );
  }

  const days = groupHistoryByDay(entries);

  return frame(
    <>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 16 }}>
        {days.map((day) => (
          <li key={day.key}>
            <h3
              style={{
                margin: "0 0 8px",
                fontSize: 12,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                color: constructionColors.textMuted,
              }}
            >
              {formatDate(locale, day.iso)}
            </h3>

            <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {day.entries.map((entry) => {
                const tone = toneFromMap(CONSTRUCTION_ENTITY_TONES, entry.entity_type);
                const palette = CONSTRUCTION_TONES[tone];

                return (
                  <li
                    key={entry.id}
                    className="bhc-timeline-item"
                    data-entity={entry.entity_type}
                    style={{ display: "flex", gap: 12, alignItems: "stretch" }}
                  >
                    <div
                      aria-hidden="true"
                      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
                    >
                      <span
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 999,
                          marginTop: 5,
                          background: palette.dot,
                          flex: "0 0 auto",
                        }}
                      />
                      <span
                        className="bhc-timeline-line"
                        style={{
                          flex: 1,
                          width: 2,
                          background: constructionColors.border,
                          marginTop: 4,
                        }}
                      />
                    </div>

                    <div className="stack" style={{ gap: 4, paddingBottom: 14, minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        {entry.from_status === "" ? null : (
                          <>
                            <ConstructionStatusBadge
                              code={entry.from_status}
                              namespace={statusNamespace}
                            />
                            <span aria-hidden="true">→</span>
                          </>
                        )}
                        <ConstructionStatusBadge
                          code={entry.to_status}
                          namespace={statusNamespace}
                        />
                      </div>

                      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                        <span>{nameOf(entry.entity_type)}</span>
                        {" · "}
                        <span>
                          {entry.changed_by_name === ""
                            ? t("construction.timeline.actorSystem")
                            : entry.changed_by_name}
                        </span>
                        {" · "}
                        <time dateTime={entry.occurred_at}>
                          {formatDateTime(locale, entry.occurred_at)}
                        </time>
                      </p>

                      {entry.reason === "" ? null : (
                        <p style={{ margin: 0, fontSize: 13 }}>{entry.reason}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
      {loadMore}
    </>,
    toolbar
  );
}

export default ConstructionTimeline;
