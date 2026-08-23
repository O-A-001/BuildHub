"use client";

// Саҳифаи «Амалиёт»-и консоли платформа (Phase 17.6).
//
// *** САВОЛЕ, КИ ИН САҲИФА ҶАВОБ МЕДИҲАД ***
// «Ҳозир дар система чӣ шикастааст ва он ба кадом муштарӣ дахл дорад?»
// То ин мавҷ ҷавоб дар се ҷои ҷудо буд ва ҳеҷ кадоме cross-tenant набуд:
// `/integrations/overview/` (як ширкат), логи контейнер (вазифаҳои ноком) ва
// `/health/ready/` (танҳо база + кэш). Оператор маҷбур буд ба ҳисоби ҳар
// муштарӣ ворид шавад, то бифаҳмад webhook-и ӯ мурдааст.
//
// *** СЕ ВАЪДАИ ХАТАРНОК, КИ ИН САҲИФА ОШКОРО МЕШИКАНАД ***
// 1. `celery_workers.worker_count === 0` маънои «дар `timeout_seconds` сония
//    ҳеҷ кас ҷавоб надод»-ро дорад — НА «Celery хомӯш аст». Сабаб метавонад
//    шабакаи суст бошад. Матн ҳамин фарқро нигоҳ медорад.
// 2. `storage.ok === true` метавонад маънои «backend маҳаллӣ аст ва ҳеҷ
//    ченкунии шабакавӣ ИҶРО НАШУД»-ро дошта бошад. Аз ин рӯ сутуни `detail`
//    ҲАМЕША чоп мешавад ва «сабз»-и бе тавзеҳ вуҷуд надорад.
// 3. Феҳристи диққат саҳифабандӣ НАДОРАД ва барои ҳар код бурида мешавад.
//    Агар ҳадди аққал як код ба `row_limit_per_code` расида бошад, огоҳии
//    ошкор нишон дода мешавад — вагарна «20 мушкил» ҳамчун «ҳамагӣ 20
//    мушкил» хонда мешуд.
//
// *** ЧАРО САЛОМАТӢ ТУГМАИ ҶУДО ДОРАД, НА `setInterval` ***
// `GET …/operations/health/` ping-и ВОҚЕИИ worker ва `head_bucket`-и анборро
// иҷро мекунад — кори сусти шабакавӣ. Такрори худкор ҳар чанд сония
// инфрасохторро бе ҳеҷ фоида бор мекард; оператор худаш медонад, кай ба
// ченкунии нав ниёз дорад.
//
// *** ЧАРО СЕ РӮЙХАТ СЕ ПАРАМЕТРИ САҲИФА ДОРАНД ***
// Ҳар се дар ЯК саҳифа мезиянд ва як `?page=` ҳар серо якҷоя ҳаракат медод:
// гузаштан ба саҳифаи 2-и таҳвили webhook рӯйхати вазифаҳоро низ ба саҳифаи
// 2 мебурд ва оператор фикр мекард, ки маълумот гум шуд.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_ATTENTION_CODES,
  PLATFORM_ATTENTION_SEVERITIES,
  PLATFORM_HEALTH_CHECKS,
  PLATFORM_NOTIFICATION_ATTEMPT_STATUSES,
  PLATFORM_NOTIFICATION_CHANNELS,
  PLATFORM_WEBHOOK_DELIVERY_STATUSES,
  type PlatformAttentionFeed,
  type PlatformHealth,
  type PlatformNotificationDeliveryRow,
  type PlatformOperationsSummary,
  type PlatformTaskFailureRow,
  type PlatformWebhookDeliveryRow,
} from "@buildhub/types";
import { IconCheck, IconRefresh } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { orDash, shortId } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { PlatformDialog } from "./PlatformDialog";
import { PlatformErrorView, PlatformPageHeader, PlatformPager } from "./pageStates";
import { usePlatformMutation } from "./platformMutation";
import { PLATFORM_PAGE_SIZE, useUrlFilters } from "./urlFilters";

/**
 * Тирезаҳои ТАЙЁР (соат).
 *
 * Майдони озоди рақамӣ маънои надошт: `parse_window_hours` танҳо 1..720-ро
 * мепазирад ва ҳар қимати дигар 400 мегирад — яъне як «тир»-и throttle-и
 * `platform_read` бефоида сарф мешуд.
 */
const WINDOW_CHOICES = [1, 6, 24, 72, 168, 720] as const;

const DEFAULT_WINDOW = 24;

/** Саҳифаи як рӯйхат аз параметри ХУДИ он. */
function pageOf(params: URLSearchParams, key: string): number {
  const raw = Number(params.get(key) ?? "1");
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
}

/** `?hours=` бо бозгашт ба пешфарз — қимати нодуруст ҳеҷ гоҳ ба сервер намеравад. */
function windowOf(params: URLSearchParams): number {
  const raw = Number(params.get("hours") ?? String(DEFAULT_WINDOW));
  return WINDOW_CHOICES.includes(raw as (typeof WINDOW_CHOICES)[number])
    ? raw
    : DEFAULT_WINDOW;
}

/**
 * `context`-и сатри феҳрист ҳамчун матни хондашаванда.
 *
 * `JSON.stringify` он чи ҳаст ва бештар аз он НЕСТ: шакли `context` ба ҳар
 * код вобаста аст (`consecutive_failures`, `attempt_count`, `days_left`) ва
 * тарҷумаи ҳар калид маънои реестри чорумро медошт, ки бо backend аз ҳам
 * ҷудо мешуд.
 */
function contextText(context: Record<string, unknown>): string {
  const parts = Object.entries(context).map(
    ([key, value]) => `${key}=${String(value)}`,
  );
  return parts.length === 0 ? "—" : parts.join(", ");
}

export function OperationsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client, hasPlatformPermission } = usePlatformAuth();
  const { params, setParam, reset } = useUrlFilters("/operations");

  /*
    Хониши саҳифа ба ҳар се нақш кушода аст, вале қайди «ҳал шуд» коди ҶУДО
    (`platform.operations_manage`) талаб мекунад — `billing` онро надорад.
    Дарвозаи ҲАҚИҚӢ сервер аст; ин ҷо танҳо тугмае пинҳон мешавад, ки ҳатман
    403 медод.
  */
  const canManage = hasPlatformPermission("platform.operations_manage");

  const hours = windowOf(params);

  const [summary, setSummary] = useState<PlatformOperationsSummary | null>(
    null,
  );
  const [feed, setFeed] = useState<PlatformAttentionFeed | null>(null);
  const [webhooks, setWebhooks] = useState<PlatformWebhookDeliveryRow[]>([]);
  const [webhookCount, setWebhookCount] = useState(0);
  const [notifications, setNotifications] = useState<
    PlatformNotificationDeliveryRow[]
  >([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [tasks, setTasks] = useState<PlatformTaskFailureRow[]>([]);
  const [taskCount, setTaskCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const [health, setHealth] = useState<PlatformHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<PlatformErrorState | null>(
    null,
  );

  const [resolving, setResolving] = useState<PlatformTaskFailureRow | null>(
    null,
  );
  const [resolveNote, setResolveNote] = useState("");
  const mutation = usePlatformMutation(locale, "platform.common.error");

  const severity = params.get("severity") ?? "";
  const code = params.get("code") ?? "";
  const webhookStatus = params.get("wstatus") ?? "";
  const eventCode = params.get("event_code") ?? "";
  const notificationStatus = params.get("nstatus") ?? "";
  const channel = params.get("channel") ?? "";
  const errorCode = params.get("error_code") ?? "";
  const showResolved = params.get("resolved") === "true";
  const taskQuery = params.get("tq") ?? "";
  const webhookPage = pageOf(params, "wpage");
  const notificationPage = pageOf(params, "npage");
  const taskPage = pageOf(params, "tpage");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Панҷ дархост ПАРАЛЛЕЛ мераванд: онҳо мустақиланд ва занҷири
      // пайдарпай саҳифаро панҷ баробар сусттар мекард.
      const [summaryData, feedData, webhookData, notificationData, taskData] =
        await Promise.all([
          client.platform.operations.summary({ hours }),
          client.platform.operations.attention({
            hours,
            severity: severity as never,
            code: code as never,
          }),
          client.platform.operations.webhookDeliveries({
            hours,
            status: webhookStatus as never,
            event_code: eventCode,
            page: webhookPage,
            page_size: PLATFORM_PAGE_SIZE,
          }),
          client.platform.operations.notificationDeliveries({
            hours,
            status: notificationStatus as never,
            channel: channel as never,
            error_code: errorCode,
            page: notificationPage,
            page_size: PLATFORM_PAGE_SIZE,
          }),
          client.platform.operations.taskFailures({
            // `false` ва «набуда» дар backend ЯК маъно доранд, пас танҳо
            // `true` фиристода мешавад.
            resolved: showResolved ? true : undefined,
            q: taskQuery,
            page: taskPage,
            page_size: PLATFORM_PAGE_SIZE,
          }),
        ]);
      setSummary(summaryData);
      setFeed(feedData);
      setWebhooks(webhookData.results);
      setWebhookCount(webhookData.count);
      setNotifications(notificationData.results);
      setNotificationCount(notificationData.count);
      setTasks(taskData.results);
      setTaskCount(taskData.count);
    } catch (caught) {
      setSummary(null);
      setFeed(null);
      setWebhooks([]);
      setNotifications([]);
      setTasks([]);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [
    channel,
    client,
    code,
    errorCode,
    eventCode,
    hours,
    locale,
    notificationPage,
    notificationStatus,
    severity,
    showResolved,
    taskPage,
    taskQuery,
    webhookPage,
    webhookStatus,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      setHealth(await client.platform.operations.health());
    } catch (caught) {
      setHealth(null);
      setHealthError(
        describePlatformError(locale, caught, "platform.common.error"),
      );
    } finally {
      setHealthLoading(false);
    }
  }, [client, locale]);

  // Як бор ҳангоми кушодани саҳифа. Такрор — танҳо бо тугма (ниг. docstring).
  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  /**
   * Оё феҳрист БУРИДА шуд.
   *
   * Backend ҷамъи воқеиро НАМЕГӮЯД, бинобар ин ягона аломати боэътимод ин
   * аст: ҳадди аққал як код ба `row_limit_per_code` расид. Ин метавонад
   * буриши воқеиро дар як код нишон надиҳад, вале хулосаи баръакс
   * («ҳамааш ин ҷост») хеле хатарноктар аст.
   */
  const truncated = useMemo(() => {
    if (feed === null) return false;
    const perCode = new Map<string, number>();
    for (const row of feed.items)
      perCode.set(row.code, (perCode.get(row.code) ?? 0) + 1);
    return Array.from(perCode.values()).some(
      (total) => total >= feed.row_limit_per_code,
    );
  }, [feed]);

  const submitResolve = useCallback(async () => {
    if (resolving === null) return;
    const ok = await mutation.run(
      () =>
        client.platform.operations.resolveTaskFailure(resolving.id, {
          note: resolveNote.trim(),
        }),
      "platform.operations.tasks.done",
    );
    if (ok) {
      setResolving(null);
      await load();
    }
  }, [client, load, mutation, resolveNote, resolving]);

  const healthNames = useMemo(() => {
    if (health === null) return [];
    // Тартиби СОБИТ аввал, баъд ҳар ченкунии НАВи backend — то он хомӯшона
    // гум нашавад.
    const known = PLATFORM_HEALTH_CHECKS.filter(
      (name) => name in health.checks,
    );
    const extra = Object.keys(health.checks).filter(
      (name) => !(PLATFORM_HEALTH_CHECKS as readonly string[]).includes(name),
    );
    return [...known, ...extra];
  }, [health]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.operations.title")}
        subtitle={t("platform.operations.subtitle")}
      />
      <p className="notice">{t("platform.operations.notice")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="ops-window">{t("platform.operations.window")}</label>
          <select
            id="ops-window"
            value={String(hours)}
            onChange={(event) => setParam("hours", event.target.value)}
          >
            {WINDOW_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {choice} {t("platform.operations.windowHours")}
              </option>
            ))}
          </select>
          <span className="muted">{t("platform.operations.windowHint")}</span>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}>
          <IconRefresh size={16} />
          {t("platform.operations.refresh")}
        </button>
        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}
      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {/* ======================= 1. Ҷамъбаст ======================= */}
      {summary !== null ? (
        <div className="bhop-section">
          <h2>{t("platform.operations.summary.title")}</h2>
          <p className="muted">
            {t("platform.operations.generatedAt")}:{" "}
            {formatDateTime(locale, summary.generated_at)}
          </p>
          <div className="cards">
            <div className="card">
              <span>{t("platform.operations.summary.endpointsTotal")}</span>
              <span className="value">{summary.webhook_endpoints_total}</span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.endpointsDisabled")}</span>
              <span className="value">
                {summary.webhook_endpoints_disabled}
              </span>
              <span className="muted">
                {t("platform.operations.summary.endpointsDisabledHint")}
              </span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.endpointsPaused")}</span>
              <span className="value">{summary.webhook_endpoints_paused}</span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.deliveriesTotal")}</span>
              <span className="value">{summary.webhook_deliveries_total}</span>
            </div>
            <div className="card">
              <span>
                {t("platform.operations.summary.deliveriesSucceeded")}
              </span>
              <span className="value">
                {summary.webhook_deliveries_succeeded}
              </span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.deliveriesFailed")}</span>
              <span className="value">{summary.webhook_deliveries_failed}</span>
            </div>
            <div className="card">
              <span>
                {t("platform.operations.summary.deliveriesExhausted")}
              </span>
              <span className="value">
                {summary.webhook_deliveries_exhausted}
              </span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.notificationsTotal")}</span>
              <span className="value">
                {summary.notification_attempts_total}
              </span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.notificationsSent")}</span>
              <span className="value">
                {summary.notification_attempts_sent}
              </span>
            </div>
            <div className="card">
              <span>
                {t("platform.operations.summary.notificationsFailed")}
              </span>
              <span className="value">
                {summary.notification_attempts_failed}
              </span>
            </div>
            <div className="card">
              <span>
                {t("platform.operations.summary.notificationsDeferred")}
              </span>
              <span className="value">
                {summary.notification_attempts_deferred}
              </span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.tasksOpen")}</span>
              <span className="value">{summary.task_failures_open}</span>
              <span className="muted">
                {t("platform.operations.summary.tasksHint")}
              </span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.tasksResolved")}</span>
              <span className="value">{summary.task_failures_resolved}</span>
            </div>
            <div className="card">
              <span>{t("platform.operations.summary.apiKeysExpiring")}</span>
              <span className="value">{summary.api_keys_expiring_soon}</span>
              <span className="muted">
                {t("platform.operations.summary.apiKeysWindow")}:{" "}
                {summary.api_key_expiry_window_days}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================== 2. Феҳристи диққат ==================== */}
      <div className="bhop-section">
        <h2>{t("platform.operations.attention.title")}</h2>
        <p className="muted">{t("platform.operations.attention.noPaging")}</p>

        <div className="filters">
          <div className="field">
            <label htmlFor="ops-severity">
              {t("platform.operations.attention.filter.severity")}
            </label>
            <select
              id="ops-severity"
              value={severity}
              onChange={(event) => setParam("severity", event.target.value)}
            >
              <option value="">{t("platform.common.all")}</option>
              {PLATFORM_ATTENTION_SEVERITIES.map((item) => (
                <option key={item} value={item}>
                  {platformStatusLabel(locale, "attentionSeverity", item)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ops-code">
              {t("platform.operations.attention.filter.code")}
            </label>
            <select
              id="ops-code"
              value={code}
              onChange={(event) => setParam("code", event.target.value)}
            >
              <option value="">{t("platform.common.all")}</option>
              {PLATFORM_ATTENTION_CODES.map((item) => (
                <option key={item} value={item}>
                  {platformStatusLabel(locale, "attentionCode", item)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {feed !== null ? (
          <>
            <p className="muted">
              {t("platform.operations.attention.total")}: {feed.total} ·{" "}
              {t("platform.operations.attention.rowLimit")}:{" "}
              {feed.row_limit_per_code}
            </p>
            {/*
              Огоҳии буриш — `.warning`, на `.error`: ин носозӣ нест, балки
              маълумоти қарорсоз (ниг. docstring-и модул).
            */}
            {truncated ? (
              <p className="warning">
                {t("platform.operations.attention.truncated")}
              </p>
            ) : null}
            {feed.items.length === 0 ? (
              <p className="muted">
                {t("platform.operations.attention.empty")}
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>
                        {t("platform.operations.attention.column.severity")}
                      </th>
                      <th>{t("platform.operations.attention.column.code")}</th>
                      <th>
                        {t("platform.operations.attention.column.company")}
                      </th>
                      <th>
                        {t("platform.operations.attention.column.object")}
                      </th>
                      <th>
                        {t("platform.operations.attention.column.context")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {feed.items.map((row) => (
                      <tr key={`${row.code}-${row.object_id}`}>
                        <td
                          data-label={t(
                            "platform.operations.attention.column.severity",
                          )}
                        >
                          {/*
                            Дараҷа МАТН аст, на танҳо ранг: чопи сиёҳу сафед
                            ва скринридер ҳамон огоҳиро мегиранд.
                          */}
                          <span className={`bhop-sev bhop-sev-${row.severity}`}>
                            {platformStatusLabel(
                              locale,
                              "attentionSeverity",
                              row.severity,
                            )}
                          </span>
                        </td>
                        <td
                          data-label={t(
                            "platform.operations.attention.column.code",
                          )}
                        >
                          {platformStatusLabel(
                            locale,
                            "attentionCode",
                            row.code,
                          )}
                        </td>
                        <td
                          data-label={t(
                            "platform.operations.attention.column.company",
                          )}
                        >
                          {row.company_id === "" ? (
                            "—"
                          ) : (
                            <Link href={`/companies/${row.company_id}`}>
                              {orDash(row.company_name)}
                            </Link>
                          )}
                        </td>
                        <td
                          data-label={t(
                            "platform.operations.attention.column.object",
                          )}
                        >
                          {orDash(row.object_label)}
                          <span className="badge" data-tone="neutral">
                            {row.object_type}
                          </span>
                        </td>
                        <td
                          data-label={t(
                            "platform.operations.attention.column.context",
                          )}
                        >
                          {contextText(row.context)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </div>

      {/* ================ 3. Таҳвили webhook ================== */}
      <div className="bhop-section">
        <h2>{t("platform.operations.webhooks.title")}</h2>
        <p className="muted">
          {t("platform.operations.webhooks.defaultFilter")}
        </p>
        <p className="muted">{t("platform.operations.webhooks.noPayload")}</p>

        <div className="filters">
          <div className="field">
            <label htmlFor="ops-wstatus">
              {t("platform.operations.webhooks.filter.status")}
            </label>
            <select
              id="ops-wstatus"
              value={webhookStatus}
              onChange={(event) => setParam("wstatus", event.target.value)}
            >
              <option value="">{t("platform.common.all")}</option>
              {PLATFORM_WEBHOOK_DELIVERY_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {platformStatusLabel(locale, "webhookDeliveryStatus", item)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ops-event">
              {t("platform.operations.webhooks.filter.eventCode")}
            </label>
            <input
              id="ops-event"
              type="text"
              defaultValue={eventCode}
              key={`event-${eventCode}`}
              onBlur={(event) =>
                setParam("event_code", event.target.value.trim())
              }
            />
          </div>
        </div>

        {webhooks.length === 0 ? (
          <p className="muted">{t("platform.common.noResults")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("platform.operations.webhooks.column.company")}</th>
                  <th>{t("platform.operations.webhooks.column.endpoint")}</th>
                  <th>{t("platform.operations.webhooks.column.event")}</th>
                  <th>{t("platform.operations.webhooks.column.status")}</th>
                  <th>{t("platform.operations.webhooks.column.attempts")}</th>
                  <th>
                    {t("platform.operations.webhooks.column.responseStatus")}
                  </th>
                  <th>{t("platform.operations.webhooks.column.error")}</th>
                  <th>{t("platform.operations.webhooks.column.duration")}</th>
                  <th>
                    {t("platform.operations.webhooks.column.nextAttempt")}
                  </th>
                  <th>{t("platform.operations.webhooks.column.createdAt")}</th>
                </tr>
              </thead>
              <tbody>
                {webhooks.map((row) => (
                  <tr key={row.id}>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.company",
                      )}
                    >
                      <Link href={`/companies/${row.company_id}`}>
                        {orDash(row.company_name)}
                      </Link>
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.endpoint",
                      )}
                    >
                      {orDash(row.endpoint_name)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.event",
                      )}
                    >
                      {row.event_code}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.status",
                      )}
                    >
                      {platformStatusLabel(
                        locale,
                        "webhookDeliveryStatus",
                        row.status,
                      )}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.attempts",
                      )}
                    >
                      {row.attempt_count}
                    </td>
                    {/*
                      `null` маънои «ҷавоб УМУМАН наомад»-ро дорад (timeout,
                      DNS, SSRF-и рад шуда) — ин аз «коди 0» комилан фарқ
                      мекунад ва матни ҷудо мегирад.
                    */}
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.responseStatus",
                      )}
                    >
                      {row.response_status === null
                        ? t("platform.operations.webhooks.noResponse")
                        : row.response_status}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.error",
                      )}
                    >
                      {orDash(row.error_message)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.duration",
                      )}
                    >
                      {row.duration_ms === null ? "—" : row.duration_ms}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.nextAttempt",
                      )}
                    >
                      {orDash(formatDateTime(locale, row.next_attempt_at))}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.webhooks.column.createdAt",
                      )}
                    >
                      {formatDateTime(locale, row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PlatformPager
          page={webhookPage}
          count={webhookCount}
          pageSize={PLATFORM_PAGE_SIZE}
          onGo={(target) => setParam("wpage", String(target))}
          t={t}
        />
      </div>

      {/* ============== 4. Таҳвили огоҳинома ================= */}
      <div className="bhop-section">
        <h2>{t("platform.operations.notifications.title")}</h2>
        <p className="muted">
          {t("platform.operations.notifications.defaultFilter")}
        </p>
        <p className="muted">
          {t("platform.operations.notifications.noContent")}
        </p>

        <div className="filters">
          <div className="field">
            <label htmlFor="ops-nstatus">
              {t("platform.operations.notifications.filter.status")}
            </label>
            <select
              id="ops-nstatus"
              value={notificationStatus}
              onChange={(event) => setParam("nstatus", event.target.value)}
            >
              <option value="">{t("platform.common.all")}</option>
              {PLATFORM_NOTIFICATION_ATTEMPT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {platformStatusLabel(
                    locale,
                    "notificationAttemptStatus",
                    item,
                  )}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ops-channel">
              {t("platform.operations.notifications.filter.channel")}
            </label>
            <select
              id="ops-channel"
              value={channel}
              onChange={(event) => setParam("channel", event.target.value)}
            >
              <option value="">{t("platform.common.all")}</option>
              {PLATFORM_NOTIFICATION_CHANNELS.map((item) => (
                <option key={item} value={item}>
                  {platformStatusLabel(locale, "notificationChannel", item)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ops-error-code">
              {t("platform.operations.notifications.filter.errorCode")}
            </label>
            <input
              id="ops-error-code"
              type="text"
              defaultValue={errorCode}
              key={`ecode-${errorCode}`}
              onBlur={(event) =>
                setParam("error_code", event.target.value.trim())
              }
            />
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="muted">{t("platform.common.noResults")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>
                    {t("platform.operations.notifications.column.company")}
                  </th>
                  <th>{t("platform.operations.notifications.column.type")}</th>
                  <th>
                    {t("platform.operations.notifications.column.channel")}
                  </th>
                  <th>
                    {t("platform.operations.notifications.column.provider")}
                  </th>
                  <th>
                    {t("platform.operations.notifications.column.status")}
                  </th>
                  <th>
                    {t("platform.operations.notifications.column.attempt")}
                  </th>
                  <th>
                    {t("platform.operations.notifications.column.errorCode")}
                  </th>
                  <th>
                    {t("platform.operations.notifications.column.scheduledFor")}
                  </th>
                  <th>
                    {t("platform.operations.notifications.column.createdAt")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((row) => (
                  <tr key={row.id}>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.company",
                      )}
                    >
                      {row.company_id === null ? (
                        "—"
                      ) : (
                        <Link href={`/companies/${row.company_id}`}>
                          {orDash(row.company_name)}
                        </Link>
                      )}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.type",
                      )}
                    >
                      {orDash(row.notification_type)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.channel",
                      )}
                    >
                      {platformStatusLabel(
                        locale,
                        "notificationChannel",
                        row.channel,
                      )}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.provider",
                      )}
                    >
                      {orDash(row.provider)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.status",
                      )}
                    >
                      {platformStatusLabel(
                        locale,
                        "notificationAttemptStatus",
                        row.status,
                      )}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.attempt",
                      )}
                    >
                      {row.attempt}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.errorCode",
                      )}
                    >
                      {orDash(row.error_code)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.scheduledFor",
                      )}
                    >
                      {orDash(formatDateTime(locale, row.scheduled_for))}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.notifications.column.createdAt",
                      )}
                    >
                      {formatDateTime(locale, row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PlatformPager
          page={notificationPage}
          count={notificationCount}
          pageSize={PLATFORM_PAGE_SIZE}
          onGo={(target) => setParam("npage", String(target))}
          t={t}
        />
      </div>

      {/* ============== 5. Нокомии вазифаҳо ================== */}
      <div className="bhop-section">
        <h2>{t("platform.operations.tasks.title")}</h2>
        <p className="muted">{t("platform.operations.tasks.tracebackHint")}</p>

        <div className="filters">
          <div className="field">
            <label htmlFor="ops-tq">
              {t("platform.operations.tasks.filter.search")}
            </label>
            <input
              id="ops-tq"
              type="search"
              defaultValue={taskQuery}
              key={`tq-${taskQuery}`}
              onBlur={(event) => setParam("tq", event.target.value.trim())}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  setParam("tq", event.currentTarget.value.trim());
                }
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="ops-resolved">
              {t("platform.operations.tasks.filter.resolved")}
            </label>
            <input
              id="ops-resolved"
              type="checkbox"
              checked={showResolved}
              onChange={(event) =>
                setParam("resolved", event.target.checked ? "true" : "")
              }
            />
          </div>
        </div>

        {resolving !== null ? (
          <PlatformDialog
            titleId="ops-resolve-title"
            title={t("platform.operations.tasks.action.resolve")}
            footer={
              <>
                <button
                  type="button"
                  className="primary"
                  onClick={() => void submitResolve()}
                  disabled={mutation.busy}
                >
                  <IconCheck size={16} />
                  {mutation.busy
                    ? t("platform.billing.saving")
                    : t("platform.billing.action.submit")}
                </button>
                <button
                  type="button"
                  onClick={() => setResolving(null)}
                  disabled={mutation.busy}
                >
                  {t("platform.billing.action.close")}
                </button>
              </>
            }
          >
            <p className="muted">
              {resolving.task_name} · {resolving.exception_class}
            </p>
            <p className="muted">
              {t("platform.operations.tasks.resolveHint")}
            </p>
            <div className="field">
              <label htmlFor="ops-resolve-note">
                {t("platform.operations.tasks.resolveNote")}
              </label>
              <input
                id="ops-resolve-note"
                type="text"
                value={resolveNote}
                onChange={(event) => setResolveNote(event.target.value)}
              />
            </div>
            {mutation.error !== null ? (
              <PlatformErrorView state={mutation.error} t={t} />
            ) : null}
          </PlatformDialog>
        ) : null}

        {mutation.successKey !== "" && resolving === null ? (
          <p className="success">{t(mutation.successKey)}</p>
        ) : null}

        {tasks.length === 0 ? (
          <p className="muted">{t("platform.common.noResults")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("platform.operations.tasks.column.task")}</th>
                  <th>{t("platform.operations.tasks.column.queue")}</th>
                  <th>{t("platform.operations.tasks.column.exception")}</th>
                  <th>{t("platform.operations.tasks.column.message")}</th>
                  <th>{t("platform.operations.tasks.column.occurrences")}</th>
                  <th>{t("platform.operations.tasks.column.firstSeen")}</th>
                  <th>{t("platform.operations.tasks.column.lastSeen")}</th>
                  <th>{t("platform.operations.tasks.column.lastTaskId")}</th>
                  <th>{t("platform.operations.tasks.column.resolved")}</th>
                  <th>{t("platform.common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((row) => (
                  <tr key={row.id}>
                    <td data-label={t("platform.operations.tasks.column.task")}>
                      {row.task_name}
                    </td>
                    <td
                      data-label={t("platform.operations.tasks.column.queue")}
                    >
                      {orDash(row.queue)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.tasks.column.exception",
                      )}
                    >
                      {row.exception_class}
                    </td>
                    <td
                      data-label={t("platform.operations.tasks.column.message")}
                    >
                      {orDash(row.exception_message)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.tasks.column.occurrences",
                      )}
                    >
                      {row.occurrences}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.tasks.column.firstSeen",
                      )}
                    >
                      {formatDateTime(locale, row.first_seen_at)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.tasks.column.lastSeen",
                      )}
                    >
                      {formatDateTime(locale, row.last_seen_at)}
                    </td>
                    {/* ID пурра дар `title` мемонад — ҷадвал онро кӯтоҳ мекунад. */}
                    <td
                      data-label={t(
                        "platform.operations.tasks.column.lastTaskId",
                      )}
                      title={row.last_task_id}
                    >
                      {shortId(row.last_task_id)}
                    </td>
                    <td
                      data-label={t(
                        "platform.operations.tasks.column.resolved",
                      )}
                    >
                      {orDash(formatDateTime(locale, row.resolved_at))}
                    </td>
                    <td data-label={t("platform.common.actions")}>
                      {/*
                        Тугма барои сатри аллакай ҳалшуда низ дида мешавад:
                        `resolve_task_failure` ИДЕМПОТЕНТ аст ва сатри
                        ҳалшударо бетағйир бармегардонад — пинҳон кардани он
                        матритсаи маҳаллии иҷозат месохт. Вале НАҚШИ бе
                        `operations_manage` тугмаро умуман намебинад: он ҷо
                        матритса на маҳаллӣ, балки ҳамон реестри сервер аст.
                      */}
                      {canManage ? (
                        <button
                          type="button"
                          disabled={mutation.busy}
                          onClick={() => {
                            mutation.reset();
                            setResolveNote("");
                            setResolving(row);
                          }}
                        >
                          {t("platform.operations.tasks.action.resolve")}
                        </button>
                      ) : (
                        <span className="muted">
                          {t("platform.operations.tasks.resolveDenied")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PlatformPager
          page={taskPage}
          count={taskCount}
          pageSize={PLATFORM_PAGE_SIZE}
          onGo={(target) => setParam("tpage", String(target))}
          t={t}
        />
      </div>

      {/* ==================== 6. Саломатӣ ===================== */}
      <div className="bhop-section">
        <h2>{t("platform.operations.health.title")}</h2>
        <p className="notice">{t("platform.operations.health.notice")}</p>
        <p className="muted">{t("platform.operations.health.detailMatters")}</p>
        <button
          type="button"
          onClick={() => void loadHealth()}
          disabled={healthLoading}
        >
          <IconRefresh size={16} />
          {t("platform.operations.health.recheck")}
        </button>

        {healthError !== null ? (
          <PlatformErrorView state={healthError} t={t} />
        ) : null}
        {healthLoading ? (
          <p className="muted">{t("platform.common.loading")}</p>
        ) : null}

        {health !== null ? (
          <>
            <p className={health.degraded.length === 0 ? "success" : "warning"}>
              {health.degraded.length === 0
                ? t("platform.operations.health.statusHealthy")
                : `${t("platform.operations.health.statusDegraded")} · ${t(
                    "platform.operations.health.degradedList",
                  )}: ${health.degraded
                    .map((name) =>
                      platformStatusLabel(locale, "healthCheck", name),
                    )
                    .join(", ")}`}
            </p>
            <p className="muted">
              {t("platform.operations.health.checkedAt")}:{" "}
              {formatDateTime(locale, health.checked_at)}
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("platform.operations.health.check")}</th>
                    <th>{t("platform.operations.health.result")}</th>
                    <th>{t("platform.operations.health.detail")}</th>
                    <th>{t("platform.operations.health.latency")}</th>
                  </tr>
                </thead>
                <tbody>
                  {healthNames.map((name) => {
                    const check = health.checks[name];
                    if (check === undefined) return null;
                    return (
                      <tr key={name}>
                        <td data-label={t("platform.operations.health.check")}>
                          {platformStatusLabel(locale, "healthCheck", name)}
                        </td>
                        <td data-label={t("platform.operations.health.result")}>
                          {check.ok
                            ? t("platform.operations.health.ok")
                            : t("platform.operations.health.failed")}
                        </td>
                        {/*
                          `detail` ҳамеша чоп мешавад: маҳз он «ok»-и
                          ченнашударо аз «ok»-и ченшуда фарқ мекунад.
                        */}
                        <td data-label={t("platform.operations.health.detail")}>
                          {orDash(check.detail)}
                          {check.worker_count !== undefined ? (
                            <>
                              <br />
                              {t(
                                "platform.operations.health.workerCount",
                              )}: {check.worker_count}
                              {check.timeout_seconds !== undefined
                                ? ` · ${t("platform.operations.health.workerTimeout")}: ${
                                    check.timeout_seconds
                                  }`
                                : ""}
                              {/*
                                Ҳеҷ ваъдаи дурӯғ: сифр маънои «дар N сония
                                ҳеҷ кас ҷавоб надод»-ро дорад ва матн ҳаминро
                                ошкоро мегӯяд.
                              */}
                              {check.worker_count === 0 ? (
                                <p className="warning">
                                  {t("platform.operations.health.workerZero")}
                                </p>
                              ) : null}
                            </>
                          ) : null}
                        </td>
                        <td
                          data-label={t("platform.operations.health.latency")}
                        >
                          {check.latency_ms}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
