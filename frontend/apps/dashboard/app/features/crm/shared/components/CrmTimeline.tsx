"use client";

// Лентаи ягонаи рӯйдодҳо (`GET /crm/timeline/`).
//
// МАТНИ САРЛАВҲАИ РӮЙДОД се зина дорад ва тартиб муҳим аст:
//   1. тарҷумаи мо аз рӯи `event_type` (`crm.timeline.event.<type>`);
//   2. `summary`-и сервер — вақте backend навъи НАВ илова кард ва луғати мо
//      ҳанӯз онро надорад;
//   3. `crm.timeline.unknownEvent` — вақте ҳатто `summary` холист.
// Бо ҳамин занҷир рӯйдоди нав ҳеҷ гоҳ ҳамчун сатри холӣ ё калиди хом
// (`crm.timeline.event.showing.completed`) намоён намешавад.
//
// ГУРӮҲБАНДӢ аз рӯи РӮЗИ МАҲАЛЛӢ меравад (ниг. `localDayKey`), на аз рӯи UTC:
// рӯйдоди соати 01:00-и Душанбе ба «дирӯз» намеафтад.

import type { CSSProperties, ReactNode } from "react";
import { DEFAULT_LOCALE, formatDate, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { TimelineEvent, TimelineSubject } from "@buildhub/types";
import Link from "next/link";
import { useLocale } from "../../../../locale";
import { CrmDateTime, localDayKey, localDayOffset } from "./CrmDateTime";
import { CrmEmptyState } from "./CrmEmptyState";
import { CrmErrorState } from "./CrmErrorState";
import { CrmLoadingState } from "./CrmLoadingState";
import { BADGE_TONES, SUBJECT_TONES, crmColors, toneFromMap, useCrmSharedStyles } from "./styles";

interface TimelineDay {
  key: string;
  iso: string;
  events: TimelineEvent[];
}

/** Рӯйдодҳоро аз рӯи рӯз гурӯҳ мекунад ва тартиби вурудро нигоҳ медорад. */
export function groupEventsByDay(events: readonly TimelineEvent[]): TimelineDay[] {
  const days = new Map<string, TimelineDay>();
  const order: string[] = [];

  for (const event of events) {
    const key = localDayKey(event.occurred_at) ?? "unknown";
    const existing = days.get(key);
    if (existing === undefined) {
      days.set(key, { key, iso: event.occurred_at, events: [event] });
      order.push(key);
    } else {
      existing.events.push(event);
    }
  }

  const result: TimelineDay[] = [];
  for (const key of order) {
    const day = days.get(key);
    if (day !== undefined) result.push(day);
  }
  return result;
}

/** Сарлавҳаи рӯйдод бо занҷири фолбэк (тарҷума -> `summary` -> «номаълум»). */
export function timelineEventTitle(locale: Locale, event: TimelineEvent, fallback: string): string {
  const key = `crm.timeline.event.${event.event_type}`;
  if (hasTranslation(locale, key) || hasTranslation(DEFAULT_LOCALE, key)) {
    return translate(locale, key);
  }
  return event.summary.trim() === "" ? fallback : event.summary;
}

export interface CrmTimelineProps {
  events: readonly TimelineEvent[];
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
  /** Истинод ба объекти рӯйдод; `null` = бе истинод. */
  subjectHref?: (subject: TimelineSubject) => string | null;
  /** Вақти «ҳозира» — барои тести детерминистӣ. */
  now?: Date | number;
  style?: CSSProperties;
}

export function CrmTimeline({
  events,
  loading = false,
  error = null,
  onRetry,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  emptyTitle,
  emptyHint,
  subjectHref,
  now,
  style,
}: CrmTimelineProps) {
  const { locale, t } = useLocale();
  useCrmSharedStyles();

  /**
   * Печонаи ЯГОНАИ лента.
   *
   * *** ЧАРО МИНТАҚА ДАР ҲАМА ҲОЛАТ МЕМОНАД ***
   * Пештар `<section aria-label>` танҳо он гоҳ render мешуд, ки рӯйдод ҲАСТ:
   * ҳангоми боркунӣ, хато ва рӯйхати холӣ landmark комилан нопадид мешуд.
   * Барои корбари screen reader ин маънои онро дошт, ки «Таърихи муошират» аз
   * рӯйхати минтақаҳо мепарид ва ба он гузашта намешуд — маҳз дар ҳамон
   * ҳолатҳое, ки шарҳ бештар лозим аст («ҳанӯз рӯйдод нест», «бор нашуд»).
   * Акнун landmark устувор аст ва танҳо МАЗМУНИ он иваз мешавад.
   */
  const frame = (children: ReactNode) => (
    <section aria-label={t("crm.timeline.title")} className="stack" style={{ gap: 16, ...style }}>
      {children}
    </section>
  );

  if (error !== null) {
    return frame(<CrmErrorState message={error} onRetry={onRetry} />);
  }

  if (loading && events.length === 0) {
    return frame(<CrmLoadingState rows={4} />);
  }

  if (events.length === 0) {
    return frame(
      <CrmEmptyState
        title={emptyTitle ?? t("crm.timeline.empty")}
        hint={emptyHint ?? t("crm.timeline.emptyHint")}
      />
    );
  }

  const days = groupEventsByDay(events);

  const dayHeading = (iso: string): string => {
    const offset = localDayOffset(iso, now ?? Date.now());
    if (offset === 0) return t("crm.common.today");
    if (offset === -1) return t("crm.common.yesterday");
    return formatDate(locale, iso);
  };

  return frame(
    <>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 18 }}>
        {days.map((day) => (
          <li
            key={day.key}
            className="crm-timeline-day"
            // Рӯзи ҶОРӢ аломати норинҷӣ мегирад (ниг. CSS-и муштарак): «ҳозир»
            // дар лента як нуқтаи ягона аст. Матни «Имрӯз» ҳамроҳ меояд — ранг
            // ягона ҳомили маъно нест.
            data-today={localDayOffset(day.iso, now ?? Date.now()) === 0 ? "true" : undefined}
          >
            <h3
              style={{
                margin: "0 0 10px",
                fontSize: 11,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: crmColors.textMuted,
              }}
            >
              {dayHeading(day.iso)}
            </h3>

            <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {day.events.map((event, index) => {
                const tone = toneFromMap(SUBJECT_TONES, event.subject.type);
                const palette = BADGE_TONES[tone];
                const title = timelineEventTitle(locale, event, t("crm.timeline.unknownEvent"));
                const subjectLabel = t(`crm.timeline.subject.${event.subject.type}`);
                const href = subjectHref ? subjectHref(event.subject) : null;
                const showSummary = event.summary.trim() !== "" && event.summary !== title;

                return (
                  <li
                    key={`${event.event_type}-${event.occurred_at}-${event.subject.id}-${index}`}
                    className="crm-timeline-item"
                    style={{ display: "flex", gap: 12, alignItems: "stretch" }}
                  >
                    <div
                      aria-hidden="true"
                      style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 12 }}
                    >
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 999,
                          marginTop: 5,
                          background: palette.dot,
                          boxShadow: `0 0 0 2px ${crmColors.surface}`,
                          flex: "0 0 auto",
                        }}
                      />
                      {/* Хати графитӣ — як хати борики дақиқ, на хати хираи ороишӣ. */}
                      <span
                        className="crm-timeline-line"
                        style={{ flex: 1, width: 1, background: crmColors.textStrong, marginTop: 4 }}
                      />
                    </div>

                    <div className="stack" style={{ gap: 2, paddingBottom: 16, minWidth: 0 }}>
                      <p style={{ margin: 0, fontWeight: 600, color: crmColors.text }}>
                        {href ? (
                          <Link href={href} className="crm-focusable" style={{ color: crmColors.text }}>
                            {title}
                          </Link>
                        ) : (
                          title
                        )}
                      </p>
                      <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
                        <span>{subjectLabel}</span>
                        {" · "}
                        <span>{event.actor?.display_name ?? t("crm.timeline.actorSystem")}</span>
                        {" · "}
                        <CrmDateTime value={event.occurred_at} mode="relative" now={now} />
                      </p>
                      {showSummary ? (
                        <p style={{ margin: 0, fontSize: 13, color: crmColors.textStrong }}>{event.summary}</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>

      {hasMore && onLoadMore ? (
        <div className="row">
          <button
            type="button"
            className="bh-btn crm-focusable"
            data-variant="secondary"
            data-size="sm"
            onClick={onLoadMore}
            disabled={loadingMore}
            aria-busy={loadingMore || undefined}
          >
            {loadingMore ? t("crm.common.loadingMore") : t("crm.timeline.loadMore")}
          </button>
        </div>
      ) : null}
    </>
  );
}

export default CrmTimeline;
