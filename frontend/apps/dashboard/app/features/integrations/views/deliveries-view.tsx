"use client";

// Саҳифаи ЖУРНАЛИ ТАҲВИЛ-и як endpoint (Phase 12).
//
// *** ДУ ДАРХОСТИ ҶУДО БАРОИ ТАҲВИЛҲО ***
// Ҷадвал ФИЛТРШУДА ва саҳифабандӣ мешавад (`status`, `event_code`), вале
// диаграммаи 7 рӯз бояд ҳамеша ҳамон маълумотро нишон диҳад — вагарна филтри
// «танҳо ноком» диаграммаро ба «100% нокомӣ» табдил медод ва он бемаъно
// мешуд. Аз ин рӯ диаграмма дархости ҶУДОи бе филтр дорад.
//
// *** ҚАРЗИ ОШКОР ***
// Backend endpoint-и ҷамъбасти рӯзона надорад, бинобар ин диаграмма аз 100
// таҳвили ОХИРИН сохта мешавад. Барои endpoint-и серҳаракат рӯзҳои кӯҳна
// нопурра мешаванд ва матни зери диаграмма маҳз ҳаминро мегӯяд.
//
// *** ЧАРО `replay` ТАНҲО БАРОИ НОКОМ ***
// Backend такрори таҳвили дар навбат ё endpoint-и хомӯшро бо `422
// webhook_replay_not_allowed` рад мекунад. Тугмаи ҳамеша фаъол корбарро ба
// хатои интизорнашаванда мебурд, бинобар ин UI ҳамон қоидаро такрор мекунад —
// вале қарори ниҳоӣ ҳамоно аз они сервер аст.

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { formatDate } from "@buildhub/i18n";
import type { WebhookDelivery, WebhookEndpoint } from "@buildhub/types";
import {
  WEBHOOK_DELIVERY_STATUSES,
  WEBHOOK_FAILED_STATUSES,
} from "@buildhub/types";
import { Button, IconRefresh } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { integrationNavTrail } from "../navigation";
import {
  DELIVERY_STATUS_TONES,
  DeliveryChartWithTable,
  EMPTY_TEXT,
  INTEGRATION_NAMESPACES,
  INTEGRATION_PERMISSIONS,
  IntegrationBadge,
  IntegrationBanner,
  IntegrationDetailRow,
  IntegrationEmptyState,
  IntegrationErrorState,
  IntegrationPageHeader,
  IntegrationPagination,
  IntegrationSection,
  IntegrationTable,
  countText,
  dateTimeText,
  durationText,
  eventNameKey,
  integrationRoutes,
  monoStyle,
  prettyJson,
  useIntegrationError,
  useIntegrationList,
  useIntegrationMutation,
  useIntegrationQuery,
  type DeliveryDayPoint,
  type IntegrationColumn,
} from "../shared";

/** Андозаи хониш барои диаграмма — ниг. қарзи ошкор дар боло. */
const CHART_PAGE_SIZE = 100;

/** Шумораи рӯзҳои диаграмма. */
const CHART_DAYS = 7;

const FAILED = new Set<string>(WEBHOOK_FAILED_STATUSES);

interface DeliveryFilters {
  status: string;
  event_code: string;
  [key: string]: string;
}

const DEFAULT_FILTERS: DeliveryFilters = { status: "", event_code: "" };

/**
 * Рӯзи маҳаллии `YYYY-MM-DD` аз сатри ISO.
 *
 * `toISOString().slice(0,10)` кор НАМЕКУНАД: он UTC медиҳад ва барои корбари
 * Душанбе (UTC+5) таҳвили соати 02:00 ба рӯзи ГУЗАШТА меафтод. Диаграммаи
 * «дирӯз ҳама чиз хуб буд» дар чунин ҳолат дурӯғ мебуд.
 */
function localDayKey(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const year = at.getFullYear();
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const day = String(at.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function IntegrationDeliveriesView({ endpointId }: { endpointId: string }) {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useIntegrationError();

  const canManage = hasPermission(INTEGRATION_PERMISSIONS.manageWebhooks);

  /**
   * Худи endpoint — барои сарлавҳа ва banner-и `disabled_by_failures`.
   *
   * Иҷозати он `manage_webhooks` аст, ки аз `view_deliveries` БАЛАНДТАР
   * мебошад. Аз ин рӯ дархост танҳо барои чунин корбар меравад ва нокомии он
   * саҳифаро НАМЕШИКАНАД: корманди дастгирӣ журналро бе сарлавҳаи бой мебинад.
   */
  const endpointQuery = useIntegrationQuery<WebhookEndpoint>(
    async () => client.integrations.webhooks.get(endpointId),
    { enabled: canManage, deps: [endpointId] }
  );

  const list = useIntegrationList<WebhookDelivery, DeliveryFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) =>
      client.integrations.webhooks.deliveries(endpointId, {
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status }),
        ...(params.event_code === "" ? {} : { event_code: params.event_code }),
      }),
  });

  // Дархости ҶУДО барои диаграмма — филтрҳои ҷадвал ба он таъсир намекунанд.
  const chartQuery = useIntegrationQuery(
    async () =>
      client.integrations.webhooks.deliveries(endpointId, {
        page: 1,
        page_size: CHART_PAGE_SIZE,
      }),
    { deps: [endpointId] }
  );

  const [replayed, setReplayed] = useState<string | null>(null);

  const replayMutation = useIntegrationMutation(
    async (deliveryId: string) => client.integrations.webhooks.replay(deliveryId),
    {
      onSuccess: () => {
        setReplayed(t("integrations.deliveries.replayQueued"));
        list.reload();
        chartQuery.reload();
      },
    }
  );

  const chartRows: DeliveryDayPoint[] = useMemo(() => {
    const rows = chartQuery.data?.results ?? [];
    const buckets = new Map<string, { succeeded: number; failed: number }>();

    // Ҳафт рӯзи охир ҳамеша дар диаграмма ҳастанд, ҳатто агар холӣ бошанд:
    // рӯзи «бе таҳвил» худаш маълумот аст (интегратсия истод?).
    const today = new Date();
    for (let offset = CHART_DAYS - 1; offset >= 0; offset -= 1) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const key = localDayKey(day.toISOString());
      buckets.set(key, { succeeded: 0, failed: 0 });
    }

    for (const delivery of rows) {
      const key = localDayKey(delivery.created_at);
      const bucket = buckets.get(key);
      if (bucket === undefined) continue;
      if (delivery.status === "succeeded") bucket.succeeded += 1;
      else if (FAILED.has(delivery.status)) bucket.failed += 1;
    }

    return [...buckets.entries()].map(([day, value]) => ({
      day,
      label: formatDate(locale, day),
      succeeded: value.succeeded,
      failed: value.failed,
    }));
  }, [chartQuery.data, locale]);

  const eventLabel = useCallback(
    (code: string) => {
      const key = eventNameKey(code);
      const label = t(key);
      return label === key ? code : label;
    },
    [t]
  );

  const columns: ReadonlyArray<IntegrationColumn<WebhookDelivery>> = [
    {
      key: "event",
      header: t("integrations.deliveries.event"),
      render: (row) => (
        <span className="stack" style={{ gap: 1 }}>
          <span>{eventLabel(row.event_code)}</span>
          <code style={monoStyle}>{row.event_code}</code>
        </span>
      ),
    },
    {
      key: "status",
      header: t("integrations.deliveries.status"),
      render: (row) => (
        <IntegrationBadge
          code={row.status}
          namespace={INTEGRATION_NAMESPACES.deliveryStatus}
          toneMap={DELIVERY_STATUS_TONES}
        />
      ),
    },
    {
      key: "attempts",
      header: t("integrations.deliveries.attempts"),
      numeric: true,
      render: (row) => countText(locale, row.attempt_count),
    },
    {
      key: "responseStatus",
      header: t("integrations.deliveries.responseStatus"),
      numeric: true,
      render: (row) =>
        row.response_status === null ? EMPTY_TEXT : countText(locale, row.response_status),
    },
    {
      key: "duration",
      header: t("integrations.deliveries.duration"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => durationText(locale, row.duration_ms, t("integrations.deliveries.ms")),
    },
    {
      key: "createdAt",
      header: t("integrations.deliveries.createdAt"),
      render: (row) => dateTimeText(locale, row.created_at),
    },
    {
      key: "replay",
      header: t("integrations.deliveries.replay"),
      render: (row) =>
        FAILED.has(row.status) ? (
          <Button
            variant="secondary"
            size="sm"
            className="bhin-focusable"
            icon={<IconRefresh size={14} />}
            data-action="replay"
            data-delivery={row.id}
            disabled={replayMutation.loading}
            onClick={() => void replayMutation.mutate(row.id)}
          >
            {t("integrations.deliveries.replay")}
          </Button>
        ) : (
          <span className="muted">{EMPTY_TEXT}</span>
        ),
    },
  ];

  const endpoint = endpointQuery.data;
  const fatal = list.error !== null && list.items.length === 0;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <IntegrationPageHeader
        title={t("integrations.deliveries.title")}
        subtitle={endpoint?.name ?? t("integrations.deliveries.subtitle")}
        backHref={integrationRoutes.webhooks}
        backLabel={t("integrations.nav.webhooks")}
        breadcrumbs={integrationNavTrail(`${integrationRoutes.webhooks}/${endpointId}/deliveries`).map(
          (item) => ({ label: t(item.labelKey), href: item.href ?? undefined })
        )}
        meta={
          endpoint === null || endpoint === undefined ? undefined : (
            <>
              <code style={monoStyle}>{endpoint.url}</code>
              <IntegrationBadge
                code={endpoint.status}
                namespace={INTEGRATION_NAMESPACES.webhookStatus}
              />
            </>
          )
        }
      />

      {endpoint?.status === "disabled_by_failures" ? (
        <IntegrationBanner
          tone="danger"
          testId="bhin-disabled-banner"
          title={t("integrations.webhooks.disabledTitle")}
          message={t("integrations.webhooks.disabledMessage")}
          hint={t("integrations.webhooks.disabledRecovery")}
        />
      ) : null}

      {replayed === null ? null : (
        <IntegrationBanner
          tone="info"
          role="status"
          testId="bhin-replay-notice"
          title={t("integrations.deliveries.replay")}
          message={replayed}
          hint={t("integrations.deliveries.replayHint")}
          action={
            <Button variant="ghost" size="sm" className="bhin-focusable" onClick={() => setReplayed(null)}>
              {t("integrations.common.action.close")}
            </Button>
          }
        />
      )}

      {replayMutation.error === null ? null : (
        <IntegrationErrorState
          compact
          variant={errors.isBusinessRule(replayMutation.error) ? "businessRule" : "error"}
          message={errors.message(replayMutation.error)}
          requestId={errors.requestId(replayMutation.error)}
        />
      )}

      {/* --- диаграммаи 7 рӯз + ҷадвали ҲАТМӢ --- */}
      {chartQuery.error === null ? (
        <IntegrationSection
          title={t("integrations.deliveries.chartTitle")}
          description={t("integrations.deliveries.chartSource")}
        >
          <DeliveryChartWithTable rows={chartRows} />
        </IntegrationSection>
      ) : null}

      {/* --- филтрҳо --- */}
      <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label className="stack" style={{ gap: 4, minWidth: 180 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>
            {t("integrations.deliveries.filterStatus")}
          </span>
          <select
            value={list.filters.status}
            data-filter="status"
            onChange={(event) => list.setFilters({ status: event.target.value })}
          >
            <option value="">{t("integrations.common.all")}</option>
            {WEBHOOK_DELIVERY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`${INTEGRATION_NAMESPACES.deliveryStatus}.${status}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="stack" style={{ gap: 4, minWidth: 220 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>
            {t("integrations.deliveries.filterEvent")}
          </span>
          <input
            type="search"
            value={list.filters.event_code}
            data-filter="event_code"
            autoComplete="off"
            onChange={(event) => list.setFilters({ event_code: event.target.value })}
          />
        </label>

        {list.hasActiveFilters ? (
          <Button variant="ghost" size="sm" className="bhin-focusable" onClick={list.clearFilters}>
            {t("integrations.common.clearFilters")}
          </Button>
        ) : null}
      </div>

      {fatal ? (
        <IntegrationErrorState
          variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : list.items.length === 0 && !list.loading ? (
        <IntegrationEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? undefined : t("integrations.deliveries.empty")}
          hint={list.hasActiveFilters ? undefined : t("integrations.deliveries.emptyHint")}
        />
      ) : (
        <>
          <IntegrationTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={t("integrations.deliveries.tableCaption")}
            loading={list.loading}
            renderDetails={(row) => (
              <dl
                className="stack"
                style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", margin: 0 }}
              >
                <IntegrationDetailRow label={t("integrations.deliveries.nextAttempt")}>
                  {row.next_attempt_at === null
                    ? EMPTY_TEXT
                    : dateTimeText(locale, row.next_attempt_at)}
                </IntegrationDetailRow>
                <IntegrationDetailRow label={t("integrations.deliveries.completedAt")}>
                  {row.completed_at === null ? EMPTY_TEXT : dateTimeText(locale, row.completed_at)}
                </IntegrationDetailRow>
                <IntegrationDetailRow label={t("integrations.deliveries.errorMessage")}>
                  {row.error_message === "" ? EMPTY_TEXT : row.error_message}
                </IntegrationDetailRow>
                <IntegrationDetailRow label={t("integrations.deliveries.responseSnippet")} mono>
                  {row.response_snippet === "" ? EMPTY_TEXT : row.response_snippet}
                </IntegrationDetailRow>
                <IntegrationDetailRow label={t("integrations.deliveries.headers")}>
                  {t("integrations.deliveries.headersHint")}
                </IntegrationDetailRow>
                <IntegrationDetailRow label={t("integrations.deliveries.payload")}>
                  <span className="stack" style={{ gap: 4 }}>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {t("integrations.deliveries.payloadHint")}
                    </span>
                    <pre className="bhin-code" data-testid="bhin-delivery-payload">
                      <code>{prettyJson(row.payload)}</code>
                    </pre>
                  </span>
                </IntegrationDetailRow>
              </dl>
            )}
          />
          <IntegrationPagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </>
      )}
    </div>
  );
}
