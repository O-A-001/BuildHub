"use client";

// Обунаҳои платформа (§21) — ҶАДВАЛИ ТАНҲО ХОНИШ.
//
// *** ЧАРО ИН ҶО ҲЕҶ ТУГМАИ МУТАТСИЯ НЕСТ ***
// Дар `apps/platform_admin/urls.py` ҳеҷ `change-plan/`, `cancel/` ё
// `reactivate/` вуҷуд НАДОРАД: онҳо танҳо дар сарҳади TENANT-ӣ
// (`/api/v1/subscriptions/**`) ҳастанд, зеро ҳар кадоми онҳо ба инвариантҳои
// молиявии `services_billing` такя мекунад ва `request.company` мехоҳад.
// Тугмае, ки ҳатман 404/405 мегирад, аз набудани тугма БАДТАР аст. Ба ҷои он
// ҳар сатр истиноди «Кушодани ширкат» дорад ва оператор амалро дар ҷои
// дурусти он иҷро мекунад.
//
// Тести компонентӣ маҳз ин набударо месанҷад: дар DOM ҳеҷ тугмаи мутатсия
// набояд бошад.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_SUBSCRIPTION_STATUSES,
  type PlatformSubscriptionFilters,
  type PlatformSubscriptionRow,
} from "@buildhub/types";
import { usePlatformAuth } from "../auth";
import { orDash } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { PlatformErrorView, PlatformPager } from "./pageStates";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "./urlFilters";

export function SubscriptionsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } = useUrlFilters("/subscriptions");

  const [rows, setRows] = useState<PlatformSubscriptionRow[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const filters = useMemo<PlatformSubscriptionFilters>(
    () => ({
      status: (params.get("status") ?? "") as PlatformSubscriptionFilters["status"],
      plan_code: params.get("plan_code") ?? "",
      trial: optionalFlag(params, "trial"),
      past_due: optionalFlag(params, "past_due"),
      search: params.get("q") ?? "",
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [page, params]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await client.platform.billing.subscriptions(filters);
      setRows(data.results);
      setCount(data.count);
    } catch (caught) {
      setRows([]);
      setCount(0);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, filters, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section>
      <h1>{t("platform.subscriptions.title")}</h1>
      <p className="muted">{t("platform.subscriptions.subtitle")}</p>
      <p className="notice">{t("platform.billing.readOnly")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="subs-search">{t("platform.subscriptions.searchLabel")}</label>
          <input
            id="subs-search"
            type="search"
            placeholder={t("platform.subscriptions.searchPlaceholder")}
            defaultValue={params.get("q") ?? ""}
            key={query}
            onBlur={(event) => setParam("q", event.target.value.trim())}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                setParam("q", event.currentTarget.value.trim());
              }
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="subs-status">{t("platform.subscriptions.filter.status")}</label>
          <select
            id="subs-status"
            value={params.get("status") ?? ""}
            onChange={(event) => setParam("status", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {PLATFORM_SUBSCRIPTION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {platformStatusLabel(locale, "subscriptionStatus", status)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="subs-plan">{t("platform.subscriptions.filter.planCode")}</label>
          <input
            id="subs-plan"
            type="text"
            defaultValue={params.get("plan_code") ?? ""}
            key={`plan-${query}`}
            onBlur={(event) => setParam("plan_code", event.target.value.trim())}
          />
        </div>

        <div className="field">
          <label htmlFor="subs-trial">{t("platform.subscriptions.filter.trial")}</label>
          <input
            id="subs-trial"
            type="checkbox"
            checked={params.get("trial") === "true"}
            onChange={(event) => setParam("trial", event.target.checked ? "true" : "")}
          />
        </div>

        <div className="field">
          <label htmlFor="subs-past-due">{t("platform.subscriptions.filter.pastDue")}</label>
          <input
            id="subs-past-due"
            type="checkbox"
            checked={params.get("past_due") === "true"}
            onChange={(event) => setParam("past_due", event.target.checked ? "true" : "")}
          />
          <span className="muted">{t("platform.subscriptions.filter.pastDueHint")}</span>
        </div>

        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}
      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}
      {!loading && error === null && rows.length === 0 ? (
        <p className="muted">{t("platform.common.noResults")}</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.subscriptions.column.company")}</th>
                <th>{t("platform.subscriptions.column.plan")}</th>
                <th>{t("platform.subscriptions.column.status")}</th>
                <th>{t("platform.subscriptions.column.billingPeriod")}</th>
                <th>{t("platform.subscriptions.column.trialEndsAt")}</th>
                <th>{t("platform.subscriptions.column.currentPeriodEnd")}</th>
                <th>{t("platform.subscriptions.column.renewal")}</th>
                <th>{t("platform.subscriptions.column.graceUntil")}</th>
                <th>{t("platform.subscriptions.column.mrr")}</th>
                <th>{t("platform.common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t("platform.subscriptions.column.company")}>
                    <Link href={`/companies/${row.company_id}`}>{row.company_name}</Link>
                  </td>
                  <td data-label={t("platform.subscriptions.column.plan")}>
                    {row.plan_name === ""
                      ? t("platform.subscriptions.noPlan")
                      : `${row.plan_name} (${row.plan_code})`}
                  </td>
                  <td data-label={t("platform.subscriptions.column.status")}>{platformStatusLabel(locale, "subscriptionStatus", row.status)}</td>
                  <td data-label={t("platform.subscriptions.column.billingPeriod")}>
                    {row.billing_period === ""
                      ? "—"
                      : platformStatusLabel(locale, "billingPeriod", row.billing_period)}
                  </td>
                  <td data-label={t("platform.subscriptions.column.trialEndsAt")}>{orDash(formatDateTime(locale, row.trial_ends_at))}</td>
                  <td data-label={t("platform.subscriptions.column.currentPeriodEnd")}>{orDash(formatDateTime(locale, row.current_period_end))}</td>
                  <td data-label={t("platform.subscriptions.column.renewal")}>
                    {row.cancel_at_period_end
                      ? t("platform.subscriptions.renewal.cancels")
                      : t("platform.subscriptions.renewal.auto")}
                  </td>
                  <td data-label={t("platform.subscriptions.column.graceUntil")}>{orDash(formatDateTime(locale, row.grace_until))}</td>
                  {/* Сатри `Decimal` АЙНАН — ҳеҷ табдили ададӣ. */}
                  <td data-label={t("platform.subscriptions.column.mrr")}>{row.mrr}</td>
                  <td data-label={t("platform.common.actions")}>
                    {/*
                      ЯГОНА амали дастрас. Ҳеҷ «бекор кардан»/«ивази план»:
                      сарҳади платформа онҳоро надорад.
                    */}
                    <Link href={`/companies/${row.company_id}`}>
                      {t("platform.billing.openCompany")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <PlatformPager
        page={page}
        count={count}
        pageSize={PLATFORM_PAGE_SIZE}
        onGo={goToPage}
        t={t}
      />
    </section>
  );
}
