"use client";

// Ҳисобномаҳои платформа (§21) — ҶАДВАЛИ ТАНҲО ХОНИШ.
//
// *** ЧАРО «ПАРДОХТШУДА КАРДАН» ВА «БЕКОР КАРДАН» НЕСТАНД ***
// Онҳо дар `apps/subscriptions/services_billing` зиндагӣ мекунанд — панҷ
// инварианти молиявӣ дар ЯК ҷо — ва сарҳади онҳо TENANT-ӣ аст. Дар
// `apps/platform_admin/urls.py` ҳеҷ роҳи мутатсияи ҳисобнома вуҷуд НАДОРАД
// ва `ReadOnlyPlatformPermission` ҳар методи ғайри-SAFE-ро рад мекунад.
// Тести компонентӣ набудани ин тугмаҳоро ОШКОРО талаб мекунад.
//
// *** ЧАРО ФИЛТРИ «МӮҲЛАТГУЗАШТА» ДАР СЕРВЕР ҲИСОБ МЕШАВАД ***
// `overdue_invoice_condition` ду шарт дорад (`past_due` Ё `open` бо
// `due_date < имрӯз`), зеро гузариши `open → past_due`-ро задачаи ШАБОНА
// мекунад. Ҳисоби маҳаллии «мӯҳлат гузашт» то субҳи оянда рақами дигар медод
// ва ду экран бо ҳам баҳс мекарданд.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDate, formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_INVOICE_STATUSES,
  type PlatformInvoiceFilters,
  type PlatformInvoiceRow,
} from "@buildhub/types";
import { usePlatformAuth } from "../auth";
import { orDash } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { PlatformErrorView, PlatformPager } from "./pageStates";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "./urlFilters";

export function InvoicesView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } = useUrlFilters("/invoices");

  const [rows, setRows] = useState<PlatformInvoiceRow[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const filters = useMemo<PlatformInvoiceFilters>(
    () => ({
      status: (params.get("status") ?? "") as PlatformInvoiceFilters["status"],
      currency: params.get("currency") ?? "",
      issued_from: params.get("issued_from") ?? "",
      issued_to: params.get("issued_to") ?? "",
      overdue: optionalFlag(params, "overdue"),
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
      const data = await client.platform.billing.invoices(filters);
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
      <h1>{t("platform.invoices.title")}</h1>
      <p className="muted">{t("platform.invoices.subtitle")}</p>
      <p className="notice">{t("platform.billing.readOnly")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="inv-search">{t("platform.invoices.searchLabel")}</label>
          <input
            id="inv-search"
            type="search"
            placeholder={t("platform.invoices.searchPlaceholder")}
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
          <label htmlFor="inv-status">{t("platform.invoices.filter.status")}</label>
          <select
            id="inv-status"
            value={params.get("status") ?? ""}
            onChange={(event) => setParam("status", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {PLATFORM_INVOICE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {platformStatusLabel(locale, "invoiceStatus", status)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="inv-from">{t("platform.invoices.filter.issuedFrom")}</label>
          <input
            id="inv-from"
            type="date"
            value={params.get("issued_from") ?? ""}
            onChange={(event) => setParam("issued_from", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="inv-to">{t("platform.invoices.filter.issuedTo")}</label>
          <input
            id="inv-to"
            type="date"
            value={params.get("issued_to") ?? ""}
            onChange={(event) => setParam("issued_to", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="inv-currency">{t("platform.invoices.filter.currency")}</label>
          <input
            id="inv-currency"
            type="text"
            maxLength={3}
            defaultValue={params.get("currency") ?? ""}
            key={`cur-${query}`}
            onBlur={(event) => setParam("currency", event.target.value.trim().toUpperCase())}
          />
        </div>

        <div className="field">
          <label htmlFor="inv-overdue">{t("platform.invoices.filter.overdue")}</label>
          <input
            id="inv-overdue"
            type="checkbox"
            checked={params.get("overdue") === "true"}
            onChange={(event) => setParam("overdue", event.target.checked ? "true" : "")}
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
                <th>{t("platform.invoices.column.number")}</th>
                <th>{t("platform.invoices.column.company")}</th>
                <th>{t("platform.invoices.column.period")}</th>
                <th>{t("platform.invoices.column.subtotal")}</th>
                <th>{t("platform.invoices.column.tax")}</th>
                <th>{t("platform.invoices.column.total")}</th>
                <th>{t("platform.invoices.column.amountPaid")}</th>
                <th>{t("platform.invoices.column.amountDue")}</th>
                <th>{t("platform.invoices.column.status")}</th>
                <th>{t("platform.invoices.column.dueDate")}</th>
                <th>{t("platform.common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t("platform.invoices.column.number")}>{row.number}</td>
                  <td data-label={t("platform.invoices.column.company")}>
                    <Link href={`/companies/${row.company_id}`}>{row.company_name}</Link>
                  </td>
                  <td data-label={t("platform.invoices.column.period")}>
                    {formatDateTime(locale, row.period_start)} —{" "}
                    {formatDateTime(locale, row.period_end)}
                  </td>
                  {/* Ҳамаи маблағҳо сатри `Decimal(16,2)`-и сервер мебошанд. */}
                  <td data-label={t("platform.invoices.column.subtotal")}>{row.subtotal}</td>
                  <td data-label={t("platform.invoices.column.tax")}>{row.tax}</td>
                  <td data-label={t("platform.invoices.column.total")}>
                    {row.total} {row.currency}
                  </td>
                  <td data-label={t("platform.invoices.column.amountPaid")}>{row.amount_paid}</td>
                  <td data-label={t("platform.invoices.column.amountDue")}>{row.amount_due}</td>
                  <td data-label={t("platform.invoices.column.status")}>{platformStatusLabel(locale, "invoiceStatus", row.status)}</td>
                  {/* `due_date` `DateField` аст — вақт надорад. */}
                  <td data-label={t("platform.invoices.column.dueDate")}>{orDash(formatDate(locale, row.due_date))}</td>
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
