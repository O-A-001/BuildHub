"use client";

// ТАҚВИМИ CRM — фаъолиятҳо ва намоишҳо дар як ҷадвал.
//
// ПАНҶ ҚАРОРИ АСОСӢ:
//
// 1. МИНТАҚАИ ВАҚТ АЗ ШИРКАТ (`Company.timezone`), на аз браузер. Марзи ҳар рӯз
//    маҳз дар он ҳисоб мешавад — ҳам барои шабака, ҳам барои параметрҳои
//    `scheduled_after`/`scheduled_before`-и дархост. Агар минтақаи ширкат
//    дастрас набошад (иҷозати `company.view` нест), тақвим кор мекунад, вале дар
//    сарлавҳа ОШКОРО менависад, ки минтақаи браузер гирифта шуд.
//
// 2. НАМУД ВА САНА ДАР URL. Пайванд ба ҳамкор фиристода мешавад ва тугмаи
//    «бозгашт» кор мекунад.
//
// 3. ДУ ҚАБАТ — фаъолият ва намоиш. Қабати намоишҳо танҳо он гоҳ бор мешавад,
//    ки корбар иҷозати `crm_showing.view` дошта бошад: вагарна ҳар кушоиши
//    тақвим як 403-и бефоида медод.
//
// 4. ДАР МОБИЛӢ — `agenda`. Интихоб дар JS аст, на дар CSS: шабакаи пинҳоншуда
//    ба ҳар ҳол 42 катаки фокусшавандаро дар a11y tree мемонд.
//
// 5. ҲЕҶ ҶАМЪИ САҲИФАҲО. Ҳар қабат як саҳифаи калон (200 сатр) мегирад — ин
//    ҳудуди `page_size`-и backend аст. Агар давра аз он зиёд рӯйдод дошта
//    бошад, корбар огоҳии ошкоро мебинад, на рӯйхати хомӯшона буридашуда.

import { Suspense, useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { CrmActivityListItem, CrmShowingListItem, Paginated } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  crmColors,
} from "../../../features/crm/shared/components";
import { BADGE_TONES, checkboxStyle, panelStyle } from "../../../features/crm/shared/components/styles";
import { useCrmError } from "../../../features/crm/shared/errors";
import { useCrmQuery, useCrmRealtimeEvent } from "../../../features/crm/shared/hooks";
import { CrmPermissionGuard } from "../../../features/crm/shared/stateful";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  CALENDAR_VIEW_MODES,
  calendarRange,
  dayKeyOf,
  groupEventsByDay,
  isCalendarViewMode,
  resolveSelectedDay,
  safeDayKey,
  shiftAnchor,
  toDateTimeInputValue,
  type CalendarEvent,
  type CalendarViewMode,
} from "../../../features/crm/calendar/model";
import { useCompanyTimeZone } from "../../../features/crm/calendar/useCompanyTimeZone";
import { useNarrowViewport } from "../../../features/crm/calendar/styles";
import { CalendarView } from "../../../features/crm/calendar/CalendarView";
import { ActivityCreateDialog } from "../../../features/crm/activities/ActivityDialogs";

/** Ҳадди `page_size`-и backend — ҳамон қимате, ки луғатҳо истифода мебаранд. */
const LAYER_PAGE_SIZE = 200;

const CALENDAR_DEFAULTS = {
  mode: "month",
  day: "",
  activities: "1",
  showings: "1",
};

type CalendarQuery = typeof CALENDAR_DEFAULTS;

export default function CrmCalendarRoute() {
  const { t } = useLocale();
  // `anyOf` БЕ `permission` қасдан аст: `CrmPermissionGuard` ҳарду шартро
  // ҲАМҶОЯ месанҷад (`permission` ВА `anyOf`), бинобар ин ҷуфти онҳо ба агенте,
  // ки танҳо фаъолиятҳоро мебинад, дарро мебаст. Тақвим бо ҳар ЯКЕ аз ду
  // иҷозат кушода мешавад — ҳамон қоидае, ки реестри навигатсия дорад
  // (`canSeeCrmNavItem`).
  return (
    <CrmPermissionGuard anyOf={["crm_activity.view", "crm_showing.view"]}>
      <Suspense fallback={<CrmLoadingState variant="panel" label={t("crm.common.loading")} />}>
        <CalendarPage />
      </Suspense>
    </CrmPermissionGuard>
  );
}

function CalendarPage() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const { message } = useCrmError();
  const { timeZone, source } = useCompanyTimeZone();
  const narrow = useNarrowViewport();

  const [query, setQuery] = useQueryState<CalendarQuery>(CALENDAR_DEFAULTS);

  const requestedMode: CalendarViewMode = isCalendarViewMode(query.mode) ? query.mode : "month";
  // Дар экрани танг шабака маъно надорад — намуд ба `agenda` мегузарад, вале
  // интихоби корбар дар URL ДАСТ НАМЕХӮРАД: дар экрани васеъ он бармегардад.
  const mode: CalendarViewMode = narrow && requestedMode !== "day" ? "agenda" : requestedMode;

  const todayKey = dayKeyOf(new Date(), timeZone);
  const anchor = safeDayKey(query.day, timeZone);

  const canSeeActivities = hasPermission("crm_activity.view");
  const canSeeShowings = hasPermission("crm_showing.view");
  const showActivities = canSeeActivities && query.activities !== "0";
  const showShowings = canSeeShowings && query.showings !== "0";

  const range = useMemo(
    () => calendarRange(mode, anchor, timeZone),
    [mode, anchor, timeZone]
  );

  const activities = useCrmQuery<Paginated<CrmActivityListItem>>(
    (signal) => {
      void signal;
      return client.crm.activities.list({
        scheduled_after: range.fromIso,
        scheduled_before: range.toIso,
        ordering: "scheduled_start",
        page_size: LAYER_PAGE_SIZE,
      });
    },
    { enabled: showActivities, deps: [range.fromIso, range.toIso], keepPreviousData: true }
  );

  const showings = useCrmQuery<Paginated<CrmShowingListItem>>(
    (signal) => {
      void signal;
      return client.crm.showings.list({
        scheduled_after: range.fromIso,
        scheduled_before: range.toIso,
        ordering: "scheduled_start",
        page_size: LAYER_PAGE_SIZE,
      });
    },
    { enabled: showShowings, deps: [range.fromIso, range.toIso], keepPreviousData: true }
  );

  const reloadAll = useCallback(() => {
    activities.reload();
    showings.reload();
  }, [activities, showings]);

  useCrmRealtimeEvent("activity.", reloadAll);
  useCrmRealtimeEvent("showing.", reloadAll);

  const events = useMemo<CalendarEvent[]>(() => {
    const rows: CalendarEvent[] = [];
    if (showActivities) {
      for (const row of activities.data?.results ?? []) {
        if (row.scheduled_start === null) continue;
        rows.push({
          id: `activity-${row.id}`,
          kind: "activity",
          title: row.subject === "" ? t("crm.activities.untitled") : row.subject,
          statusCode: row.status,
          startIso: row.scheduled_start,
          endIso: row.scheduled_end,
          href: `/crm/activities/${row.id}`,
          subtitle: row.contact_name === "" ? row.assigned_to_name : row.contact_name,
          overdue: row.is_overdue,
        });
      }
    }
    if (showShowings) {
      for (const row of showings.data?.results ?? []) {
        rows.push({
          id: `showing-${row.id}`,
          kind: "showing",
          title:
            row.unit_number === ""
              ? t("crm.showings.untitled")
              : `${t("crm.showings.field.unit")} ${row.unit_number}`,
          statusCode: row.status,
          startIso: row.scheduled_start,
          endIso: row.scheduled_end,
          href: `/crm/showings/${row.id}`,
          subtitle: row.contact_name,
          overdue: false,
        });
      }
    }
    return rows;
  }, [activities.data, showings.data, showActivities, showShowings, t]);

  const days = useMemo(
    () => groupEventsByDay(events, range.days, timeZone),
    [events, range.days, timeZone]
  );

  // Рӯзи интихобшуда СОХТА мешавад, на нигоҳ дошта: он ҳамеша бояд ЯКЕ аз
  // рӯзҳои шабакаи ҷорӣ бошад. Дар `state` танҳо интихоби ОШКОРОи корбар
  // мемонад (клик ё тирча) — ва ҳамин ки шабака иваз шуд (намуд/лангар), он
  // худ аз худ ба рӯзи дурусти шабака бармегардад. Пештар ин ҷо
  // `useState(todayKey)` буд ва тақвими лангараш дур аз имрӯз бе ҳеҷ катаки
  // фокусшаванда мемонд — навигатсияи клавиатура тамоман кор намекард.
  const [chosen, setChosen] = useState<string | null>(null);
  const [createDay, setCreateDay] = useState<string | null>(null);

  const selected = useMemo(
    () => resolveSelectedDay(range.days, chosen, query.day, todayKey),
    [range.days, chosen, query.day, todayKey]
  );

  // Интихоби берун аз шабака РАД мешавад: тирча дар марзи шабака набояд
  // фокусро ба ҳеҷ ҷо барад.
  const selectDay = useCallback(
    (day: string) => {
      if (!range.days.includes(day)) return;
      setChosen(day);
    },
    [range.days]
  );

  const loading = (showActivities && activities.loading) || (showShowings && showings.loading);
  const error = activities.error ?? showings.error ?? null;

  const truncated =
    (activities.data !== null && activities.data.count > LAYER_PAGE_SIZE) ||
    (showings.data !== null && showings.data.count > LAYER_PAGE_SIZE);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.activities.calendar.title")}
        subtitle={t("crm.activities.calendar.subtitle")}
        meta={
          <>
            <span>
              {source === "company"
                ? t("crm.activities.calendar.timezoneCompany")
                : t("crm.activities.calendar.timezoneBrowser")}
              : {timeZone}
            </span>
            <span>{t("crm.activities.calendar.timezoneHint")}</span>
          </>
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <div className="row" style={{ gap: 8, justifyContent: "space-between" }}>
          <div className="row" role="group" aria-label={t("crm.activities.calendar.period")} style={{ gap: 6 }}>
            <button
              type="button"
              className="crm-focusable"
              onClick={() => {
                // Интихоби кӯҳна пок мешавад: пас аз қадам рӯзи интихобшуда
                // бояд ЛАНГАРи нав бошад, на рӯзи тасодуфии шабакаи гузашта.
                setChosen(null);
                setQuery({ day: shiftAnchor(mode, anchor, -1) });
              }}
            >
              {t("crm.activities.calendar.previous")}
            </button>
            <button
              type="button"
              className="crm-focusable"
              onClick={() => {
                setChosen(null);
                setQuery({ day: todayKey });
              }}
            >
              {t("crm.activities.calendar.today")}
            </button>
            <button
              type="button"
              className="crm-focusable"
              onClick={() => {
                setChosen(null);
                setQuery({ day: shiftAnchor(mode, anchor, 1) });
              }}
            >
              {t("crm.activities.calendar.next")}
            </button>
          </div>

          <div
            className="row"
            role="group"
            aria-label={t("crm.activities.calendar.view.label")}
            style={{ gap: 6 }}
          >
            {CALENDAR_VIEW_MODES.map((item) => (
              <button
                key={item}
                type="button"
                className="crm-focusable"
                aria-pressed={mode === item}
                onClick={() => setQuery({ mode: item })}
                style={{
                  fontWeight: mode === item ? 700 : 400,
                  background: mode === item ? crmColors.surfaceMuted : undefined,
                }}
              >
                {t(`crm.activities.calendar.view.${item}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="row" style={{ gap: 16, alignItems: "center" }}>
          <span style={{ fontSize: 12, color: crmColors.textMuted }}>
            {t("crm.activities.calendar.legend")}
          </span>
          <LegendItem
            tone={BADGE_TONES.warning.dot}
            label={t("crm.activities.calendar.legend.activity")}
          />
          <LegendItem
            tone={BADGE_TONES.info.dot}
            label={t("crm.activities.calendar.legend.showing")}
          />

          <label className="row" style={{ gap: 6, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              style={checkboxStyle}
              checked={showActivities}
              disabled={!canSeeActivities}
              onChange={(event) => setQuery({ activities: event.target.checked ? "1" : "0" })}
            />
            <span>{t("crm.activities.calendar.showActivities")}</span>
          </label>

          <label className="row" style={{ gap: 6, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              style={checkboxStyle}
              checked={showShowings}
              disabled={!canSeeShowings}
              onChange={(event) => setQuery({ showings: event.target.checked ? "1" : "0" })}
            />
            <span>{t("crm.activities.calendar.showShowings")}</span>
          </label>
        </div>

        {canSeeShowings ? null : (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.activities.calendar.noAccessShowings")}
          </p>
        )}

        {truncated ? (
          <p role="status" style={{ margin: 0, fontSize: 12, color: crmColors.danger }}>
            {t("crm.activities.calendar.tooMany")}
          </p>
        ) : null}

        <span role="status" aria-live="polite" style={{ fontSize: 12, color: crmColors.textMuted }}>
          {loading ? t("crm.common.loading") : ""}
        </span>

        {error !== null && error !== undefined ? (
          <CrmErrorState compact message={message(error)} onRetry={reloadAll} />
        ) : null}

        <CalendarView
          mode={mode}
          anchor={anchor}
          days={days}
          timeZone={timeZone}
          todayKey={todayKey}
          selected={selected}
          onSelect={selectDay}
          onOpenDay={(day) => {
            setChosen(day);
            setQuery({ mode: "day", day });
          }}
          onCreateAt={hasPermission("crm_activity.create") ? (day) => setCreateDay(day) : null}
        />
      </section>

      {/*
        Сохтан аз SLOT: рӯзи интихобшуда + соати 09:00. Табдил дар `UTC` иҷро
        мешавад қасдан — натиҷа қимати «соати девор» аст (`YYYY-MM-DDT09:00`), ва
        худи диалог онро дар минтақаи ШИРКАТ ба лаҳза табдил медиҳад. Агар ин ҷо
        минтақаи ширкат медодем, табдил ДУ бор татбиқ мешуд.
      */}
      <ActivityCreateDialog
        open={createDay !== null}
        timeZone={timeZone}
        initialStart={
          createDay === null ? "" : toDateTimeInputValue(`${createDay}T09:00:00Z`, "UTC")
        }
        onDone={() => {
          setCreateDay(null);
          reloadAll();
        }}
        onStale={reloadAll}
        onClose={() => setCreateDay(null)}
      />
    </div>
  );
}

function LegendItem({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="row" style={{ gap: 6, alignItems: "center", fontSize: 12 }}>
      <span
        aria-hidden="true"
        style={{ width: 10, height: 10, borderRadius: 3, background: tone, display: "inline-block" }}
      />
      <span>{label}</span>
    </span>
  );
}
