"use client";

// Саҳифаи «Аналитика»-и консоли платформа — `GET /platform/analytics/`.
//
// *** ЯТИМИ ПӮШИДАШУДА ***
// Сарҳад аз Phase 11.32 пурра навишта, тестшуда ва дар `openapi.yaml` буд,
// вале ҳеҷ файли мизоҷ онро намедонист: дар `packages/api-client/src/platform`
// файли analytics набуд ва `grep analytics` дар `apps/super-admin` сифр медод.
// Тести қарордоди домен ҳамон қарзро ОШКОРО сабт карда буд. Phase 17 онро
// мебандад.
//
// *** ҲЕҶ КИТОБХОНАИ ДИАГРАММА, ҶАДВАЛИ ҲАТМӢ ***
// Қоидаи лоиҳа: SVG-и дастӣ (`MonthBars`) ва дар паҳлӯи ҲАР диаграмма
// ҷадвали рақамӣ. Ҷуфт дар `MonthSeries` баста шудааст, то ҷадвал фаромӯш
// нашавад.
//
// *** ҲЕҶ ҲИСОБИ ПУЛ ДАР МИЗОҶ ***
// `mrr`/`arr` сатри `Decimal(16, 2)`-и сервер мебошанд ва АЙНАН чоп мешаванд.
// Диаграммаҳо ТАНҲО аз қаторҳои ададӣ (`count`) сохта мешаванд —
// `parseFloat("41250.10") × 12` дар ҳисоботи молиявӣ рақами дигар медод.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { formatDateTime } from "@buildhub/i18n";
import {
  PLATFORM_ANALYTICS_DEFAULT_MONTHS,
  PLATFORM_ANALYTICS_MAX_MONTHS,
  PLATFORM_ANALYTICS_MIN_MONTHS,
  type PlatformAnalytics,
} from "@buildhub/types";
import { IconRefresh } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { MonthSeries } from "./MonthBars";
import { PlatformErrorView, PlatformPageHeader } from "./pageStates";
import { useUrlFilters } from "./urlFilters";

/**
 * Тирезаҳои ТАЙЁР (моҳ) — ҳама дар ҳудуди `MIN_MONTHS..MAX_MONTHS`.
 *
 * Майдони озод дархости ҳатман 400-гирандаро иҷозат медод ва як «тир»-и
 * throttle-и `platform_read`-ро бефоида месӯхт.
 */
const MONTH_CHOICES = [
  3,
  6,
  PLATFORM_ANALYTICS_DEFAULT_MONTHS,
  24,
  PLATFORM_ANALYTICS_MAX_MONTHS,
];

function monthsOf(params: URLSearchParams): number {
  const raw = Number(
    params.get("months") ?? String(PLATFORM_ANALYTICS_DEFAULT_MONTHS),
  );
  if (!Number.isInteger(raw)) return PLATFORM_ANALYTICS_DEFAULT_MONTHS;
  return raw >= PLATFORM_ANALYTICS_MIN_MONTHS &&
    raw <= PLATFORM_ANALYTICS_MAX_MONTHS
    ? raw
    : PLATFORM_ANALYTICS_DEFAULT_MONTHS;
}

export function AnalyticsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { params, setParam } = useUrlFilters("/analytics");

  const months = monthsOf(params);
  const [data, setData] = useState<PlatformAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await client.platform.analytics.get({ months }));
    } catch (caught) {
      setData(null);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, locale, months]);

  useEffect(() => {
    void load();
  }, [load]);

  /**
   * Матни conversion — СЕ ҳолати ҷудо.
   *
   * `rate === null` («ҳанӯз ҳеҷ trial набуд») аз `rate === 0` («буданд, вале
   * ҳеҷ кадоме нагузашт») ҷудост. Як матн барои ҳарду ба хулосаи нодурусти
   * фурӯш мебурд — маҳз ин фарқ дар `services_analytics` низ ошкоро навишта
   * шудааст.
   */
  const conversionNote = useMemo(() => {
    if (data === null) return "";
    if (data.trial_conversion.rate === null)
      return t("platform.analytics.conversion.empty");
    if (data.trial_conversion.rate === 0)
      return t("platform.analytics.conversion.zero");
    return "";
  }, [data, t]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.analytics.title")}
        subtitle={t("platform.analytics.subtitle")}
      />
      <p className="notice">{t("platform.analytics.notice")}</p>
      <p className="muted">{t("platform.analytics.chartHint")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="analytics-months">
            {t("platform.analytics.window")}
          </label>
          <select
            id="analytics-months"
            value={String(months)}
            onChange={(event) => setParam("months", event.target.value)}
          >
            {MONTH_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
          <span className="muted">{t("platform.analytics.windowHint")}</span>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}>
          <IconRefresh size={16} />
          {t("platform.analytics.refresh")}
        </button>
      </div>

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}
      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {data !== null ? (
        <>
          <p className="muted">
            {t("platform.analytics.generatedAt")}:{" "}
            {formatDateTime(locale, data.generated_at)}
          </p>

          {/* ---------------- даромад ---------------- */}
          <div className="bhop-section">
            <h2>{t("platform.analytics.revenue.title")}</h2>
            <div className="cards">
              <div className="card">
                <span>{t("platform.analytics.revenue.mrr")}</span>
                {/* Сатри `Decimal` АЙНАН — ҳеҷ табдили ададӣ. */}
                <span className="value">
                  {data.mrr} {data.currency}
                </span>
              </div>
              <div className="card">
                <span>{t("platform.analytics.revenue.arr")}</span>
                <span className="value">
                  {data.arr} {data.currency}
                </span>
              </div>
              <div className="card">
                <span>
                  {t("platform.analytics.revenue.activeSubscriptions")}
                </span>
                <span className="value">{data.active_subscriptions}</span>
              </div>
              <div className="card">
                <span>{t("platform.analytics.revenue.overdueInvoices")}</span>
                <span className="value">{data.overdue_invoices}</span>
                <span className="muted">
                  {t("platform.analytics.revenue.overdueHint")}
                </span>
              </div>
            </div>
          </div>

          {/* ---------------- қаторҳои моҳона ---------------- */}
          <MonthSeries
            title={t("platform.analytics.companies.title")}
            points={data.companies_by_month}
            emptyLabel={t("platform.analytics.noData")}
            monthLabel={t("platform.analytics.month")}
            valueLabel={t("platform.analytics.companies.column")}
          />
          <MonthSeries
            title={t("platform.analytics.subscriptions.title")}
            points={data.subscriptions_by_month}
            emptyLabel={t("platform.analytics.noData")}
            monthLabel={t("platform.analytics.month")}
            valueLabel={t("platform.analytics.subscriptions.column")}
          />
          <MonthSeries
            title={t("platform.analytics.churn.title")}
            hint={t("platform.analytics.churn.hint")}
            points={data.churn_by_month}
            emptyLabel={t("platform.analytics.noData")}
            monthLabel={t("platform.analytics.month")}
            valueLabel={t("platform.analytics.churn.column")}
          />

          {/* ---------------- conversion ---------------- */}
          <div className="bhop-section">
            <h2>{t("platform.analytics.conversion.title")}</h2>
            <p className="muted">{t("platform.analytics.conversion.hint")}</p>
            {conversionNote !== "" ? (
              <p className="warning">{conversionNote}</p>
            ) : null}
            <dl className="kv">
              <dt>{t("platform.analytics.conversion.cohort")}</dt>
              <dd>{data.trial_conversion.cohort}</dd>
              <dt>{t("platform.analytics.conversion.converted")}</dt>
              <dd>{data.trial_conversion.converted}</dd>
              <dt>{t("platform.analytics.conversion.rate")}</dt>
              {/*
                `null` ҳеҷ гоҳ ҳамчун `0` чоп намешавад — «—» мегӯяд «ҳисоб
                нашуд», на «сифр».
              */}
              <dd>
                {data.trial_conversion.rate === null
                  ? "—"
                  : `${data.trial_conversion.rate}%`}
              </dd>
              <dt>{t("platform.analytics.conversion.windowStart")}</dt>
              <dd>
                {formatDateTime(locale, data.trial_conversion.window_start)}
              </dd>
            </dl>
          </div>

          {/* ---------------- тақсими планҳо ---------------- */}
          <div className="bhop-section">
            <h2>{t("platform.analytics.plans.title")}</h2>
            {data.plan_distribution.length === 0 ? (
              <p className="muted">{t("platform.analytics.noData")}</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("platform.analytics.plans.column.plan")}</th>
                      <th>{t("platform.analytics.plans.column.count")}</th>
                      <th>{t("platform.analytics.plans.column.mrr")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.plan_distribution.map((row) => (
                      <tr key={row.plan_code}>
                        <td
                          data-label={t("platform.analytics.plans.column.plan")}
                        >
                          {row.plan_name === "" ? row.plan_code : row.plan_name}
                        </td>
                        <td
                          data-label={t(
                            "platform.analytics.plans.column.count",
                          )}
                        >
                          {row.count}
                        </td>
                        {/* Ҳиссаи MRR сатри `Decimal` аст. */}
                        <td
                          data-label={t("platform.analytics.plans.column.mrr")}
                        >
                          {row.mrr}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ---------------- тақсими истифода ---------------- */}
          <div className="bhop-section">
            <h2>{t("platform.analytics.usage.title")}</h2>
            <p className="muted">{t("platform.analytics.usage.hint")}</p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("platform.analytics.usage.column.metric")}</th>
                    <th>{t("platform.analytics.usage.column.companies")}</th>
                    <th>{t("platform.analytics.usage.column.total")}</th>
                    <th>{t("platform.analytics.usage.column.average")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.usage_distribution.map((row) => (
                    <tr key={row.metric}>
                      {/*
                        Номи метрика аз реестри `saas.*` меояд — ҳамон
                        `name_key`-и `limit_registry.py`. Нусхаи он дар
                        `platform.*` маънои онро медошт, ки саҳифаи нархномаи
                        МУШТАРӢ ва панели ОПЕРАТОР як ҳудудро ду хел меноманд.
                      */}
                      <td
                        data-label={t("platform.analytics.usage.column.metric")}
                      >
                        {t(`saas.limits.${row.metric}.name`)}
                      </td>
                      <td
                        data-label={t(
                          "platform.analytics.usage.column.companies",
                        )}
                      >
                        {row.companies}
                      </td>
                      <td
                        data-label={t("platform.analytics.usage.column.total")}
                      >
                        {row.total}
                      </td>
                      <td
                        data-label={t(
                          "platform.analytics.usage.column.average",
                        )}
                      >
                        {row.average}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
