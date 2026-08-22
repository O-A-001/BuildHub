"use client";

// Тақвими ҳозирӣ (Phase 8.5) — намоиши моҳонаи сабтҳо.
//
// API-и сабтҳо танҳо филтри санаи ДАҚИҚ дорад, бинобар ин саҳифа як саҳифаи
// калони сабтҳои охиринро мегирад (то 200) ва онҳоро аз рӯи санаи моҳи
// интихобшуда МАҲАЛЛӢ гурӯҳбандӣ мекунад — ҳеҷ ҳисоби нав, танҳо ҷамъбасти
// намоиш.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { AttendanceRecord, Paginated } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforcePageHeader,
  WorkforceStatusBadge,
  controlStyle,
  isForbiddenError,
  panelStyle,
  useWorkforceError,
  useWorkforceQuery,
  workforceColors,
  workforceOperationsRoutes,
} from "../../../../features/workforce/operations";

const INTL_LOCALES: Record<string, string> = { tg: "tg-TJ", ru: "ru-RU", en: "en-GB" };

/** "YYYY-MM" барои муқоисаи моҳ. */
function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function CalendarContent() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useWorkforceError();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [worker, setWorker] = useState("");
  const [project, setProject] = useState("");

  const records = useWorkforceQuery<Paginated<AttendanceRecord>>(
    () =>
      client.workforce.attendanceRecords.list({
        page_size: 200,
        ordering: "-date",
        ...(worker === "" ? {} : { worker }),
        ...(project === "" ? {} : { project }),
      }),
    { deps: [worker, project], keepPreviousData: true }
  );

  const { data: recordsData } = records;
  const rows = useMemo(() => recordsData?.results ?? [], [recordsData]);
  const currentKey = monthKey(year, month);

  /** Сабтҳои моҳи намоён аз рӯи рӯз. */
  const byDay = useMemo(() => {
    const map = new Map<number, AttendanceRecord[]>();
    for (const row of rows) {
      if (!row.date.startsWith(currentKey)) continue;
      const day = Number(row.date.slice(8, 10));
      const bucket = map.get(day) ?? [];
      bucket.push(row);
      map.set(day, bucket);
    }
    return map;
  }, [rows, currentKey]);

  const intlLocale = INTL_LOCALES[locale] ?? "en-GB";
  const monthLabel = new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));

  // Ҳафта аз душанбе сар мешавад (конвенсияи маҳаллӣ).
  const weekdayLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(intlLocale, { weekday: "short" });
    // 2026-01-05 душанбе аст.
    return Array.from({ length: 7 }, (_unused, index) =>
      formatter.format(new Date(2026, 0, 5 + index))
    );
  }, [intlLocale]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // 0 = душанбе

  const previousMonth = () => {
    if (month === 0) {
      setYear(year - 1);
      setMonth(11);
    } else {
      setMonth(month - 1);
    }
  };
  const nextMonth = () => {
    if (month === 11) {
      setYear(year + 1);
      setMonth(0);
    } else {
      setMonth(month + 1);
    }
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.attendance.calendar")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          {
            label: t("workforce.common.nav.attendance"),
            href: workforceOperationsRoutes.attendance,
          },
          { label: t("workforce.attendance.calendar") },
        ]}
        backHref={workforceOperationsRoutes.attendance}
        backLabel={t("workforce.attendance.title")}
      />

      <div className="bhwo-grid-3">
        <WorkforceField label={t("workforce.common.field.worker")} htmlFor="calendar-worker">
          {({ describedBy, invalid }) => (
            <input
              id="calendar-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={worker}
              onChange={(event) => setWorker(event.target.value)}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.project")} htmlFor="calendar-project">
          {({ describedBy, invalid }) => (
            <input
              id="calendar-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={project}
              onChange={(event) => setProject(event.target.value)}
            />
          )}
        </WorkforceField>
      </div>

      <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="bhwo-focusable" onClick={previousMonth}>
          {t("workforce.common.previous")}
        </button>
        <span style={{ fontWeight: 700, fontSize: 16 }} aria-live="polite">
          {monthLabel}
        </span>
        <button type="button" className="bhwo-focusable" onClick={nextMonth}>
          {t("workforce.common.next")}
        </button>
      </div>

      {records.loading && rows.length === 0 ? (
        <WorkforceLoadingState variant="panel" rows={4} />
      ) : records.error !== null ? (
        <WorkforceErrorState
          variant={isForbiddenError(records.error) ? "forbidden" : "error"}
          message={errors.message(records.error)}
          requestId={errors.requestId(records.error)}
          requiredPermission={errors.requiredPermission(records.error)}
          onRetry={isForbiddenError(records.error) ? undefined : records.reload}
        />
      ) : (
        <div className="bhwo-calendar" role="grid" aria-label={monthLabel}>
          {weekdayLabels.map((label) => (
            <div
              key={label}
              role="columnheader"
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: workforceColors.textMuted,
                textAlign: "center",
                padding: 4,
              }}
            >
              {label}
            </div>
          ))}
          {Array.from({ length: firstWeekday }, (_unused, index) => (
            <div key={`pad-${index}`} aria-hidden="true" />
          ))}
          {Array.from({ length: daysInMonth }, (_unused, index) => {
            const day = index + 1;
            const dayRows = byDay.get(day) ?? [];
            return (
              <div
                key={day}
                role="gridcell"
                style={{
                  ...panelStyle,
                  padding: 6,
                  minHeight: 64,
                  display: "grid",
                  gap: 4,
                  alignContent: "start",
                  // Ячейка бояд аз паҳнои контенти худ танг шуда тавонад:
                  // бе ин grid-item `min-width: auto` мемонад ва нишони
                  // дарозро ҳатмӣ мекунад (ниг. `badgeStyle`).
                  minWidth: 0,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700 }}>{day}</span>
                {dayRows.slice(0, 3).map((row) => (
                  <WorkforceStatusBadge
                    key={row.id}
                    code={row.status}
                    namespace="workforce.attendanceStatus"
                    withDot={false}
                    title={row.worker_display}
                    style={{ fontSize: 10, padding: "1px 6px" }}
                  />
                ))}
                {dayRows.length > 3 ? (
                  <span className="muted" style={{ fontSize: 10 }}>
                    {`+${dayRows.length - 3}`}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {records.error === null && !records.loading && rows.length === 0 ? (
        <WorkforceEmptyState compact />
      ) : null}
    </div>
  );
}

export default function WorkforceAttendanceCalendarPage() {
  return (
    <WorkforceGuard code="workforce.view_attendance">
      <CalendarContent />
    </WorkforceGuard>
  );
}
