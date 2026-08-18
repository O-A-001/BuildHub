"use client";

// Экрани «ИМРӮЗ» — ҷамъбасти рӯзи ХУДИ корбар.
//
// =============================================================================
// *** ҚОИДАИ МАРКАЗӢ: БАХШИ БЕ ИҶОЗАТ УМУМАН НЕСТ ***
// =============================================================================
//
// Ин экран «панели идора» нест. Он ҷамъбасти он чизест, ки корбар аллакай дида
// метавонад. Бахше, ки ӯ ҳаққи дидан надорад, на бо қулф ва на бо «дастрасӣ
// нест» нишон дода мешавад — вай УМУМАН вуҷуд надорад ва дархости он ҳам
// НАМЕРАВАД.
//
// Ин на танҳо зебоӣ аст. Дархости бахши мамнӯъ 403 мегирад, ва экран он гоҳ ба
// корбари муқаррарӣ хатои сурх нишон медод — гӯё чизе шикастааст. Бадтар: ҳар
// кушодани экран се дархости бефоида ба сервер мефиристод.
//
// Ҳамон қоидаро backend низ иҷро мекунад: `apps/field/services_today.py` бахши
// бе иҷозатро дар ҷавоб УМУМАН намедиҳад ва рӯйхати `sections`-и он мегӯяд,
// кадомҳо ҳастанд. Ду тарафи як қарордод.
//
// =============================================================================
// *** ҚАРЗИ ОШКОР: `GET /api/v1/field/today/` ***
// =============================================================================
//
// Backend ин сарҳадро ДОРАД (`apps/field/views.py::FieldTodayView`) ва он ҳашт
// бахшро дар ЯК дархост медиҳад. Вале `packages/api-client` ҳанӯз методи он
// надорад, ва ин мавҷ ба он пакет даст намерасонад.
//
// Аз ин рӯ экран аз API-и ДОМЕН сохта шудааст. Оқибатҳои он ошкоро навишта
// мешаванд, то касе онҳоро «тарҳ» нашуморад:
//
//   1. ЧАНД ДАРХОСТ ба ҷои як (ҳозир — се). Дар шабакаи сайт ин фарқи воқеист.
//   2. Бахши СМЕНА нест. `GET /workforce/attendance/today/` сабтҳои ТАМОМИ
//      ширкатро медиҳад ва «кадомаш аз они ман» аз мизоҷ маълум намешавад:
//      профили кадрӣ бо `user` филтр НАМЕШАВАД (`WorkerViewSet.filterset_fields`
//      танҳо `status`/`employment_type`/`primary_branch` дорад). Ягона ҷои
//      дурусти ин ҳисоб `services_today._build_shift` аст, ки корбарро ба
//      корманд худаш мебандад. Нишон додани сатри БЕГОНА ҳамчун «сменаи шумо»
//      рақами сохта мебуд — ва он ҷо ин ҷо НЕСТ.
//
// Вақте `client.field.today()` пайдо шуд, `loadSection` ба ЯК даъват иваз
// мешавад ва реестри поён бетағйир мемонад — маҳз барои ҳамин вай реестр аст.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { ApiClientError, type ApiClient } from "@buildhub/api-client";
import { fieldErrorMessage } from "@buildhub/i18n";
import type { ConstructionTaskFilters } from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FIELD_PERMISSIONS,
  FieldBadge,
  FieldEmptyState,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  fieldRoutes,
} from "../shared";

// =============================================================================
// 1. Реестри бахшҳо
// =============================================================================

/**
 * Кодҳои бахш — ҳамон номҳои `services_today.SECTION_CODES`.
 *
 * Ном такрор мешавад, на ихтироъ: рӯзи васл шудани `field/today/` ҷавоби сервер
 * бе ягон харитаи мобайнӣ ба ҳамин реестр рост меояд.
 */
export const FIELD_TODAY_SECTIONS = ["shift", "tasks", "notifications"] as const;

export type FieldTodaySection = (typeof FIELD_TODAY_SECTIONS)[number];

export interface FieldTodaySectionDef {
  code: FieldTodaySection;
  /** Коди иҷозат — ҳамон коди домени аслӣ, на коди нави «майдонӣ». */
  permission: string;
  /**
   * Оё маълумоти ин бахш аз телефон дастрас аст?
   *
   * `false` = сарҳади лозимӣ ҳаст, вале мизоҷ ба он расида наметавонад (ниг.
   * «ҚАРЗИ ОШКОР» дар сарлавҳа). Чунин бахш НАМЕОЯД ва рақами тахминӣ ҳам
   * намедиҳад — набудани маълумот бо рақами сохта пӯшонида намешавад.
   */
  reachable: boolean;
}

export const FIELD_TODAY_SECTION_DEFS: readonly FieldTodaySectionDef[] = [
  { code: "shift", permission: FIELD_PERMISSIONS.attendance, reachable: false },
  { code: "tasks", permission: FIELD_PERMISSIONS.tasks, reachable: true },
  { code: "notifications", permission: FIELD_PERMISSIONS.notifications, reachable: true },
];

/**
 * Бахшҳое, ки ба ин корбар нишон дода мешаванд.
 *
 * Функсияи СОФ — бе React ва бе дархост, то тести иҷозат дарахти компонент
 * насозад.
 */
export function visibleTodaySections(
  hasPermission: (code: string) => boolean
): readonly FieldTodaySectionDef[] {
  return FIELD_TODAY_SECTION_DEFS.filter(
    (section) => section.reachable && hasPermission(section.permission)
  );
}

// =============================================================================
// 2. Маълумоти бахш
// =============================================================================

export interface TodayTasksData {
  total: number;
  overdue: number;
}

export interface TodayNotificationsData {
  /** `null` = сервер шумориданро дастгирӣ намекунад — рақам НИШОН ДОДА НАМЕШАВАД. */
  unread: number | null;
}

export interface TodaySectionState {
  loading: boolean;
  error: ApiClientError | Error | null;
  tasks: TodayTasksData | null;
  notifications: TodayNotificationsData | null;
}

/**
 * Филтрҳои НАВи `GET /construction/tasks/`.
 *
 * `assigned_to_me` ва `overdue` дар `apps/construction/filters_field.py` ҳастанд,
 * вале `ConstructionTaskFilters`-и `@buildhub/types` ҳанӯз надорад ва он пакет
 * ба ин мавҷ тааллуқ надорад. Васеъшавии маҳаллӣ ҳамон қарордодро ошкоро
 * тасвир мекунад ва рӯзи навсозии типҳо ин эълон бе ягон тағйири даъват нест
 * мешавад.
 */
export type FieldTaskFilters = ConstructionTaskFilters & {
  assigned_to_me?: boolean;
  overdue?: boolean;
  status_in?: string;
  planned_end_date__gte?: string;
  planned_end_date__lte?: string;
};

/**
 * Шумораи вазифаҳои ман ва шумораи мӯҳлатгузашта.
 *
 * *** ЧАРО ДУ ДАРХОСТ ВА ЧАРО `count` ***
 * Шумориши маҳаллии саҳифаи аввал рақами ДУРӮҒ медод: пагинатсия 20 сатр
 * медиҳад ва «5 мӯҳлатгузашта» аслан «5 аз 20-и аввал» мебуд. Ҳарду рақам аз
 * `count`-и сервер гирифта мешаванд — ҳамон қоидаи §42, ки `unreadCount` низ
 * иҷро мекунад.
 */
export async function loadTodayTasks(client: ApiClient): Promise<TodayTasksData> {
  const mine: FieldTaskFilters = { assigned_to_me: true, page: 1, page_size: 1 };
  const late: FieldTaskFilters = { assigned_to_me: true, overdue: true, page: 1, page_size: 1 };
  const [total, overdue] = await Promise.all([
    client.construction.tasks.list(mine),
    client.construction.tasks.list(late),
  ]);
  return { total: total.count, overdue: overdue.count };
}

export async function loadTodayNotifications(
  client: ApiClient
): Promise<TodayNotificationsData> {
  return { unread: await client.notifications.unreadCount() };
}

// =============================================================================
// 3. Экран
// =============================================================================

export function FieldTodayView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();

  const sections = useMemo(() => visibleTodaySections(hasPermission), [hasPermission]);
  const wantsTasks = sections.some((section) => section.code === "tasks");
  const wantsNotifications = sections.some((section) => section.code === "notifications");

  const [state, setState] = useState<TodaySectionState>({
    loading: true,
    error: null,
    tasks: null,
    notifications: null,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));

    // `allSettled`, на `all`: афтидани ЯК бахш набояд тамоми экранро хомӯш
    // кунад. Прораб бояд он чиро, ки расид, бубинад.
    const jobs: Promise<void>[] = [];
    const next: Partial<TodaySectionState> = {};
    const failures: (ApiClientError | Error)[] = [];

    if (wantsTasks) {
      jobs.push(
        loadTodayTasks(client)
          .then((data) => {
            next.tasks = data;
          })
          .catch((error: unknown) => {
            failures.push(error instanceof Error ? error : new Error(String(error)));
          })
      );
    }
    if (wantsNotifications) {
      jobs.push(
        loadTodayNotifications(client)
          .then((data) => {
            next.notifications = data;
          })
          .catch((error: unknown) => {
            failures.push(error instanceof Error ? error : new Error(String(error)));
          })
      );
    }

    void Promise.allSettled(jobs).then(() => {
      if (cancelled) return;
      setState({
        loading: false,
        // Хато танҳо он гоҳ ба сарлавҳа мебарояд, ки ҲЕҶ бахш нарасид.
        error: failures.length > 0 && failures.length === jobs.length ? failures[0]! : null,
        tasks: next.tasks ?? null,
        notifications: next.notifications ?? null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [client, wantsTasks, wantsNotifications, nonce]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);

  const errorText = useMemo(() => {
    if (state.error === null) return null;
    if (state.error instanceof ApiClientError) {
      return fieldErrorMessage(locale, state.error.code, state.error.message);
    }
    return fieldErrorMessage(locale, "network_error");
  }, [state.error, locale]);

  return (
    <section data-testid="field-today">
      <FieldPageHeader
        title={t("field.today.title")}
        action={
          <button
            type="button"
            className="bhfl-touch"
            style={{ fontSize: 13, fontWeight: 600, color: fieldColors.accent }}
            onClick={refresh}
          >
            {t("field.common.action.refresh")}
          </button>
        }
      />

      {state.loading ? <FieldLoadingState label={t("field.common.loading")} /> : null}

      {!state.loading && sections.length === 0 ? (
        <FieldEmptyState title={t("field.today.empty")} hint={t("field.today.emptyHint")} />
      ) : null}

      {!state.loading && errorText !== null ? (
        <p role="alert" style={{ margin: "0 0 12px", fontSize: 14, color: fieldColors.danger }}>
          {errorText}
        </p>
      ) : null}

      {state.loading ? null : (
        <div style={{ display: "grid", gap: 12 }}>
          {wantsTasks ? (
            <article data-testid="field-today-section-tasks" style={fieldCardStyle}>
              <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
                {t("field.today.section.tasks")}
              </h2>
              {state.tasks === null ? (
                <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
                  {t("field.today.sectionError")}
                </p>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  <TodayMetric
                    label={t("field.today.tasks.total")}
                    value={state.tasks.total}
                    testId="field-today-tasks-total"
                  />
                  <TodayMetric
                    label={t("field.today.tasks.overdue")}
                    value={state.tasks.overdue}
                    tone={state.tasks.overdue > 0 ? "danger" : "neutral"}
                    testId="field-today-tasks-overdue"
                  />
                  <Link
                    href={fieldRoutes.tasks}
                    className="bhfl-btn bhfl-touch"
                    style={{ display: "block", lineHeight: "24px" }}
                  >
                    {t("field.today.tasks.open")}
                  </Link>
                </div>
              )}
            </article>
          ) : null}

          {wantsNotifications ? (
            <article data-testid="field-today-section-notifications" style={fieldCardStyle}>
              <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
                {t("field.today.section.notifications")}
              </h2>
              {state.notifications === null || state.notifications.unread === null ? (
                // `null` маънои «сервер шуморида наметавонад»-ро дорад ва он ҷо
                // сифр НАВИШТА НАМЕШАВАД: сифри дурӯғ бадтар аз набудани рақам
                // аст (§42).
                <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
                  {t("field.today.sectionError")}
                </p>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  <TodayMetric
                    label={t("field.today.notifications.unread")}
                    value={state.notifications.unread}
                    tone={state.notifications.unread > 0 ? "info" : "neutral"}
                    testId="field-today-notifications-unread"
                  />
                  <Link
                    href={fieldRoutes.notifications}
                    className="bhfl-btn bhfl-touch"
                    style={{ display: "block", lineHeight: "24px" }}
                  >
                    {t("field.common.action.open")}
                  </Link>
                </div>
              )}
            </article>
          ) : null}
        </div>
      )}
    </section>
  );
}

interface TodayMetricProps {
  label: string;
  value: number;
  tone?: "neutral" | "info" | "danger";
  testId: string;
}

/** Рақам + ном. Ранг ҳеҷ гоҳ ягона ҳомили маъно нест (§28) — ном ҳамеша ҳаст. */
function TodayMetric({ label, value, tone = "neutral", testId }: TodayMetricProps) {
  return (
    <p
      data-testid={testId}
      style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 15 }}
    >
      <span style={{ fontSize: 24, fontWeight: 700, minWidth: 40 }}>{value}</span>
      {tone === "neutral" ? (
        <span style={{ color: fieldColors.textMuted }}>{label}</span>
      ) : (
        <FieldBadge tone={tone} label={label} />
      )}
    </p>
  );
}
