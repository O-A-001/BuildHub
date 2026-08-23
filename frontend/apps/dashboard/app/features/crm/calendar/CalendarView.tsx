"use client";

// Намоиши тақвим: шабакаи моҳ/ҳафта, рӯзи ягона ва рӯйхати `agenda`.
//
// СЕ ҚАРОРИ АСОСӢ:
//
// 1. РАНГ АЗ ТОКЕН, НА АЗ BACKEND. Фарқи визуалии фаъолият ва намоиш аз рӯи
//    `kind` муайян мешавад ва аз `BADGE_TONES`-и муштарак гирифта мешавад.
//    Ҳеҷ ранг аз коди ҳолати сервер ҳисоб намешавад — вагарна коди нав ранги
//    тасодуфӣ мегирифт. Барои корбари норасоии биноӣ ранг ЯГОНА аломат нест:
//    ҳар чип нишонаи матнии навъ низ дорад (`aria-label`).
//
// 2. ИДОРА БО КЛАВИАТУРА — `role="grid"` бо roving tabindex: дар шабака танҳо
//    ЯК катак `tabIndex=0` дорад, тирчаҳо фокусро мебаранд, `Enter` рӯзро
//    мекушояд. Ин талаботи расмии намунаи Grid аст: 42 tab stop дар як моҳ
//    навигатсияро бемаъно мекард.
//
// 3. ҲАМДИГАРПӮШӢ АЛОМАТИ АЛОҲИДА ДОРАД. Он дар `model.groupEventsByDay` ҳисоб
//    мешавад (функсияи соф) ва ин ҷо танҳо нишон дода мешавад.

import { useCallback, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { IconWarning } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { BADGE_TONES, crmColors, srOnly } from "../shared/components/styles";
import { formatDate } from "../shared/format";
import type { BadgeTone } from "../shared/components/styles";
import {
  addDays,
  isSameMonth,
  weekdayOf,
  type CalendarDay,
  type CalendarDayEvent,
  type CalendarDayKey,
  type CalendarEventKind,
  type CalendarViewMode,
} from "./model";
import { useCalendarStyles } from "./styles";
import { ZonedDateTime } from "./ZonedDateTime";

/** Оҳанги ҳар навъи рӯйдод — ФАРҚИ ВИЗУАЛИИ фаъолият ва намоиш. */
const KIND_TONES: Readonly<Record<CalendarEventKind, BadgeTone>> = {
  activity: "warning",
  showing: "info",
};

export interface CalendarViewProps {
  mode: CalendarViewMode;
  /** Рӯзи ЛАНГАР — намуд аз он ҳисоб мешавад. */
  anchor: CalendarDayKey;
  days: readonly CalendarDay[];
  timeZone: string;
  /** Калиди рӯзи имрӯза дар минтақаи ширкат. */
  todayKey: CalendarDayKey;
  /** Рӯзи интихобшуда (фокус ва тобиши визуалӣ). */
  selected: CalendarDayKey;
  onSelect: (day: CalendarDayKey) => void;
  /** Кушодани рӯз — гузариш ба намуди `day`. */
  onOpenDay: (day: CalendarDayKey) => void;
  /** Сохтани фаъолият аз slot; `null` = иҷозат нест. */
  onCreateAt: ((day: CalendarDayKey) => void) | null;
}

export function CalendarView(props: CalendarViewProps) {
  if (props.mode === "month" || props.mode === "week") return <CalendarGrid {...props} />;
  return <CalendarAgenda {...props} />;
}

// --- шабака (моҳ ва ҳафта) ---------------------------------------------------

function CalendarGrid({
  mode,
  anchor,
  days,
  timeZone,
  todayKey,
  selected,
  onSelect,
  onOpenDay,
  onCreateAt,
}: CalendarViewProps) {
  const { locale, t } = useLocale();
  useCalendarStyles();

  const cellRefs = useRef(new Map<CalendarDayKey, HTMLButtonElement>());
  const pendingFocus = useRef<CalendarDayKey | null>(null);

  // Фокус баъди render гузошта мешавад: то ин дам катаки нав ҳанӯз дар DOM нест.
  useEffect(() => {
    const key = pendingFocus.current;
    if (key === null) return;
    pendingFocus.current = null;
    cellRefs.current.get(key)?.focus();
  });

  const move = useCallback(
    (from: CalendarDayKey, amount: number) => {
      const next = addDays(from, amount);
      pendingFocus.current = next;
      onSelect(next);
    },
    [onSelect]
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, key: CalendarDayKey) => {
      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          move(key, -1);
          return;
        case "ArrowRight":
          event.preventDefault();
          move(key, 1);
          return;
        case "ArrowUp":
          event.preventDefault();
          move(key, -7);
          return;
        case "ArrowDown":
          event.preventDefault();
          move(key, 7);
          return;
        case "Home":
          // Ба оғози ҳафта (душанбе) — ҳамон қоидаи `startOfWeek`-и модел.
          event.preventDefault();
          move(key, -((weekdayOf(key) + 6) % 7));
          return;
        case "End":
          event.preventDefault();
          move(key, 6 - ((weekdayOf(key) + 6) % 7));
          return;
        case "PageUp":
          event.preventDefault();
          move(key, -28);
          return;
        case "PageDown":
          event.preventDefault();
          move(key, 28);
          return;
        case "Enter":
        case " ":
          event.preventDefault();
          onOpenDay(key);
          return;
        default:
      }
    },
    [move, onOpenDay]
  );

  const weeks = useMemo(() => chunk(days, 7), [days]);
  const weekdayNames = useMemo(() => weekdayLabels(days, locale, timeZone), [days, locale, timeZone]);

  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("crm.activities.calendar.keyboardHint")}
      </p>

      <div
        role="grid"
        aria-label={t("crm.activities.calendar.grid")}
        aria-readonly="true"
        className="crm-cal-grid"
      >
        <div role="row" className="crm-cal-head">
          {weekdayNames.map((name, index) => (
            <div
              key={`${name}-${index}`}
              role="columnheader"
              style={{ fontSize: 12, fontWeight: 600, color: crmColors.textMuted, padding: "0 6px" }}
            >
              {name}
            </div>
          ))}
        </div>

        {weeks.map((week) => (
          <div role="row" key={week[0]?.key ?? "week"} className="crm-cal-week">
            {week.map((day) => (
              <div role="gridcell" key={day.key} style={{ minWidth: 0 }}>
                <button
                  type="button"
                  ref={(node) => {
                    if (node === null) cellRefs.current.delete(day.key);
                    else cellRefs.current.set(day.key, node);
                  }}
                  className="crm-cal-day"
                  // `aria-selected` дар `role="button"` дастгирӣ намешавад —
                  // screen reader онро НАДИДА мегирад, яъне корбари нобино
                  // намедонад, кадом рӯз интихоб шудааст. Дар тугмаи
                  // дуҳолата `aria-pressed` шакли дурустест.
                  aria-pressed={day.key === selected}
                  aria-label={`${dayNumberOf(day.key)} ${formatDate(`${day.key}T12:00:00Z`, locale, { timeZone: "UTC" })}`}
                  data-today={day.key === todayKey ? "true" : "false"}
                  data-outside={mode === "month" && !isSameMonth(day.key, anchor) ? "true" : "false"}
                  tabIndex={day.key === selected ? 0 : -1}
                  onFocus={() => onSelect(day.key)}
                  onClick={() => onOpenDay(day.key)}
                  onKeyDown={(event) => onKeyDown(event, day.key)}
                >
                  <span className="row" style={{ justifyContent: "space-between", gap: 4 }}>
                    <span className="crm-cal-daynum" style={{ fontWeight: 600, fontSize: 13 }}>
                      {dayNumberOf(day.key)}
                    </span>
                    {day.events.length > 0 ? (
                      <span className="muted" style={{ fontSize: 11 }}>
                        {day.events.length}
                      </span>
                    ) : null}
                  </span>

                  {day.events.slice(0, mode === "month" ? 3 : 8).map((event) => (
                    <span
                      key={event.id}
                      className="crm-cal-chip"
                      style={chipStyle(event)}
                      title={event.title}
                    >
                      {event.overlapping ? <IconWarning size={12} /> : null}
                      {event.title}
                    </span>
                  ))}

                  {mode === "month" && day.events.length > 3 ? (
                    <span className="muted" style={{ fontSize: 11 }}>
                      +{day.events.length - 3}
                    </span>
                  ) : null}
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>

      <CalendarDayPanel
        day={days.find((item) => item.key === selected) ?? null}
        timeZone={timeZone}
        onCreateAt={onCreateAt}
      />
    </div>
  );
}

// --- рӯйхат (`agenda` ва рӯзи ягона) ----------------------------------------

function CalendarAgenda({ days, timeZone, todayKey, onCreateAt }: CalendarViewProps) {
  const { locale, t } = useLocale();
  const visible = days.filter((day) => day.events.length > 0);

  if (visible.length === 0) {
    return (
      <div className="stack" style={{ gap: 8 }}>
        <p style={{ margin: 0, fontWeight: 600 }}>{t("crm.activities.calendar.empty")}</p>
        <p className="muted" style={{ margin: 0 }}>
          {t("crm.activities.calendar.emptyHint")}
        </p>
        {onCreateAt === null ? null : (
          <div>
            <button type="button" className="crm-focusable" onClick={() => onCreateAt(todayKey)}>
              {t("crm.activities.calendar.createHere")}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 14 }}>
      {visible.map((day) => (
        <li key={day.key}>
          <h3
            style={{
              margin: "0 0 6px",
              fontSize: 12,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              color: crmColors.textMuted,
            }}
          >
            {formatDate(`${day.key}T12:00:00Z`, locale, { timeZone: "UTC" })}
          </h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
            {day.events.map((event) => (
              <li key={event.id}>
                <EventRow event={event} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/** Рӯйхати рӯйдодҳои рӯзи ИНТИХОБШУДА дар зери шабака. */
function CalendarDayPanel({
  day,
  timeZone,
  onCreateAt,
}: {
  day: CalendarDay | null;
  timeZone: string;
  onCreateAt: ((day: CalendarDayKey) => void) | null;
}) {
  const { locale, t } = useLocale();
  if (day === null) return null;

  return (
    <section className="stack" style={{ gap: 8 }} aria-live="polite">
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 14 }}>
          {t("crm.activities.calendar.dayEvents")}:{" "}
          {formatDate(`${day.key}T12:00:00Z`, locale, { timeZone: "UTC" })}
        </h3>
        {onCreateAt === null ? null : (
          <button type="button" className="crm-focusable" onClick={() => onCreateAt(day.key)}>
            {t("crm.activities.calendar.createHere")}
          </button>
        )}
      </div>

      {day.events.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          {t("crm.activities.calendar.empty")}
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
          {day.events.map((event) => (
            <li key={event.id}>
              <EventRow event={event} timeZone={timeZone} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Як сатри рӯйдод — истинод ба саҳифаи объект. */
function EventRow({ event, timeZone }: { event: CalendarDayEvent; timeZone: string }) {
  const { t } = useLocale();
  const kindLabel = t(
    event.kind === "activity"
      ? "crm.activities.calendar.legend.activity"
      : "crm.activities.calendar.legend.showing"
  );

  return (
    <Link
      href={event.href}
      className="crm-focusable"
      style={{
        display: "block",
        border: `1px solid ${BADGE_TONES[KIND_TONES[event.kind]].border}`,
        borderLeft: `4px solid ${BADGE_TONES[KIND_TONES[event.kind]].dot}`,
        borderRadius: 8,
        padding: "6px 10px",
        background: crmColors.surface,
        color: crmColors.text,
      }}
    >
      <span className="row" style={{ gap: 8, justifyContent: "space-between" }}>
        <span style={{ fontWeight: 600, minWidth: 0, overflowWrap: "anywhere" }}>
          {event.title}
        </span>
        <ZonedDateTime
          value={event.startIso}
          to={event.endIso}
          timeZone={timeZone}
          mode="time"
          tone={event.overdue ? "danger" : "muted"}
        />
      </span>
      <span className="row" style={{ gap: 8, fontSize: 12, color: crmColors.textMuted }}>
        <span>{kindLabel}</span>
        {event.subtitle === "" ? null : <span>{event.subtitle}</span>}
        {event.overlapping ? (
          <span style={{ color: crmColors.danger }}>{t("crm.activities.calendar.overlap")}</span>
        ) : null}
        {event.overdue ? (
          <span style={{ color: crmColors.danger }}>{t("crm.activities.badge.overdue")}</span>
        ) : null}
      </span>
      <span style={srOnly}>{kindLabel}</span>
    </Link>
  );
}

// --- ёрдамчиён ---------------------------------------------------------------

/**
 * Услуби чипи рӯйдод — ранг ТАНҲО аз токен.
 *
 * Ҳамдигарпӯшӣ ҳошияи сурх мегирад: он ҳолати ДИГАР аст, на навъи дигар, ва
 * барои ҳамин ранги худи чип бетағйир мемонад.
 */
function chipStyle(event: CalendarDayEvent): React.CSSProperties {
  const tone = BADGE_TONES[KIND_TONES[event.kind]];
  return {
    background: tone.background,
    color: tone.color,
    border: `1px solid ${event.overlapping ? crmColors.danger : tone.border}`,
  };
}

function chunk<T>(rows: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    result.push(rows.slice(index, index + size));
  }
  return result;
}

function dayNumberOf(key: CalendarDayKey): string {
  const day = key.slice(8, 10);
  return day.startsWith("0") ? day.slice(1) : day;
}

/**
 * Номи рӯзҳои ҳафта аз ҳамон рӯзҳои шабака.
 *
 * Номҳо ҲЕҶ ГОҲ сахткод намешаванд: `Intl` онҳоро аз забони корбар мегирад. Аз
 * ҳамин сабаб рӯзи оғози ҳафта низ худ аз худ дуруст мемонад — сарлавҳа маҳз аз
 * ҳафт рӯзи АВВАЛИ шабака сохта мешавад.
 *
 * Сана дар нимирӯзи UTC гирифта мешавад, то табдили минтақа рӯзро наҷаҳонад.
 */
function weekdayLabels(
  days: readonly CalendarDay[],
  locale: Parameters<typeof formatDate>[1],
  timeZone: string
): string[] {
  void timeZone;
  const formatter = new Intl.DateTimeFormat(intlTag(locale), {
    weekday: "short",
    timeZone: "UTC",
  });
  return days.slice(0, 7).map((day) => formatter.format(new Date(`${day.key}T12:00:00Z`)));
}

/** Забони ICU — ҳамон харитаи `shared/format`. */
function intlTag(locale: Parameters<typeof formatDate>[1]): string {
  return locale === "en" ? "en-US" : "ru-RU";
}
