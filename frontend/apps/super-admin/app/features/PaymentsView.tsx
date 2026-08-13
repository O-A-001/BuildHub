"use client";

// Пардохтҳои платформа (§21) — ҶАДВАЛИ ТАНҲО ХОНИШ.
//
// *** ДУ ҚАРОРИ АМНИЯТИИ ИН ЭКРАН ***
//
// 1. `external_id` МАСКШУДА чоп мешавад (`maskTail`). Он идентификатори
//    дафтари provider аст ва барои таҳқиқи replay лозим мешавад, вале ҷадвали
//    пардохтҳо дар экрани муштараки утоқи дастгирӣ кушода мемонад ва зуд-зуд
//    ба скриншот меафтад. Аломатҳои охир барои муқоиса бо дафтар кофианд.
// 2. `provider === "manual"` нишонаи ОШКОР мегирад. `ManualProvider` ягона
//    татбиқи ҷорист ва он маънои «пардохт ДАСТӢ сабт шуд»-ро дорад, на
//    тасдиқи бонк. Бе нишона оператор рақами дастӣ воридшударо ҳамчун ҳуҷҷати
//    расмӣ мехонд ва ҳисобномаро «пардохтшуда» мешумурд.
//
// Ҳеҷ секрет (токен, калиди webhook, имзо) дар ин экран нест ва ҳеҷ гоҳ
// набояд бошад: serializer онҳоро умуман намефиристад.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_PAYMENT_PROVIDERS,
  PLATFORM_PAYMENT_STATUSES,
  type PlatformPaymentFilters,
  type PlatformPaymentRow,
} from "@buildhub/types";
import { usePlatformAuth } from "../auth";
import { maskTail, orDash } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { PlatformErrorView, PlatformPager } from "./pageStates";
import { PLATFORM_PAGE_SIZE, useUrlFilters } from "./urlFilters";

export function PaymentsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } = useUrlFilters("/payments");

  const [rows, setRows] = useState<PlatformPaymentRow[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const filters = useMemo<PlatformPaymentFilters>(
    () => ({
      status: (params.get("status") ?? "") as PlatformPaymentFilters["status"],
      provider: params.get("provider") ?? "",
      currency: params.get("currency") ?? "",
      received_from: params.get("received_from") ?? "",
      received_to: params.get("received_to") ?? "",
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [page, params]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await client.platform.billing.payments(filters);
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
      <h1>{t("platform.payments.title")}</h1>
      <p className="muted">{t("platform.payments.subtitle")}</p>
      <p className="notice">{t("platform.billing.readOnly")}</p>
      <p className="muted">{t("platform.payments.externalIdMasked")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="pay-status">{t("platform.payments.filter.status")}</label>
          <select
            id="pay-status"
            value={params.get("status") ?? ""}
            onChange={(event) => setParam("status", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {PLATFORM_PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {platformStatusLabel(locale, "paymentStatus", status)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="pay-provider">{t("platform.payments.filter.provider")}</label>
          <select
            id="pay-provider"
            value={params.get("provider") ?? ""}
            onChange={(event) => setParam("provider", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {PLATFORM_PAYMENT_PROVIDERS.map((provider) => (
              <option key={provider} value={provider}>
                {platformStatusLabel(locale, "paymentProvider", provider)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="pay-currency">{t("platform.payments.filter.currency")}</label>
          <input
            id="pay-currency"
            type="text"
            maxLength={3}
            defaultValue={params.get("currency") ?? ""}
            key={`cur-${query}`}
            onBlur={(event) => setParam("currency", event.target.value.trim().toUpperCase())}
          />
        </div>

        <div className="field">
          <label htmlFor="pay-from">{t("platform.payments.filter.receivedFrom")}</label>
          <input
            id="pay-from"
            type="date"
            value={params.get("received_from") ?? ""}
            onChange={(event) => setParam("received_from", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="pay-to">{t("platform.payments.filter.receivedTo")}</label>
          <input
            id="pay-to"
            type="date"
            value={params.get("received_to") ?? ""}
            onChange={(event) => setParam("received_to", event.target.value)}
          />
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
                <th>{t("platform.payments.column.company")}</th>
                <th>{t("platform.payments.column.invoice")}</th>
                <th>{t("platform.payments.column.provider")}</th>
                <th>{t("platform.payments.column.amount")}</th>
                <th>{t("platform.payments.column.status")}</th>
                <th>{t("platform.payments.column.externalId")}</th>
                <th>{t("platform.payments.column.receivedAt")}</th>
                <th>{t("platform.payments.column.failureReason")}</th>
                <th>{t("platform.common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t("platform.payments.column.company")}>
                    <Link href={`/companies/${row.company_id}`}>{row.company_name}</Link>
                  </td>
                  <td data-label={t("platform.payments.column.invoice")}>
                    {row.invoice_number === ""
                      ? t("platform.payments.noInvoice")
                      : row.invoice_number}
                  </td>
                  <td data-label={t("platform.payments.column.provider")}>
                    {platformStatusLabel(locale, "paymentProvider", row.provider)}
                    {row.provider === "manual" ? (
                      // Нишонаи МАТНӢ, на ранг: чопи сиёҳу сафед ва
                      // скринридер ҳамон огоҳиро мегиранд.
                      <span className="badge" title={t("platform.payments.manualHint")}>
                        {t("platform.payments.manualBadge")}
                      </span>
                    ) : null}
                  </td>
                  {/* Сатри `Decimal` АЙНАН — ҳеҷ табдили ададӣ. */}
                  <td data-label={t("platform.payments.column.amount")}>
                    {row.amount} {row.currency}
                  </td>
                  <td data-label={t("platform.payments.column.status")}>{platformStatusLabel(locale, "paymentStatus", row.status)}</td>
                  {/*
                    `title` низ МАСКШУДА мемонад: гузоштани қимати пурра дар
                    он маскро бемаъно мекард — як ҳаракати муш кофӣ буд.
                  */}
                  <td data-label={t("platform.payments.column.externalId")} title={t("platform.payments.externalIdMasked")}>
                    {maskTail(row.external_id)}
                  </td>
                  <td data-label={t("platform.payments.column.receivedAt")}>{orDash(formatDateTime(locale, row.received_at))}</td>
                  <td data-label={t("platform.payments.column.failureReason")}>{orDash(row.failure_reason)}</td>
                  <td data-label={t("platform.common.actions")}>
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
