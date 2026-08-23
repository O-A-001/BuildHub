"use client";

// Пардохтҳои платформа (§21) — рӯйхат + сабти боҷи бонкӣ (Phase 17.2).
//
// *** ЭЗОҲИ КӮҲНАИ «ҶАДВАЛИ ТАНҲО ХОНИШ» БАРТАРАФ ШУД ***
// Ин экран сӯрохии амалии №1-ро мебандад: пардохти ДАСТӢ
// (`BillingPayment.Provider.MANUAL`) ягона модели пардохти ВОҚЕИИ система
// аст ва то ин мавҷ оператор ҳеҷ роҳи сабти он надошт. Пул ба ҳисоби бонк
// меомад ва ҳисобномаи муштарӣ то абад `open` мемонад — то он даме ки касе
// дар shell `record_payment`-ро дастӣ мезад.
//
// ЧИ ТАҒЙИР НАЁФТ: ҳисоби `amount_paid`, гузариши `open → paid` ва
// огоҳиномаи муштарӣ ҳамоно дар `apps/subscriptions/services_billing.py`
// мебошанд. Ин саҳифа ҳеҷ маблағро ҳисоб намекунад ва `amount`-ро ҳамчун
// САТР мефиристад.
//
// *** ДУ ҚУЛФИ ТАКРОР ***
// 1. Ҷуфти `(provider, external_id)` дар БАЗА ягона аст — такрори ҳамон
//    варақаи бонкӣ 409 `billing_payment_already_processed` мегирад;
// 2. `Idempotency-Key` дар HTTP — такрори ШАБАКАВИИ ҳамон пахши тугма.
// Якумӣ танҳо вақте кор мекунад, ки оператор рақами амалиётро ДОНАД;
// дуюмӣ ҳамеша. Аз ин рӯ матни ёрирасон рақами бонкиро ТАВСИЯ мекунад.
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
//
// *** ЧӢ ТАҒЙИР ЁФТ ДАР P0-2: САТР АКНУН ГУЗАРИШИ ҲОЛАТ ДОРАД ***
// Phase 17.2 сабти пардохтро овард, вале нимаи дигари ҳамон сӯрохӣ кушода
// монд: муштарӣ боҷи бонкиро эълон мекард (`pending`) ва ҳеҷ кас онро аз
// панел тасдиқ карда наметавонист. `services_billing.confirm_payment` аз
// аввал тайёр буд ва docstring-и он ошкоро менавишт, ки сарҳади он ба
// `apps/platform_admin` тааллуқ дорад — вале он ҷо сохта нашуда буд. Дар
// ҳамон вақт занҷири dunning ҳамон муштариро ба `suspended` мебурд.
//
// Акнун сатр СЕ гузариш дорад ва ҳар се дар СЕРВЕР иҷро мешаванд:
// `pending → succeeded` (тасдиқ), `pending → failed` (рад) ва
// `succeeded → refunded` (баргардонидан). Ин «таҳрири пардохт» НЕСТ: маблағ,
// ширкат ва рақами амалиёт бетағйир мемонанд ва backend ҳеҷ сарҳади таҳрир
// надорад.
//
// ДУ САБАБ ҲАТМӢ, ЯКЕ НЕ: рад ва баргардонидан бе сабаб 400 мегиранд, зеро
// ҳарду ба журнали молиявӣ мераванд ва «чаро» ягона чизест, ки баъдтар онро
// шарҳ дода метавонад. Тасдиқ бошад ҳеҷ бадан надорад — он идемпотент аст ва
// такрори он ҳамон сатрро бармегардонад.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_PAYMENT_PROVIDERS,
  PLATFORM_PAYMENT_STATUSES,
  type PlatformPaymentFilters,
  type PlatformPaymentRow,
} from "@buildhub/types";
import { IconAdd, IconCheck, IconWarning } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { maskTail, orDash } from "../components/platformValue";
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
import { PLATFORM_PAGE_SIZE, useUrlFilters } from "./urlFilters";

/**
 * Ҳолатҳое, ки `PlatformPaymentCreateSerializer` МЕПАЗИРАД.
 *
 * `refunded` дар ин рӯйхат НЕСТ ва ин қасдан: баргардонидани пул амали
 * ҶУДОи домен аст, на ҳолати сабти дастӣ — serializer онро рад мекунад ва
 * интихоби мурда дар форма танҳо 400 месохт.
 */
const RECORDABLE_STATUSES = ["succeeded", "pending", "failed"] as const;

/**
 * Кадом амали сатр кушода аст.
 *
 * *** ЧАРО ЯК ҲОЛАТ, НА СЕ `useState`-и БУЛӢ ***
 * Се парчами мустақил ҳолати «ду диалог якҷоя кушода»-ро имконпазир мекард
 * ва он на танҳо зишт буд: ду форма ду тугмаи «Тасдиқ» медоданд ва оператор
 * метавонист ба ҷои рад кардан пулро баргардонад. Як объект ин ҳолатро
 * УМУМАН ғайриимкон мекунад.
 */
type PaymentActionKind = "confirm" | "reject" | "refund";

interface PaymentAction {
  kind: PaymentActionKind;
  row: PlatformPaymentRow;
}

/**
 * Матритсаи «кадом амал барои кадом ҳолат» — ҳамон гузаришҳои сервис.
 *
 * *** ЧАРО ИН ҶО САНҶИШИ ҲОЛАТ ҲАСТ, ДАР ҲОЛЕ КИ ҲИСОБНОМАҲО ОНРО НАДОРАНД ***
 * `InvoicesView` қасдан тугмаҳоро ҳамеша нишон медиҳад: он ҷо гузариш
 * `draft → open` аст ва хатои сервер матни фаҳмо медиҳад. Ин ҷо фарқ дар
 * ХАРОҶОТи хатост — «Баргардонидани пул» рӯи пардохти `pending` ҳеҷ гоҳ кор
 * намекунад (422), вале дар як қатор бо «Тасдиқ» истода, ба оператор
 * пешниҳод мекунад пулеро баргардонад, ки ҳанӯз нагирифта шудааст. Ин на
 * такрори қоидаи сервер, балки пинҳон кардани тугмаи МУРДА аст: сервер
 * ҳамоно ягона доварест ва ҳар ду амал он ҷо аз нав санҷида мешаванд.
 */
function actionsFor(status: PlatformPaymentRow["status"]): PaymentActionKind[] {
  if (status === "pending") return ["confirm", "reject"];
  if (status === "succeeded") return ["refund"];
  // `failed` ва `refunded` ҳолатҳои ОХИРИНанд — аз онҳо ҳеҷ гузариш нест.
  return [];
}

export function PaymentsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } =
    useUrlFilters("/payments");

  const [rows, setRows] = useState<PlatformPaymentRow[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const [recording, setRecording] = useState(false);
  const mutation = usePlatformMutation(locale, "platform.common.error");
  const [companyId, setCompanyId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [payCurrency, setPayCurrency] = useState("TJS");
  const [externalId, setExternalId] = useState("");
  const [reference, setReference] = useState("");
  const [payStatus, setPayStatus] =
    useState<(typeof RECORDABLE_STATUSES)[number]>("succeeded");
  const [failureReason, setFailureReason] = useState("");

  // Амали сатр (P0-2) — ҳолати ЯГОНА барои ҳар се диалог.
  const [action, setAction] = useState<PaymentAction | null>(null);
  const [actionReason, setActionReason] = useState("");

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
    [page, params],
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
      setCount(null);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, filters, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const openRecord = useCallback(() => {
    mutation.reset();
    setCompanyId("");
    setInvoiceId("");
    setAmount("");
    setPayCurrency("TJS");
    setExternalId("");
    setReference("");
    setPayStatus("succeeded");
    setFailureReason("");
    setRecording(true);
  }, [mutation]);

  const submitRecord = useCallback(async () => {
    const ok = await mutation.run(
      () =>
        client.platform.billing.recordPayment(
          {
            company_id: companyId.trim(),
            // Маблағ САТР мемонад: `Number()` дар роҳи пул мамнӯъ аст.
            amount: amount.trim(),
            currency: payCurrency.trim().toUpperCase(),
            // Холӣ -> `null`: серверро водор мекунад пардохтро ҳамчун
            // пешпардохти бе ҳисобнома бинависад, на ба ҳисобномаи хаёлӣ.
            invoice_id: invoiceId.trim() === "" ? null : invoiceId.trim(),
            external_id: externalId.trim(),
            reference: reference.trim(),
            status: payStatus,
            failure_reason: failureReason.trim(),
          },
          idempotencyKey(),
        ),
      "platform.payments.done",
    );
    if (ok) {
      setRecording(false);
      await load();
    }
  }, [
    amount,
    client,
    companyId,
    externalId,
    failureReason,
    invoiceId,
    load,
    mutation,
    payCurrency,
    payStatus,
    reference,
  ]);

  const openAction = useCallback(
    (kind: PaymentActionKind, row: PlatformPaymentRow) => {
      mutation.reset();
      setActionReason("");
      setAction({ kind, row });
    },
    [mutation],
  );

  const submitAction = useCallback(async () => {
    if (action === null) return;
    const { kind, row } = action;
    const reason = actionReason.trim();
    // Сабаб ҲАМЕША буриш мехӯрад: фазои холӣ дар сервер `allow_blank=False`-ро
    // мегузарад ва ба журнали аудит сатри бемаъно менависад.
    const ok = await mutation.run(
      () =>
        kind === "confirm"
          ? client.platform.billing.confirmPayment(row.id)
          : kind === "reject"
            ? client.platform.billing.rejectPayment(row.id, { reason })
            : client.platform.billing.refundPayment(row.id, { reason }),
      kind === "confirm"
        ? "platform.payments.confirmDone"
        : kind === "reject"
          ? "platform.payments.rejectDone"
          : "platform.payments.refundDone",
    );
    if (ok) {
      setAction(null);
      // Аз нав хондан ҲАТМИСТ: сервер `received_at`-ро мегузорад ва ҳолати
      // сатрро иваз мекунад. Бе он оператор ҳамон тугмаро дубора мезад ва
      // 422-и «ҳолат мувофиқ нест»-ро мегирифт.
      await load();
    }
  }, [action, actionReason, client, load, mutation]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.payments.title")}
        subtitle={t("platform.payments.subtitle")}
        actions={
          <button type="button" className="primary" onClick={openRecord} disabled={mutation.busy}>
            <IconAdd size={16} />
            {t("platform.payments.action.record")}
          </button>
        }
      />
      <p className="notice">{t("platform.billing.mutationNotice")}</p>
      <p className="muted">{t("platform.payments.externalIdMasked")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="pay-status">
            {t("platform.payments.filter.status")}
          </label>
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
          <label htmlFor="pay-provider">
            {t("platform.payments.filter.provider")}
          </label>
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
          <label htmlFor="pay-currency">
            {t("platform.payments.filter.currency")}
          </label>
          <input
            id="pay-currency"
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
          <label htmlFor="pay-from">
            {t("platform.payments.filter.receivedFrom")}
          </label>
          <input
            id="pay-from"
            type="date"
            value={params.get("received_from") ?? ""}
            onChange={(event) => setParam("received_from", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="pay-to">
            {t("platform.payments.filter.receivedTo")}
          </label>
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

      {recording ? (
        <PlatformDialog
          titleId="pay-record-title"
          title={t("platform.payments.dialog.record")}
          footer={
            <>
              <button
                type="button"
                className="primary"
                onClick={() => void submitRecord()}
                disabled={mutation.busy}
              >
                {mutation.busy
                  ? t("platform.billing.saving")
                  : t("platform.billing.action.submit")}
              </button>
              <button
                type="button"
                onClick={() => setRecording(false)}
                disabled={mutation.busy}
              >
                {t("platform.billing.action.close")}
              </button>
            </>
          }
        >
          <p className="muted">{t("platform.billing.idempotency")}</p>

          <div className="field">
            <label htmlFor="pay-company">
              {t("platform.payments.field.companyId")}
            </label>
            <input
              id="pay-company"
              type="text"
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pay-invoice">
              {t("platform.payments.field.invoiceId")}
            </label>
            <input
              id="pay-invoice"
              type="text"
              value={invoiceId}
              onChange={(event) => setInvoiceId(event.target.value)}
            />
            <span className="muted">
              {t("platform.payments.field.invoiceIdHint")}
            </span>
          </div>
          <div className="field">
            <label htmlFor="pay-amount">
              {t("platform.payments.field.amount")}
            </label>
            {/* `type="text"`: `valueAsNumber` роҳи хомӯшро ба `float` мекушояд. */}
            <input
              id="pay-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pay-cur">
              {t("platform.payments.field.currency")}
            </label>
            <input
              id="pay-cur"
              type="text"
              maxLength={3}
              value={payCurrency}
              onChange={(event) => setPayCurrency(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pay-external">
              {t("platform.payments.field.externalId")}
            </label>
            <input
              id="pay-external"
              type="text"
              value={externalId}
              onChange={(event) => setExternalId(event.target.value)}
            />
            <span className="muted">
              {t("platform.payments.field.externalIdHint")}
            </span>
          </div>
          <div className="field">
            <label htmlFor="pay-reference">
              {t("platform.payments.field.reference")}
            </label>
            <input
              id="pay-reference"
              type="text"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pay-new-status">
              {t("platform.payments.field.status")}
            </label>
            <select
              id="pay-new-status"
              value={payStatus}
              onChange={(event) =>
                setPayStatus(
                  event.target.value as (typeof RECORDABLE_STATUSES)[number],
                )
              }
            >
              {RECORDABLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {platformStatusLabel(locale, "paymentStatus", status)}
                </option>
              ))}
            </select>
          </div>
          {/*
            Сабаби нокомӣ ТАНҲО барои `failed` маъно дорад: барои ҳолати
            дигар сервер онро нодида мегирад ва майдони доимӣ операторро ба
            пур кардани хонаи бемаъно даъват мекард.
          */}
          {payStatus === "failed" ? (
            <div className="field">
              <label htmlFor="pay-failure">
                {t("platform.payments.field.failureReason")}
              </label>
              <input
                id="pay-failure"
                type="text"
                value={failureReason}
                onChange={(event) => setFailureReason(event.target.value)}
              />
            </div>
          ) : null}

          {mutation.error !== null ? (
            <PlatformErrorView state={mutation.error} t={t} />
          ) : null}
        </PlatformDialog>
      ) : null}

      {action !== null ? (
        <PlatformDialog
          titleId="pay-action-title"
          title={t(`platform.payments.dialog.${action.kind}`)}
          footer={
            <>
              {/* Рад ва баргардонидан амалҳои хатарноканд — сурх; тасдиқ асосӣ. */}
              <button
                type="button"
                className={action.kind === "confirm" ? "primary" : "danger"}
                data-testid={`platform-payment-${action.kind}-submit`}
                onClick={() => void submitAction()}
                // Тасдиқ бадан НАДОРАД ва ҳеҷ гоҳ қулф намешавад; рад ва
                // баргардонидан бе сабаб ҳатман 400 мегиранд — тугмаи ҳатман
                // 400-гиранда аз тугмаи қулф бадтар аст.
                disabled={
                  mutation.busy ||
                  (action.kind !== "confirm" && actionReason.trim() === "")
                }
              >
                {action.kind === "confirm" ? <IconCheck size={16} /> : <IconWarning size={16} />}
                {mutation.busy
                  ? t("platform.billing.saving")
                  : t("platform.billing.action.submit")}
              </button>
              <button
                type="button"
                data-testid={`platform-payment-${action.kind}-cancel`}
                onClick={() => setAction(null)}
                disabled={mutation.busy}
              >
                {t("platform.billing.action.close")}
              </button>
            </>
          }
        >
          {/*
            Сатр АЙНАН номида мешавад: оператор аз ҷадвали чандсатра ба
            диалог мегузарад ва бояд бидонад, кадом варақаро дар даст дорад.
            `external_id` ин ҷо низ МАСКШУДА мемонад — диалог ҳамон экрани
            муштарак аст.
          */}
          <p className="muted">
            {action.row.company_name} · {action.row.amount}{" "}
            {action.row.currency} · {maskTail(action.row.external_id)}
          </p>

          {action.kind === "confirm" ? (
            // Диалоги тасдиқ майдон надорад, вале ошкоро мегӯяд, ки пас аз
            // зеркунӣ бо ҳисобномаи муштарӣ ЧӢ мешавад.
            <p className="notice">{t("platform.payments.confirmEffect")}</p>
          ) : (
            <div className="field">
              <label htmlFor="pay-action-reason">
                {t("platform.billing.field.reason")}
              </label>
              <textarea
                id="pay-action-reason"
                rows={3}
                maxLength={255}
                value={actionReason}
                onChange={(event) => setActionReason(event.target.value)}
              />
              <span className="muted">
                {action.kind === "reject"
                  ? t("platform.payments.rejectReasonRequired")
                  : t("platform.payments.refundReasonRequired")}
              </span>
            </div>
          )}

          {mutation.error !== null ? (
            <PlatformErrorView state={mutation.error} t={t} />
          ) : null}
        </PlatformDialog>
      ) : null}

      {mutation.successKey !== "" && !recording && action === null ? (
        <p className="success">{t(mutation.successKey)}</p>
      ) : null}
      {/*
        Хато берун аз диалог низ нишон дода мешавад: агар диалог пӯшида бошад
        (масалан, амали дигар), оператор набояд хатои бесадо бигирад —
        `PlatformErrorView` `request_id`-ро низ чоп мекунад.
      */}
      {mutation.error !== null && !recording && action === null ? (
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
                    <Link href={`/companies/${row.company_id}`}>
                      {row.company_name}
                    </Link>
                  </td>
                  <td data-label={t("platform.payments.column.invoice")}>
                    {row.invoice_number === ""
                      ? t("platform.payments.noInvoice")
                      : row.invoice_number}
                  </td>
                  <td data-label={t("platform.payments.column.provider")}>
                    {platformStatusLabel(
                      locale,
                      "paymentProvider",
                      row.provider,
                    )}
                    {row.provider === "manual" ? (
                      // Нишонаи МАТНӢ, на ранг: чопи сиёҳу сафед ва
                      // скринридер ҳамон огоҳиро мегиранд.
                      <span
                        className="badge"
                        title={t("platform.payments.manualHint")}
                      >
                        {t("platform.payments.manualBadge")}
                      </span>
                    ) : null}
                  </td>
                  {/* Сатри `Decimal` АЙНАН — ҳеҷ табдили ададӣ. */}
                  <td data-label={t("platform.payments.column.amount")}>
                    {row.amount} {row.currency}
                  </td>
                  <td data-label={t("platform.payments.column.status")}>
                    <PlatformStatusPlate code={row.status}>
                      {platformStatusLabel(locale, "paymentStatus", row.status)}
                    </PlatformStatusPlate>
                  </td>
                  {/*
                    `title` низ МАСКШУДА мемонад: гузоштани қимати пурра дар
                    он маскро бемаъно мекард — як ҳаракати муш кофӣ буд.
                  */}
                  <td
                    data-label={t("platform.payments.column.externalId")}
                    title={t("platform.payments.externalIdMasked")}
                  >
                    {maskTail(row.external_id)}
                  </td>
                  <td data-label={t("platform.payments.column.receivedAt")}>
                    {orDash(formatDateTime(locale, row.received_at))}
                  </td>
                  <td data-label={t("platform.payments.column.failureReason")}>
                    {orDash(row.failure_reason)}
                  </td>
                  <td data-label={t("platform.common.actions")}>
                    {actionsFor(row.status).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        // Рад/баргардонидан — хатарнок (сурх); тасдиқ муқаррарӣ.
                        className={kind === "confirm" ? undefined : "danger"}
                        // `data-testid` ID-и САТРРО дар бар мегирад: як
                        // саҳифа даҳҳо сатр дорад ва testid-и умумӣ дар
                        // тест `getAllBy…`-и шикананда талаб мекард.
                        data-testid={`platform-payment-${kind}-${row.id}`}
                        disabled={mutation.busy}
                        onClick={() => openAction(kind, row)}
                      >
                        {kind === "confirm" ? <IconCheck size={16} /> : <IconWarning size={16} />}
                        {t(`platform.payments.action.${kind}`)}
                      </button>
                    ))}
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
