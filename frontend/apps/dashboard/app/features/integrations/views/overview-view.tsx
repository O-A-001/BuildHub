"use client";

// Саҳифаи ҶАМЪБАСТИ маркази интегратсия (Phase 12).
//
// *** ЯК ДАРХОСТ, НА ҶАМЪИ РӮЙХАТҲО ***
// Нусхаи аввали ин саҳифа рақамҳоро дар КЛИЕНТ мешумурд: он барои ҳар endpoint
// як `deliveries/` мезад ва танҳо 100 сатри охиринро медид — барои ширкати
// серҳаракат рақам камтар аз ҳақиқат мешуд ва шумораи дархост аз шумораи
// endpoint вобаста буд. `GET /integrations/overview/` ҳамаро дар ҲАШТ
// `aggregate` меорад, бинобар ин ҳамаи он ҳисоб ҲАЗФ шуд.
//
// *** ҲЕҶ РАҚАМ ДАР КЛИЕНТ АЗ НАВ ҲИСОБ НАМЕШАВАД ***
// `deliveries_24h.total` ба ҷамъи майдонҳои дигар баробар НЕСТ (`dropped`
// сутуни худро надорад — ниг. `services_overview._delivery_window`).
// «Ислоҳи» он дар UI танҳо рақами дурӯғ месохт.
//
// Иҷозати `overview` маҳз `integration.view`-и ПАСТ аст: ҷавоб танҳо рақамҳо
// ва номи объектҳо дорад, ҳеҷ сирр ва ҳеҷ суроға.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { IntegrationAttentionItem, IntegrationOverview } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { integrationNavTrail } from "../navigation";
import { IntegrationConnectionsSection } from "./connections-section";
import {
  DeliveryChartWithTable,
  EMPTY_TEXT,
  INTEGRATION_PERMISSIONS,
  IntegrationBadge,
  IntegrationBanner,
  IntegrationEmptyState,
  IntegrationErrorState,
  IntegrationLoadingState,
  IntegrationPageHeader,
  IntegrationSection,
  IntegrationStatCard,
  countText,
  dateText,
  dateTimeText,
  deliveriesRoute,
  integrationRoutes,
  useIntegrationError,
  useIntegrationQuery,
  type DeliveryDayPoint,
  type IntegrationTone,
} from "../shared";

/** Сатҳи ҷиддият -> оҳанг. Коди ношинос ба `neutral` меафтад. */
const SEVERITY_TONES: Readonly<Record<string, IntegrationTone>> = {
  critical: "danger",
  warning: "warning",
  info: "info",
};

/**
 * Коди мушкил -> калиди тарҷума.
 *
 * Коди НАВИ backend саҳифаро НАМЕШИКАНАД: он ба `integrations.attention.unknown`
 * меафтад ва номи объект ҳамоно дида мешавад — ҳамон қоидаи §127.
 */
const ATTENTION_KEYS: Readonly<Record<string, string>> = {
  webhook_disabled_by_failures: "integrations.attention.webhook_disabled_by_failures",
  api_key_expiring_soon: "integrations.attention.api_key_expiring_soon",
  delivery_exhausted: "integrations.attention.delivery_exhausted",
};

/** Рақами `context` ҳамчун адад; ҳар чизи дигар — `null`. */
function contextNumber(item: IntegrationAttentionItem, key: string): number | null {
  const value = item.context[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function IntegrationsOverviewView() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useIntegrationError();

  const canWebhooks = hasPermission(INTEGRATION_PERMISSIONS.manageWebhooks);
  const canDeliveries = hasPermission(INTEGRATION_PERMISSIONS.viewDeliveries);

  const query = useIntegrationQuery<IntegrationOverview>(async () =>
    client.integrations.overview.get()
  );

  const { data } = query;

  if (query.loading && data === null) {
    return <IntegrationLoadingState variant="panel" rows={6} />;
  }

  if (data === null) {
    return (
      <IntegrationErrorState
        variant={
          errors.isFeatureLocked(query.error)
            ? "feature_locked"
            : errors.isForbidden(query.error)
              ? "forbidden"
              : "error"
        }
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={errors.isFeatureLocked(query.error) ? undefined : query.reload}
      />
    );
  }

  const disabledCount = data.webhooks.disabled_by_failures;

  // Диаграмма маълумоти СЕРВЕРРО мегирад — ҳеҷ гурӯҳбандии клиентӣ, ҳеҷ
  // ҳисоби минтақаи вақт. `failed` дар ҷавоб аллакай `failed` + `exhausted` аст.
  const chartRows: DeliveryDayPoint[] = data.deliveries_7d.map((point) => ({
    day: point.date,
    // `point.date` сатри `YYYY-MM-DD` аст ва ҳамчун САНА форматшуда мешавад —
    // ҳеҷ табдили минтақаи вақт, вагарна рӯзи сервер як зина мелағжид.
    label: dateText(locale, point.date, point.date),
    succeeded: point.succeeded,
    failed: point.failed,
  }));

  return (
    <div className="stack" style={{ gap: 16 }}>
      <IntegrationPageHeader
        title={t("integrations.overview.title")}
        subtitle={t("integrations.overview.subtitle")}
        breadcrumbs={integrationNavTrail(integrationRoutes.overview).map((item) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
        meta={
          <>
            <span>
              {t("integrations.overview.lastDelivery")}:{" "}
              {dateTimeText(locale, data.last_delivery_at)}
            </span>
            <span>
              {t("integrations.overview.lastFailure")}:{" "}
              {dateTimeText(locale, data.last_failure_at)}
            </span>
          </>
        }
      />

      {/*
        Banner-и `disabled_by_failures` БОЛОИ ҳама чиз меистад ва `role="alert"`
        дорад: ин ягона хабарест, ки маънои «маълумот ҲОЗИР гум мешавад»-ро
        дорад ва корбар набояд онро дар зери рақамҳо пайдо кунад.
      */}
      {disabledCount > 0 ? (
        <IntegrationBanner
          tone="danger"
          testId="bhin-disabled-banner"
          title={t("integrations.webhooks.disabledTitle")}
          message={t("integrations.overview.disabledWarning")}
          hint={t("integrations.webhooks.disabledRecovery")}
          action={
            <Link className="bhin-focusable" href={integrationRoutes.webhooks}>
              {t("integrations.overview.disabledWarningAction")}
            </Link>
          }
        />
      ) : null}

      <div className="bhin-metrics">
        <IntegrationStatCard
          testId="bhin-stat-keys"
          label={t("integrations.overview.activeKeys")}
          value={countText(locale, data.api_keys.active)}
          hint={t("integrations.overview.activeKeysHint")}
        />
        <IntegrationStatCard
          testId="bhin-stat-expiring"
          label={t("integrations.overview.expiringKeys")}
          value={countText(locale, data.api_keys.expiring_soon)}
          hint={t("integrations.overview.expiringKeysHint")}
        />
        <IntegrationStatCard
          testId="bhin-stat-endpoints"
          label={t("integrations.overview.activeEndpoints")}
          value={countText(locale, data.webhooks.active)}
          hint={t("integrations.overview.activeEndpointsHint")}
        />
        <IntegrationStatCard
          testId="bhin-stat-succeeded"
          label={t("integrations.overview.succeeded24h")}
          value={countText(locale, data.deliveries_24h.succeeded)}
          hint={t("integrations.overview.deliveriesHint")}
        />
        <IntegrationStatCard
          testId="bhin-stat-failed"
          label={t("integrations.overview.failed24h")}
          value={countText(locale, data.deliveries_24h.failed)}
          hint={t("integrations.overview.deliveriesHint")}
        />
        <IntegrationStatCard
          testId="bhin-stat-pending"
          label={t("integrations.overview.pending24h")}
          value={countText(locale, data.deliveries_24h.pending)}
          hint={t("integrations.overview.deliveriesHint")}
        />
        <IntegrationStatCard
          testId="bhin-stat-disabled"
          label={t("integrations.overview.disabledEndpoints")}
          value={countText(locale, disabledCount)}
          hint={disabledCount > 0 ? t("integrations.webhooks.disabledMessage") : undefined}
        />
      </div>

      {/* --- диаграммаи 7 рӯз + ҷадвали ҲАТМӢ (§124) --- */}
      {chartRows.length > 0 ? (
        <IntegrationSection title={t("integrations.deliveries.chartTitle")}>
          <DeliveryChartWithTable rows={chartRows} />
        </IntegrationSection>
      ) : null}

      {/* --- рӯйхати «диққат талаб мекунад» --- */}
      <IntegrationSection title={t("integrations.attention.title")}>
        {data.attention.length === 0 ? (
          <IntegrationEmptyState
            compact
            title={t("integrations.attention.empty")}
            hint={t("integrations.attention.emptyHint")}
          />
        ) : (
          <ul
            className="stack"
            data-testid="bhin-attention"
            style={{ margin: 0, paddingLeft: 0, listStyle: "none", gap: 8 }}
          >
            {data.attention.map((item) => {
              const key = ATTENTION_KEYS[item.code] ?? "integrations.attention.unknown";
              const failures = contextNumber(item, "consecutive_failures");
              const attempts = contextNumber(item, "attempt_count");
              const daysLeft = contextNumber(item, "days_left");
              const isEndpoint = item.object_type === "WebhookEndpoint";
              return (
                <li
                  key={`${item.code}-${item.object_id}`}
                  data-attention={item.code}
                  data-object={item.object_id}
                  className="stack"
                  style={{ gap: 4 }}
                >
                  <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    {/* §28: сатҳ матни ХУДРО дорад, на танҳо ранг. */}
                    <IntegrationBadge
                      code={item.severity}
                      namespace="integrations.attentionSeverity"
                      toneMap={SEVERITY_TONES}
                    />
                    <span style={{ fontWeight: 600 }}>{item.object_label || EMPTY_TEXT}</span>
                  </span>
                  <span style={{ fontSize: 13 }}>{t(key)}</span>
                  {/* Рақамҳо аз `context`-и СЕРВЕР — ҳеҷ ҳисоби клиентӣ. */}
                  <span className="muted" style={{ fontSize: 12 }}>
                    {failures === null
                      ? null
                      : `${t("integrations.attention.failures")}: ${countText(locale, failures)}`}
                    {attempts === null
                      ? null
                      : `${t("integrations.attention.attempts")}: ${countText(locale, attempts)}`}
                    {daysLeft === null
                      ? null
                      : `${t("integrations.attention.daysLeft")}: ${countText(locale, daysLeft)}`}
                  </span>
                  {isEndpoint && canDeliveries ? (
                    <Link className="bhin-focusable" href={deliveriesRoute(item.object_id)}>
                      {t("integrations.nav.deliveries")}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </IntegrationSection>

      {/* --- пайвандҳои provider (§W2-E) --- */}
      <IntegrationConnectionsSection />

      {/* --- бахшҳо --- */}
      <IntegrationSection
        title={t("integrations.overview.quickLinks")}
        description={t("integrations.overview.docsHint")}
      >
        <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 6 }}>
          {hasPermission(INTEGRATION_PERMISSIONS.manageApiKeys) ? (
            <li>
              <Link className="bhin-focusable" href={integrationRoutes.apiKeys}>
                {t("integrations.nav.apiKeys")}
              </Link>
            </li>
          ) : null}
          {canWebhooks || canDeliveries ? (
            <li>
              <Link className="bhin-focusable" href={integrationRoutes.webhooks}>
                {t("integrations.nav.webhooks")}
              </Link>
            </li>
          ) : null}
          <li>
            <Link className="bhin-focusable" href={integrationRoutes.docs}>
              {t("integrations.nav.docs")}
            </Link>
          </li>
        </ul>
      </IntegrationSection>
    </div>
  );
}
