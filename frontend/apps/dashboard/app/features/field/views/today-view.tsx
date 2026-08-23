"use client";

// Экрани «ИМРӮЗ» — ҷамъбасти рӯзи ХУДИ корбар.
//
// =============================================================================
// *** ҚОИДАИ МАРКАЗӢ: БАХШИ БЕ ИҶОЗАТ УМУМАН НЕСТ ***
// =============================================================================
//
// Ин экран «панели идора» нест. Он ҷамъбасти он чизест, ки корбар аллакай дида
// метавонад. Бахше, ки ӯ ҳаққи дидан надорад, на бо қулф ва на бо «дастрасӣ
// нест» нишон дода мешавад — вай УМУМАН вуҷуд надорад.
//
// Ҳамон қоидаро backend низ иҷро мекунад: `apps/field/services_today.py` бахши
// бе иҷозат ё бе плани харидашударо дар ҷавоб УМУМАН намедиҳад ва рӯйхати
// `sections`-и он мегӯяд, кадомҳо ҳастанд. Ду тарафи як қарордод.
//
// =============================================================================
// *** ЧАРО ҲОЛО ЯК ДАРХОСТ ВА ЧАРО РӮЙХАТИ `sections` ҲОКИМ АСТ ***
// =============================================================================
//
// То ин мавҷ экран аз API-и ДОМЕН сохта мешуд: се дархост ба ҷои як, ва аз
// ҳашт бахш ҳамагӣ ду нишон дода мешуд. Бахши СМЕНА умуман имконнопазир буд —
// `WorkerViewSet.filterset_fields` майдони `user` надорад, бинобар ин «кадом
// сатр аз они ман» аз мизоҷ ҳисоб намешуд.
//
// Ҳоло `client.field.today()` ҳамаи ҳашт бахшро дар ЯК ҷавоб медиҳад ва
// «сменаи ман»-ро худи сервер мебандад (`services_today._build_shift` корбарро
// ба корманд мепайвандад).
//
// *** МАНБАИ ҲАҚИҚАТ — `payload.sections`, на `hasPermission` ***
// Иҷозати маҳаллӣ ду чизро НАМЕДОНАД: плани обунаи ширкат (`Feature.WAREHOUSE`
// ва ғайра) ва тағйири реестри бахшҳо дар сервер. Аз ин рӯ render аз рӯи
// рӯйхати `sections`-и ҶАВОБ меравад. `hasPermission` танҳо ЯК кор мекунад —
// пеш аз фиристодан ҷавоби кафолатан 403-ро пешгирӣ мекунад (поён).
//
// =============================================================================
// *** ҚАРЗИ ОШКОР: ДАРВОЗАИ ХУДИ ENDPOINT `construction.view` АСТ ***
// =============================================================================
//
// `FieldTodayView.VIEW_PERMISSION` дар backend маҳз `construction.view` аст —
// на коди «майдонӣ»-и ҷудо. Оқибати он ошкор аст ва дар ҳамон файл сабт
// шудааст: `warehouse_manager`/`hr_manager`, ки `construction.view` надоранд,
// ба тамоми `today/` роҳ надоранд ва 403 мегиранд.
//
// Экран ин ҳақиқатро ПИНҲОН намекунад ва онро бо хатои сурх ҳам намепӯшонад:
// агар корбар ин коди дарвозаро надошта бошад, дархост УМУМАН намеравад ва
// ҳолати холии фаҳмо меояд. Фиристодани дархосте, ки ҷавобаш кафолатан 403
// аст, ба корбари муқаррарӣ «чизе шикастааст»-ро нишон медод.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { ApiClientError, type ApiClient, type FieldToday } from "@buildhub/api-client";
import { fieldErrorMessage } from "@buildhub/i18n";
import { IconForward, IconRefresh } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FIELD_PERMISSIONS,
  FieldBadge,
  FieldEmptyState,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  fieldMetricValueStyle,
  fieldRoutes,
  fieldSectionTitleStyle,
  fieldStripeStyle,
  type FieldTone,
} from "../shared";

// =============================================================================
// 1. Реестри бахшҳо
// =============================================================================

/**
 * Кодҳои бахш — ҳамон номҳо ва ҳамон ТАРТИБИ `services_today.SECTION_CODES`.
 *
 * Тартиб маънодор аст: прораб пеш аз ҳама «ман дар объект ҳастам ё не»-ро
 * мебинад, ва танҳо баъд вазифа, санҷиш ва нуқс.
 */
export const FIELD_TODAY_SECTIONS = [
  "shift",
  "tasks",
  "inspections",
  "defects",
  "deliveries",
  "equipment",
  "notifications",
  "approvals",
] as const;

export type FieldTodaySection = (typeof FIELD_TODAY_SECTIONS)[number];

/**
 * Иҷозати ХУДИ endpoint.
 *
 * Ин коди «дарвоза»-и `apps/field/views.py::VIEW_PERMISSION` аст, на коди ягон
 * бахш. Бе он тамоми `today/` 403 медиҳад — ниг. «ҚАРЗИ ОШКОР» дар сарлавҳа.
 */
export const FIELD_TODAY_PERMISSION = FIELD_PERMISSIONS.tasks;

export interface FieldTodaySectionDef {
  code: FieldTodaySection;
  /** Коди иҷозат — ҳамон коди домени АСЛӢ, на коди нави «майдонӣ». */
  permission: string;
  /**
   * Ба кадом экрани PWA мебарад, ё `null`.
   *
   * `approvals` қасдан `null` аст: сабади тасдиқ дар PWA экран НАДОРАД, ва
   * `item.url`-и сервер ба саҳифаи МИЗИ КОРӢ ишора мекунад. Дар режими
   * `standalone` чунин гузариш барномаро тарк мекунад ва корбарро ба tab-и
   * оддии браузер мепартояд. Рақами ошкор бе пайванди шикаста беҳтар аст.
   */
  route: string | null;
}

/**
 * Реестр — ҳамон ҳашт сатри `services_today.SECTIONS` бо ҳамон кодҳои иҷозат.
 *
 * 【ЧАРО ТАҶҲИЗОТ `warehouse.view` ДОРАД】Ин хатои имло нест: модули таҷҳизот
 * коди `equipment.*` УМУМАН надорад ва аз рӯзи Phase 6.8 ошкоро ба
 * `warehouse.*` такя мекунад (ниг. docstring-и `apps/equipment/views.py`).
 */
export const FIELD_TODAY_SECTION_DEFS: readonly FieldTodaySectionDef[] = [
  { code: "shift", permission: "workforce.view_attendance", route: fieldRoutes.attendance },
  { code: "tasks", permission: "construction.view", route: fieldRoutes.tasks },
  { code: "inspections", permission: "construction.view", route: "/field/inspections" },
  { code: "defects", permission: "construction.view", route: "/field/defects" },
  { code: "deliveries", permission: FIELD_PERMISSIONS.warehouse, route: "/field/materials" },
  { code: "equipment", permission: FIELD_PERMISSIONS.warehouse, route: "/field/equipment" },
  { code: "notifications", permission: "notification.view", route: fieldRoutes.notifications },
  { code: "approvals", permission: "approval.inbox_view", route: null },
];

/**
 * Бахшҳое, ки ба ин корбар нишон дода МЕТАВОНАНД шуд.
 *
 * Функсияи СОФ — бе React ва бе дархост, то тести иҷозат дарахти компонент
 * насозад.
 *
 * Ин ҷавоб ТАХМИН аст, на ҳақиқат: плани обунаи ширкат аз мизоҷ маълум нест ва
 * бахши нахаридашуда ҳамоно намеояд. Ҳақиқат `payload.sections` аст.
 */
export function visibleTodaySections(
  hasPermission: (code: string) => boolean
): readonly FieldTodaySectionDef[] {
  return FIELD_TODAY_SECTION_DEFS.filter((section) => hasPermission(section.permission));
}

/**
 * Бахшҳое, ки дар ҶАВОБ воқеан ҳастанд — бо тартиби реестр.
 *
 * Тартиб аз реестр меояд, на аз ҷавоб: сервер рӯйхатро аллакай бо тартиби
 * дуруст медиҳад, вале такя ба тартиби массиви бегона экранро ба тағйири
 * ботинии backend вобаста мекард.
 */
export function presentTodaySections(
  payload: Pick<FieldToday, "sections"> | null
): readonly FieldTodaySectionDef[] {
  if (payload === null) return [];
  const present = new Set(payload.sections);
  return FIELD_TODAY_SECTION_DEFS.filter((section) => present.has(section.code));
}

// =============================================================================
// 2. Маълумот — ЯК дархост
// =============================================================================

export interface TodayState {
  loading: boolean;
  error: ApiClientError | Error | null;
  data: FieldToday | null;
}

/**
 * Ҷамъбасти рӯз дар ЯК даъват.
 *
 * Функсияи ҷудо (на inline дар `useEffect`) маҳз барои тест: он метавонад
 * мизоҷи қалбакӣ гирад ва шумораи ВОҚЕИИ дархостҳоро тасдиқ кунад.
 */
export async function loadToday(client: ApiClient): Promise<FieldToday> {
  return await client.field.today();
}

// =============================================================================
// 3. Экран
// =============================================================================

export function FieldTodayView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();

  // Дарвозаи ХУДИ endpoint. Бе ин коди иҷозат дархост кафолатан 403 мегирад —
  // ва он гоҳ фиристодани он танҳо як хатои сурхи бемаъно медод.
  const allowed = hasPermission(FIELD_TODAY_PERMISSION);

  const [state, setState] = useState<TodayState>({
    loading: allowed,
    error: null,
    data: null,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!allowed) {
      setState({ loading: false, error: null, data: null });
      return;
    }
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));

    loadToday(client)
      .then((data) => {
        if (cancelled) return;
        setState({ loading: false, error: null, data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          loading: false,
          error: error instanceof Error ? error : new Error(String(error)),
          data: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [client, allowed, nonce]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);

  const sections = useMemo(() => presentTodaySections(state.data), [state.data]);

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
          <button type="button" className="bhfl-btn bhfl-btn-inline" onClick={refresh}>
            <IconRefresh size={16} />
            <span>{t("field.common.action.refresh")}</span>
          </button>
        }
      />

      {state.loading ? <FieldLoadingState label={t("field.common.loading")} /> : null}

      {!state.loading && !allowed ? (
        <FieldEmptyState
          title={t("field.today.noAccess")}
          hint={t("field.today.noAccessHint")}
        />
      ) : null}

      {!state.loading && allowed && errorText !== null ? (
        <p
          role="alert"
          style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600, color: fieldColors.danger }}
        >
          {errorText}
        </p>
      ) : null}

      {!state.loading && allowed && errorText === null && sections.length === 0 ? (
        <FieldEmptyState title={t("field.today.empty")} hint={t("field.today.emptyHint")} />
      ) : null}

      {state.loading || state.data === null ? null : (
        <div style={{ display: "grid", gap: 12 }}>
          {sections.map((section) => (
            <TodayCard key={section.code} def={section} payload={state.data!} />
          ))}
        </div>
      )}
    </section>
  );
}

// =============================================================================
// 4. Кортҳои бахш
// =============================================================================

interface TodayCardProps {
  def: FieldTodaySectionDef;
  payload: FieldToday;
}

/**
 * Як корти бахш.
 *
 * Ҳар бахш шакли ХУДРО дорад ва як «корти универсалӣ» ин фарқро зери
 * абстраксия пинҳон мекард: «смена» рақам надорад, «огоҳинома» рӯйхат надорад,
 * «тасдиқ» пайванд надорад. Аз ин рӯ `switch`-и ошкор — хонанда дар ЯК ҷо
 * мебинад, ки кадом бахш чиро нишон медиҳад.
 */
function TodayCard({ def, payload }: TodayCardProps) {
  const { t } = useLocale();

  return (
    <article
      data-testid={`field-today-section-${def.code}`}
      style={{ ...fieldCardStyle, ...fieldStripeStyle(todayCardTone(def, payload)) }}
    >
      <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>
        {t(`field.today.section.${def.code}`)}
      </h2>

      <div style={{ display: "grid", gap: 10 }}>
        <TodayCardBody def={def} payload={payload} />

        {def.route === null ? (
          <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.today.approvals.noScreen")}
          </span>
        ) : (
          <Link href={def.route} className="bhfl-btn bhfl-touch">
            <span>{t("field.common.action.open")}</span>
            <IconForward size={16} />
          </Link>
        )}
      </div>
    </article>
  );
}

/**
 * Оҳанги стрипи корт — ТАНҲО ранг (§28): ҳамон ҳолат дар дохили корт бо матн
 * ва плейт низ ҳаст. Мӯҳлатгузашта -> сурх, нохонда -> кабуд, смена -> сабз ё
 * амбар, боқимонда -> хокистарӣ.
 */
function todayCardTone(def: FieldTodaySectionDef, payload: FieldToday): FieldTone {
  switch (def.code) {
    case "shift": {
      const shift = payload.shift;
      if (shift === undefined || shift.worker_id === null) return "neutral";
      return shift.checked_in ? "success" : "warning";
    }
    case "tasks":
      return (payload.tasks?.overdue ?? 0) > 0 ? "danger" : "neutral";
    case "defects":
      return (payload.defects?.overdue ?? 0) > 0 ? "danger" : "neutral";
    case "equipment":
      return (payload.equipment?.overdue ?? 0) > 0 ? "danger" : "neutral";
    case "approvals":
      return (payload.approvals?.overdue ?? 0) > 0 ? "danger" : "neutral";
    case "notifications":
      return (payload.notifications?.unread ?? 0) > 0 ? "info" : "neutral";
    default:
      return "neutral";
  }
}

function TodayCardBody({ def, payload }: TodayCardProps) {
  const { t } = useLocale();

  switch (def.code) {
    case "shift": {
      const shift = payload.shift;
      // `worker_id === null` маънои «профили кадрӣ НЕСТ»-ро дорад, на «иҷозат
      // нест». Ин ду ҳолати ҷудоянд ва матни онҳо низ бояд ҷудо бошад.
      if (shift === undefined || shift.worker_id === null) {
        return <TodayNote text={t("field.today.shift.none")} />;
      }
      return (
        <>
          <FieldBadge
            tone={shift.checked_in ? "success" : "warning"}
            label={
              shift.checked_in
                ? t("field.today.shift.checkedIn")
                : t("field.today.shift.notCheckedIn")
            }
          />
          {shift.shift === null ? (
            <TodayNote text={t("field.today.shift.none")} />
          ) : (
            <span data-testid="field-today-shift-project" style={{ fontSize: 14 }}>
              {shift.shift.project_code} · {shift.shift.project_name}
            </span>
          )}
        </>
      );
    }

    case "tasks": {
      const tasks = payload.tasks;
      if (tasks === undefined) return <TodaySectionError />;
      return (
        <>
          <TodayMetric
            label={t("field.today.metric.total")}
            value={tasks.total}
            testId="field-today-tasks-total"
          />
          <TodayMetric
            label={t("field.today.metric.overdue")}
            value={tasks.overdue}
            tone={tasks.overdue > 0 ? "danger" : "neutral"}
            testId="field-today-tasks-overdue"
          />
        </>
      );
    }

    case "inspections": {
      const inspections = payload.inspections;
      if (inspections === undefined) return <TodaySectionError />;
      return (
        <TodayMetric
          label={t("field.today.metric.total")}
          value={inspections.total}
          testId="field-today-inspections-total"
        />
      );
    }

    case "defects": {
      const defects = payload.defects;
      if (defects === undefined) return <TodaySectionError />;
      return (
        <>
          <TodayMetric
            label={t("field.today.metric.total")}
            value={defects.total}
            testId="field-today-defects-total"
          />
          <TodayMetric
            label={t("field.today.metric.overdue")}
            value={defects.overdue}
            tone={defects.overdue > 0 ? "danger" : "neutral"}
            testId="field-today-defects-overdue"
          />
        </>
      );
    }

    case "deliveries": {
      const deliveries = payload.deliveries;
      if (deliveries === undefined) return <TodaySectionError />;
      return (
        <TodayMetric
          label={t("field.today.metric.total")}
          value={deliveries.total}
          testId="field-today-deliveries-total"
        />
      );
    }

    case "equipment": {
      const equipment = payload.equipment;
      if (equipment === undefined) return <TodaySectionError />;
      return (
        <>
          <TodayMetric
            label={t("field.today.metric.total")}
            value={equipment.total}
            testId="field-today-equipment-total"
          />
          <TodayMetric
            label={t("field.today.metric.overdue")}
            value={equipment.overdue}
            tone={equipment.overdue > 0 ? "danger" : "neutral"}
            testId="field-today-equipment-overdue"
          />
        </>
      );
    }

    case "notifications": {
      const notifications = payload.notifications;
      if (notifications === undefined) return <TodaySectionError />;
      return (
        <TodayMetric
          label={t("field.today.metric.unread")}
          value={notifications.unread}
          tone={notifications.unread > 0 ? "info" : "neutral"}
          testId="field-today-notifications-unread"
        />
      );
    }

    case "approvals": {
      const approvals = payload.approvals;
      if (approvals === undefined) return <TodaySectionError />;
      return (
        <>
          <TodayMetric
            label={t("field.today.metric.total")}
            value={approvals.total}
            testId="field-today-approvals-total"
          />
          <TodayMetric
            label={t("field.today.metric.overdue")}
            value={approvals.overdue}
            tone={approvals.overdue > 0 ? "danger" : "neutral"}
            testId="field-today-approvals-overdue"
          />
        </>
      );
    }
  }
}

function TodayNote({ text }: { text: string }) {
  return <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>{text}</p>;
}

/**
 * Бахш дар рӯйхати `sections` ҳаст, вале баданаи он нест.
 *
 * Ин ҳолат набояд рӯй диҳад — сервер ҳарду чизро якҷо медиҳад. Вале сифри
 * дурӯғ бадтар аз набудани рақам аст (§42), бинобар ин ҷои холӣ ошкоро номбар
 * мешавад, на бо `0` пур карда.
 */
function TodaySectionError() {
  const { t } = useLocale();
  return <TodayNote text={t("field.today.sectionError")} />;
}

interface TodayMetricProps {
  label: string;
  value: number;
  tone?: "neutral" | "info" | "danger";
  testId: string;
}

/** Рақами 28px + ном. Ранг ҳеҷ гоҳ ягона ҳомили маъно нест (§28) — ном ҳамеша ҳаст. */
function TodayMetric({ label, value, tone = "neutral", testId }: TodayMetricProps) {
  return (
    <p
      data-testid={testId}
      style={{ margin: 0, display: "flex", alignItems: "center", gap: 12, fontSize: 15 }}
    >
      <span style={{ ...fieldMetricValueStyle, minWidth: 44 }}>{value}</span>
      {tone === "neutral" ? (
        <span style={{ color: fieldColors.textMuted, fontWeight: 500 }}>{label}</span>
      ) : (
        <FieldBadge tone={tone} label={label} />
      )}
    </p>
  );
}
