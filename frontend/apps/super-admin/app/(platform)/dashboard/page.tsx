"use client";

// Саҳифаи асосии консол — метрикаҳои §16.
//
// *** ЧАРО ИН САҲИФА ДАРХОСТИ ХУДРО НАМЕФИРИСТАД ***
// `PlatformAuthProvider` ҳангоми барқарорсозии сессия аллакай
// `GET /platform/dashboard/`-ро даъват мекунад — маҳз он дарвозаи
// `platform.access`-ро месанҷад. Дархости дуюм ҳамон маълумотро мегирифт ва
// scope-и `platform_read`-ро бефоида мехӯрд. Тугмаи «Навсозӣ» онро ошкоро
// такрор мекунад, вақте ки оператор ҳамин хостааст.
//
// *** MRR/ARR АЙНАН ҲАМОН САТРИ СЕРВЕР ***
// Ҳеҷ `parseFloat`, ҳеҷ `Number()`, ҳеҷ форматкунӣ. `services_dashboard`
// плани солонаро ба 12 тақсим мекунад ва ҳосилро ба `Decimal(16,2)` гирд
// мекунад; ҳар табдили клиентӣ рақами ДИГАР месохт ва ҳисоботи платформа бо
// худаш баҳс мекард.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useState } from "react";
import { formatDateTime } from "@buildhub/i18n";
import { IconRefresh } from "@buildhub/ui";
import { usePlatformAuth } from "../../auth";
import { formatBytes } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import { BillingSummarySection } from "../../features/BillingSummarySection";
import { PlatformPageHeader } from "../../features/pageStates";
import { useLocale } from "../../locale";

export default function DashboardPage() {
  const { locale, t } = useLocale();
  const { me, client, refreshMe } = usePlatformAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const onRefresh = useCallback(async () => {
    setErrorKey(null);
    setRefreshing(true);
    try {
      await refreshMe();
    } catch (error) {
      setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setRefreshing(false);
    }
  }, [locale, refreshMe]);

  // `client` дар ин саҳифа истифода намешавад — снапшот аллакай дар `me`
  // аст. Истинод ошкоро «истеъмол» мешавад, то lint майдони бекорро
  // нишон надиҳад ва хонанда бифаҳмад, ки ин қасдан аст.
  void client;

  if (me === null) return null;
  const { dashboard } = me;

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.dashboard.title")}
        subtitle={t("platform.dashboard.subtitle")}
        meta={
          <span>
            {t("platform.dashboard.generatedAt")}: {formatDateTime(locale, dashboard.generated_at)}
          </span>
        }
        actions={
          <button type="button" onClick={() => void onRefresh()} disabled={refreshing}>
            <IconRefresh size={16} />
            {refreshing ? t("platform.common.loading") : t("platform.common.action.refresh")}
          </button>
        }
      />

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      <h2>{t("platform.dashboard.companies.title")}</h2>
      <div className="cards">
        <div className="card">
          {t("platform.dashboard.companies.total")}
          <span className="value">{dashboard.companies.total}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.companies.active")}
          <span className="value">{dashboard.companies.active}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.subscriptions.trial")}
          <span className="value">{dashboard.subscriptions.trial}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.companies.suspended")}
          <span className="value">{dashboard.companies.suspended}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.companies.pending")}
          <span className="value">{dashboard.companies.pending}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.companies.archived")}
          <span className="value">{dashboard.companies.archived}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.companies.new30d")}
          <span className="value">{dashboard.new_companies_30d}</span>
        </div>
      </div>

      <h2>{t("platform.dashboard.subscriptions.title")}</h2>
      <div className="cards">
        <div className="card">
          {t("platform.dashboard.subscriptions.total")}
          <span className="value">{dashboard.subscriptions.total}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.subscriptions.active")}
          <span className="value">{dashboard.subscriptions.active}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.subscriptions.pastDue")}
          <span className="value">{dashboard.subscriptions.past_due}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.subscriptions.gracePeriod")}
          <span className="value">{dashboard.subscriptions.grace_period}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.subscriptions.cancelled")}
          <span className="value">{dashboard.subscriptions.cancelled}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.subscriptions.expired")}
          <span className="value">{dashboard.subscriptions.expired}</span>
        </div>
      </div>

      <h2>{t("platform.dashboard.revenue.title")}</h2>
      <p className="muted">{t("platform.dashboard.revenue.serverComputed")}</p>
      <div className="cards">
        <div className="card">
          {t("platform.dashboard.revenue.mrr")}
          {/*
            Сатри сервер АЙНАН чоп мешавад. Асъор ҳамчун унсури ҷудо меистад,
            то ҳеҷ гоҳ ба худи рақам часпида нашавад ва тест қимати хомро
            дида тавонад.
          */}
          <span className="value">
            {dashboard.mrr} {dashboard.currency}
          </span>
          <span className="muted">{t("platform.dashboard.revenue.mrrHint")}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.revenue.arr")}
          <span className="value">
            {dashboard.arr} {dashboard.currency}
          </span>
          <span className="muted">{t("platform.dashboard.revenue.arrHint")}</span>
        </div>
      </div>

      {/*
        Бахши «Биллинг» дархости ХУДРО дорад (`billing/summary/`) ва
        `platform.billing_manage` мехоҳад — нақши `support` онро надорад.
        Компонент дар он ҳолат `null` бармегардонад ва саҳифаи асосии
        оператори дастгирӣ бетағйир мемонад (ниг. docstring-и компонент).
      */}
      <BillingSummarySection />

      <h2>{t("platform.dashboard.usage.title")}</h2>
      <div className="cards">
        <div className="card">
          {t("platform.dashboard.usage.activeUsers")}
          <span className="value">{dashboard.active_users}</span>
          <span className="muted">{t("platform.dashboard.usage.activeUsersHint")}</span>
        </div>
        <div className="card">
          {t("platform.dashboard.usage.storage")}
          <span className="value">{formatBytes(dashboard.storage_bytes, t, locale)}</span>
        </div>
      </div>
    </section>
  );
}
