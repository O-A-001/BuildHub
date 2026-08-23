"use client";

// Ҳисобномаҳои платформа (§21) — рӯйхат + СЕ мутатсия (Phase 17.2).
//
// *** ЭЗОҲИ КӮҲНАИ «ПАРДОХТШУДА КАРДАН ВА БЕКОР КАРДАН НЕСТАНД» БАРТАРАФ ШУД ***
// Пештар ин ҷо навишта шуда буд, ки ҳар мутатсияи ҳисобнома танҳо дар сарҳади
// TENANT-ӣ мезияд ва `ReadOnlyPlatformPermission` ҳар методи ғайри-SAFE-ро рад
// мекунад. Ҳоло `POST invoices/`, `…/issue/` ва `…/void/` ҲАСТАНД.
//
// ЧИ ТАҒЙИР НАЁФТ: панҷ инварианти молиявӣ ҳамоно дар
// `apps/subscriptions/services_billing.py` мемонанд ва ин саҳифа ҳеҷ рақами
// пулро ҳисоб намекунад — ҷамъи сатрҳо, тахфиф ва андоз дар СЕРВЕР ҳисоб
// мешаванд. Ҳамаи майдонҳои пулӣ ҳамчун САТР фиристода мешаванд
// (`DecimalString`), вагарна `0.1 + 0.2` ба ҳуҷҷати молиявӣ ворид мешуд.
//
// `mark-paid` ҲАМОНО НЕСТ ва ин қасдан: ҳисобнома тавассути сабти ПАРДОХТ
// пардохта мешавад (`POST /platform/payments/`) — маҳз ҳамин `amount_paid`-и
// модел ва дафтари пардохтро мувофиқ нигоҳ медорад.
//
// *** ЧАРО «Баровардан» БАРОИ ҲАР САТР ДИДА МЕШАВАД ***
// Матритсаи «кадом амал имконпазир аст» дар мизоҷ тахмин намешавад: сервер
// худаш ҳисобномаи ғайри-`draft`-ро рад мекунад ва матни фаҳмо медиҳад.
// Нусхаи қоида дар frontend рӯзе аз аслаш ҷудо мешуд.
//
// *** ЧАРО ФИЛТРИ «МӮҲЛАТГУЗАШТА» ДАР СЕРВЕР ҲИСОБ МЕШАВАД ***
// `overdue_invoice_condition` ду шарт дорад (`past_due` Ё `open` бо
// `due_date < имрӯз`), зеро гузариши `open → past_due`-ро задачаи ШАБОНА
// мекунад. Ҳисоби маҳаллии «мӯҳлат гузашт» то субҳи оянда рақами дигар медод.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  formatDate,
  formatDateTime,
  platformStatusLabel,
} from "@buildhub/i18n";
import {
  PLATFORM_INVOICE_STATUSES,
  type PlatformInvoiceFilters,
  type PlatformInvoiceLineInput,
  type PlatformInvoiceRow,
} from "@buildhub/types";
import { IconAdd, IconDelete, IconWarning } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { orDash } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { PlatformDialog } from "./PlatformDialog";
import {
  PlatformErrorView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
} from "./pageStates";
import { idempotencyKey, usePlatformMutation } from "./platformMutation";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "./urlFilters";

/** Сатри лоиҳаи ҳисобнома дар шакли ФОРМА (ҳама майдон матн). */
interface DraftLine {
  description: string;
  quantity: string;
  unit_price: string;
}

const EMPTY_LINE: DraftLine = {
  description: "",
  quantity: "1",
  unit_price: "0",
};

/**
 * `datetime-local` -> ISO-8601 бо минтақаи вақт.
 *
 * *** ЧАРО ТАБДИЛ ЛОЗИМ АСТ ***
 * `<input type="datetime-local">` сатри БЕ минтақа медиҳад
 * (`2026-08-01T00:00`) ва DRF онро ҳамчун вақти сервер мехонад. Барои
 * ҳуҷҷате, ки давраи ҳисобро муайян мекунад, фарқи панҷ соат маънои моҳи
 * дигарро дошта метавонад. `Date` онро дар минтақаи БРАУЗЕР мефаҳмад ва
 * `toISOString` онро ба UTC-и ошкор мебарад.
 */
function toIso(local: string): string {
  if (local === "") return "";
  const parsed = new Date(local);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

export function InvoicesView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } =
    useUrlFilters("/invoices");

  const [rows, setRows] = useState<PlatformInvoiceRow[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const [creating, setCreating] = useState(false);
  const [voiding, setVoiding] = useState<PlatformInvoiceRow | null>(null);
  const mutation = usePlatformMutation(locale, "platform.common.error");

  // --- форма-и ҳисобномаи дастӣ ---
  const [companyId, setCompanyId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [currency, setCurrency] = useState("TJS");
  const [discount, setDiscount] = useState("0");
  const [tax, setTax] = useState("0");
  const [planCode, setPlanCode] = useState("");
  const [issueNow, setIssueNow] = useState(true);
  const [lines, setLines] = useState<DraftLine[]>([{ ...EMPTY_LINE }]);
  const [voidReason, setVoidReason] = useState("");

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
    [page, params],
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
      setCount(null);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, filters, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = useCallback(() => {
    mutation.reset();
    setCompanyId("");
    setPeriodStart("");
    setPeriodEnd("");
    setDueDate("");
    setCurrency("TJS");
    setDiscount("0");
    setTax("0");
    setPlanCode("");
    setIssueNow(true);
    setLines([{ ...EMPTY_LINE }]);
    setCreating(true);
  }, [mutation]);

  const submitCreate = useCallback(async () => {
    const payload: PlatformInvoiceLineInput[] = lines.map((line, index) => ({
      description: line.description.trim(),
      // Ҳар се қимат САТР мемонанд — ҳеҷ `Number()` дар роҳи пул.
      quantity: line.quantity.trim(),
      unit_price: line.unit_price.trim(),
      sort_order: index,
    }));
    const ok = await mutation.run(
      () =>
        client.platform.billing.createInvoice(
          {
            company_id: companyId.trim(),
            lines: payload,
            period_start: toIso(periodStart),
            period_end: toIso(periodEnd),
            plan_code: planCode.trim(),
            discount: discount.trim(),
            tax: tax.trim(),
            currency: currency.trim().toUpperCase(),
            due_date: dueDate === "" ? null : dueDate,
            issue: issueNow,
          },
          // Калид ба ҲАМИН пахши тугма вобаста аст: такрори шабакавӣ
          // ҳуҷҷати дуюм бо рақами дуюм намесозад.
          idempotencyKey(),
        ),
      "platform.invoices.done",
    );
    if (ok) {
      setCreating(false);
      await load();
    }
  }, [
    client,
    companyId,
    currency,
    discount,
    dueDate,
    issueNow,
    lines,
    load,
    mutation,
    periodEnd,
    periodStart,
    planCode,
    tax,
  ]);

  const submitIssue = useCallback(
    async (row: PlatformInvoiceRow) => {
      const ok = await mutation.run(
        () => client.platform.billing.issueInvoice(row.id),
        "platform.invoices.done",
      );
      if (ok) await load();
    },
    [client, load, mutation],
  );

  const submitVoid = useCallback(async () => {
    if (voiding === null) return;
    const ok = await mutation.run(
      () =>
        client.platform.billing.voidInvoice(voiding.id, {
          reason: voidReason.trim(),
        }),
      "platform.invoices.done",
    );
    if (ok) {
      setVoiding(null);
      await load();
    }
  }, [client, load, mutation, voidReason, voiding]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.invoices.title")}
        subtitle={t("platform.invoices.subtitle")}
        actions={
          <button type="button" className="primary" onClick={openCreate} disabled={mutation.busy}>
            <IconAdd size={16} />
            {t("platform.invoices.action.create")}
          </button>
        }
      />
      <p className="notice">{t("platform.billing.mutationNotice")}</p>
      <p className="muted">{t("platform.billing.idempotency")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="inv-search">
            {t("platform.invoices.searchLabel")}
          </label>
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
          <label htmlFor="inv-status">
            {t("platform.invoices.filter.status")}
          </label>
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
          <label htmlFor="inv-from">
            {t("platform.invoices.filter.issuedFrom")}
          </label>
          <input
            id="inv-from"
            type="date"
            value={params.get("issued_from") ?? ""}
            onChange={(event) => setParam("issued_from", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="inv-to">
            {t("platform.invoices.filter.issuedTo")}
          </label>
          <input
            id="inv-to"
            type="date"
            value={params.get("issued_to") ?? ""}
            onChange={(event) => setParam("issued_to", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="inv-currency">
            {t("platform.invoices.filter.currency")}
          </label>
          <input
            id="inv-currency"
            type="text"
            maxLength={3}
            defaultValue={params.get("currency") ?? ""}
            key={`cur-${query}`}
            onBlur={(event) =>
              setParam("currency", event.target.value.trim().toUpperCase())
            }
          />
        </div>

        <div className="field">
          <label htmlFor="inv-overdue">
            {t("platform.invoices.filter.overdue")}
          </label>
          <input
            id="inv-overdue"
            type="checkbox"
            checked={params.get("overdue") === "true"}
            onChange={(event) =>
              setParam("overdue", event.target.checked ? "true" : "")
            }
          />
        </div>

        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {creating ? (
        <PlatformDialog
          titleId="inv-create-title"
          title={t("platform.invoices.dialog.create")}
          footer={
            <>
              <button
                type="button"
                className="primary"
                onClick={() => void submitCreate()}
                disabled={mutation.busy}
              >
                {mutation.busy
                  ? t("platform.billing.saving")
                  : t("platform.billing.action.submit")}
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                disabled={mutation.busy}
              >
                {t("platform.billing.action.close")}
              </button>
            </>
          }
        >
          <div className="field">
            <label htmlFor="inv-company">
              {t("platform.invoices.field.companyId")}
            </label>
            <input
              id="inv-company"
              type="text"
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
            />
            <span className="muted">
              {t("platform.invoices.field.companyIdHint")}
            </span>
          </div>

          <div className="field">
            <label htmlFor="inv-period-start">
              {t("platform.invoices.field.periodStart")}
            </label>
            <input
              id="inv-period-start"
              type="datetime-local"
              value={periodStart}
              onChange={(event) => setPeriodStart(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-period-end">
              {t("platform.invoices.field.periodEnd")}
            </label>
            <input
              id="inv-period-end"
              type="datetime-local"
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-due">
              {t("platform.invoices.field.dueDate")}
            </label>
            <input
              id="inv-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-cur">
              {t("platform.invoices.field.currency")}
            </label>
            <input
              id="inv-cur"
              type="text"
              maxLength={3}
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-discount">
              {t("platform.invoices.field.discount")}
            </label>
            {/*
              `type="text"`, на `type="number"`: `valueAsNumber` роҳи хомӯшро
              ба `float` мекушояд ва тамоми қоидаи «пул сатр аст»-ро вайрон
              мекунад. Валидатсия дар СЕРВЕР аст.
            */}
            <input
              id="inv-discount"
              type="text"
              inputMode="decimal"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-tax">{t("platform.invoices.field.tax")}</label>
            <input
              id="inv-tax"
              type="text"
              inputMode="decimal"
              value={tax}
              onChange={(event) => setTax(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-plan">
              {t("platform.invoices.field.planCode")}
            </label>
            <input
              id="inv-plan"
              type="text"
              value={planCode}
              onChange={(event) => setPlanCode(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-issue-now">
              {t("platform.invoices.field.issueNow")}
            </label>
            <input
              id="inv-issue-now"
              type="checkbox"
              checked={issueNow}
              onChange={(event) => setIssueNow(event.target.checked)}
            />
            <span className="muted">
              {t("platform.invoices.field.issueNowHint")}
            </span>
          </div>

          <h3>{t("platform.invoices.lines.title")}</h3>
          <p className="muted">{t("platform.invoices.lines.hint")}</p>
          {lines.map((line, index) => (
            <div className="field" key={`line-${index}`}>
              <label htmlFor={`inv-line-desc-${index}`}>
                {t("platform.invoices.lines.description")}
              </label>
              <input
                id={`inv-line-desc-${index}`}
                type="text"
                value={line.description}
                onChange={(event) =>
                  setLines((current) =>
                    current.map((row, at) =>
                      at === index
                        ? { ...row, description: event.target.value }
                        : row,
                    ),
                  )
                }
              />
              <label htmlFor={`inv-line-qty-${index}`}>
                {t("platform.invoices.lines.quantity")}
              </label>
              <input
                id={`inv-line-qty-${index}`}
                type="text"
                inputMode="decimal"
                value={line.quantity}
                onChange={(event) =>
                  setLines((current) =>
                    current.map((row, at) =>
                      at === index
                        ? { ...row, quantity: event.target.value }
                        : row,
                    ),
                  )
                }
              />
              <label htmlFor={`inv-line-price-${index}`}>
                {t("platform.invoices.lines.unitPrice")}
              </label>
              <input
                id={`inv-line-price-${index}`}
                type="text"
                inputMode="decimal"
                value={line.unit_price}
                onChange={(event) =>
                  setLines((current) =>
                    current.map((row, at) =>
                      at === index
                        ? { ...row, unit_price: event.target.value }
                        : row,
                    ),
                  )
                }
              />
              {/*
                Сатри охирин хориҷ намешавад: `allow_empty=False`-и serializer
                ҳисобномаи бе сатрро рад мекунад ва форма набояд ба ҳолате
                расад, ки ҳатман 400 мегирад.
              */}
              {lines.length > 1 ? (
                <button
                  type="button"
                  className="ghost"
                  onClick={() =>
                    setLines((current) =>
                      current.filter((_, at) => at !== index),
                    )
                  }
                >
                  <IconDelete size={16} />
                  {t("platform.invoices.lines.remove")}
                </button>
              ) : null}
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setLines((current) => [...current, { ...EMPTY_LINE }])
            }
          >
            <IconAdd size={16} />
            {t("platform.invoices.lines.add")}
          </button>

          {mutation.error !== null ? (
            <PlatformErrorView state={mutation.error} t={t} />
          ) : null}
        </PlatformDialog>
      ) : null}

      {voiding !== null ? (
        <PlatformDialog
          titleId="inv-void-title"
          title={t("platform.invoices.dialog.void")}
          footer={
            <>
              <button
                type="button"
                className="danger"
                onClick={() => void submitVoid()}
                // Сабаб ҲАТМИСТ: тугмаи ҳатман 400-гиранда аз тугмаи қулф
                // бадтар аст — ин ягона ҷои саҳифа аст, ки санҷиши маҳаллӣ
                // қоидаи СЕРВЕРРО такрор мекунад ва матн онро мегӯяд.
                disabled={mutation.busy || voidReason.trim() === ""}
              >
                <IconWarning size={16} />
                {mutation.busy
                  ? t("platform.billing.saving")
                  : t("platform.billing.action.submit")}
              </button>
              <button
                type="button"
                onClick={() => setVoiding(null)}
                disabled={mutation.busy}
              >
                {t("platform.billing.action.close")}
              </button>
            </>
          }
        >
          <p className="muted">
            {voiding.number} · {voiding.company_name}
          </p>
          <div className="field">
            <label htmlFor="inv-void-reason">
              {t("platform.billing.field.reason")}
            </label>
            <input
              id="inv-void-reason"
              type="text"
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
            />
            <span className="muted">
              {t("platform.invoices.voidReasonRequired")}
            </span>
          </div>
          {mutation.error !== null ? (
            <PlatformErrorView state={mutation.error} t={t} />
          ) : null}
        </PlatformDialog>
      ) : null}

      {mutation.successKey !== "" && !creating && voiding === null ? (
        <p className="success">{t(mutation.successKey)}</p>
      ) : null}
      {mutation.error !== null && !creating && voiding === null ? (
        <PlatformErrorView state={mutation.error} t={t} />
      ) : null}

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
                  <td data-label={t("platform.invoices.column.number")}>
                    {row.number}
                  </td>
                  <td data-label={t("platform.invoices.column.company")}>
                    <Link href={`/companies/${row.company_id}`}>
                      {row.company_name}
                    </Link>
                  </td>
                  <td data-label={t("platform.invoices.column.period")}>
                    {formatDateTime(locale, row.period_start)} —{" "}
                    {formatDateTime(locale, row.period_end)}
                  </td>
                  {/* Ҳамаи маблағҳо сатри `Decimal(16,2)`-и сервер мебошанд. */}
                  <td data-label={t("platform.invoices.column.subtotal")}>
                    {row.subtotal}
                  </td>
                  <td data-label={t("platform.invoices.column.tax")}>
                    {row.tax}
                  </td>
                  <td data-label={t("platform.invoices.column.total")}>
                    {row.total} {row.currency}
                  </td>
                  <td data-label={t("platform.invoices.column.amountPaid")}>
                    {row.amount_paid}
                  </td>
                  <td data-label={t("platform.invoices.column.amountDue")}>
                    {row.amount_due}
                  </td>
                  <td data-label={t("platform.invoices.column.status")}>
                    <PlatformStatusPlate code={row.status}>
                      {platformStatusLabel(locale, "invoiceStatus", row.status)}
                    </PlatformStatusPlate>
                  </td>
                  {/* `due_date` `DateField` аст — вақт надорад. */}
                  <td data-label={t("platform.invoices.column.dueDate")}>
                    {orDash(formatDate(locale, row.due_date))}
                  </td>
                  <td data-label={t("platform.common.actions")}>
                    <button
                      type="button"
                      disabled={mutation.busy}
                      title={t("platform.invoices.issueOnlyDraft")}
                      onClick={() => void submitIssue(row)}
                    >
                      {t("platform.invoices.action.issue")}
                    </button>
                    {/* Бекор кардани ҳисобнома — амали хатарнок, сурх. */}
                    <button
                      type="button"
                      className="danger"
                      disabled={mutation.busy}
                      onClick={() => {
                        mutation.reset();
                        setVoidReason("");
                        setVoiding(row);
                      }}
                    >
                      <IconWarning size={16} />
                      {t("platform.invoices.action.void")}
                    </button>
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
