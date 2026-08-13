"use client";

// Бахши «Биллинг» дар саҳифаи асосӣ — `GET /platform/billing/summary/` (§21).
//
// *** ЧАРО БАХШИ ҶУДО, НА ҚИСМИ СНАПШОТИ `dashboard` ***
// `GET /platform/dashboard/` дарвозаи `platform.access` дорад ва ҲАР се нақш
// онро мебинанд. `billing/summary/` бошад `platform.billing_manage` мехоҳад —
// нақши `support` онро НАДОРАД. Ҳамроҳ кардани ин ду ба як дархост маънои
// онро медошт, ки оператори дастгирӣ дар ҳар кушоиши консол 403 мегирад ва
// саҳифаи асосии ӯ вайрон менамояд. Бахш алоҳида бор мешавад ва ҳангоми
// набудани ҳақ ХОМӮШОНА пинҳон мемонад — ин ҳолати ОДДИИ нақш аст, на хато.
//
// *** ЧАРО ҲЕҶ РАҚАМ ИН ҶО ҲИСОБ НАМЕШАВАД ***
// `arr = mrr × 12` ва тақсими плани солона ба 12 дар `services_platform_billing`
// мезиянд ва ба `Decimal(16, 2)` гирд карда мешаванд. Ҳар табдили клиентӣ
// (`parseFloat("41250.10") * 12`) рақами ДИГАР месохт ва ду экрани ҳамон
// платформа бо ҳам баҳс мекарданд.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { formatDateTime } from "@buildhub/i18n";
import type { PlatformBillingSummary } from "@buildhub/types";
import { usePlatformAuth } from "../auth";
import { useLocale } from "../locale";

export function BillingSummarySection(): React.ReactElement | null {
  const { locale, t } = useLocale();
  const { client, hasPlatformPermission } = usePlatformAuth();
  const [summary, setSummary] = useState<PlatformBillingSummary | null>(null);

  const canSee = hasPlatformPermission("platform.billing_manage");

  useEffect(() => {
    if (!canSee) return;
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const data = await client.platform.billing.summary();
        if (!cancelled) setSummary(data);
      } catch {
        // Ҷамъбаст маълумоти ЁРИРАСОН аст: хатои он набояд саҳифаи асосиро
        // бо огоҳиномаи сурх пур кунад. Бахш танҳо намоён намешавад ва
        // оператор ҳамаи метрикаҳои дигарро мебинад.
        if (!cancelled) setSummary(null);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [canSee, client]);

  if (!canSee || summary === null) return null;

  return (
    <>
      <h2>{t("platform.billing.title")}</h2>
      <p className="muted">{t("platform.billing.summary.serverComputed")}</p>
      <p className="muted">
        {t("platform.billing.summary.period")}:{" "}
        {formatDateTime(locale, summary.period_start)} —{" "}
        {formatDateTime(locale, summary.period_end)}
      </p>

      <div className="cards">
        <div className="card">
          {t("platform.billing.summary.mrr")}
          {/* Сатри сервер АЙНАН; асъор унсури ҶУДО мемонад. */}
          <span className="value">
            {summary.mrr} {summary.currency}
          </span>
        </div>
        <div className="card">
          {t("platform.billing.summary.arr")}
          <span className="value">
            {summary.arr} {summary.currency}
          </span>
        </div>
        <div className="card">
          {t("platform.billing.summary.activeSubscriptions")}
          <span className="value">{summary.active_subscriptions}</span>
        </div>
        <div className="card">
          {t("platform.billing.summary.trialsEnding")}
          <span className="value">{summary.trials_ending}</span>
          <span className="muted">
            {t("platform.billing.summary.trialsEndingHint")} (
            {summary.trials_ending_window_days} {t("platform.unit.day")})
          </span>
        </div>
        <div className="card">
          {t("platform.billing.summary.overdueInvoices")}
          <span className="value">{summary.overdue_invoices.count}</span>
          <span className="muted">
            {t("platform.billing.summary.amount")}: {summary.overdue_invoices.amount}{" "}
            {summary.currency}
          </span>
        </div>
        <div className="card">
          {t("platform.billing.summary.paidThisMonth")}
          <span className="value">{summary.paid_this_month.count}</span>
          <span className="muted">
            {t("platform.billing.summary.amount")}: {summary.paid_this_month.amount}{" "}
            {summary.currency}
          </span>
        </div>
        <div className="card">
          {t("platform.billing.summary.churn")}
          <span className="value">{summary.churn_count}</span>
        </div>
      </div>

      <p>
        <Link href="/invoices">{t("platform.invoices.title")}</Link>{" "}
        <Link href="/subscriptions">{t("platform.subscriptions.title")}</Link>{" "}
        <Link href="/payments">{t("platform.payments.title")}</Link>
      </p>
    </>
  );
}
