"use client";

// Ҳисобномаҳои ПЛАТФОРМА (Phase 11.7–11.10) — `GET /api/v1/billing/invoices/`.
//
// *** ЧАРО ҲАР МАБЛАҒ САТР МЕМОНАД ***
// `subtotal`/`total`/`amount_due` ҳама `Decimal(16, 2)`-и DRF мебошанд ва
// маҳз ба `formatMoney` (BigInt) мераванд. `parseFloat("1250.10")` дар
// ҳисобнома хатои ВОҚЕИИ пул аст ва он дар ҳуҷҷати молиявӣ намоён мешавад.
//
// *** ЧАРО `amount_due` ҲИСОБ НАМЕШАВАД ***
// Он дар модел `property` аст ва аллакай дар ҷавоб меояд. Ҳисоби
// `total - amount_paid` дар клиент нусхаи дуюми қоида месохт ва ҳангоми
// баргардонидан (`refunded`) аз асл дур мешуд.
//
// *** ЧАРО ТУГМАИ «ДИДАН» ДИАЛОГ МЕКУШОЯД, НА САҲИФАИ НАВ ***
// `BillingInvoiceDetailSerializer` сатрҳо ва пардохтҳоро дар ҲАМОН як ҷавоб
// меорад — саҳифаи ҷудо танҳо як гузариши иловагӣ мебуд. Тугмаи «Чоп»
// ҳамон диалогро ба `window.print()` медиҳад.
//
// *** ЧАРО ДИГАР ҲЕҶ ҶО «PDF» НАВИШТА НАМЕШАВАД (P0-3) ***
// Ҳарду тугмаи ин саҳифа матни `saas.billing.download` = «Боргирии PDF»-ро
// мегирифтанд: якум диалог мекушод, дуюм `window.print()` медод. Дар ҳамон
// вақт дар лоиҳа рендери PDF ҚАСДАН вуҷуд надорад — қарори он ҳам дар
// `views_billing` (`download` HTML медиҳад) ва ҳам дар
// `executive/services_reports` сабт шудааст. Яъне тугма дар ҳар се забон
// чизеро ваъда медод, ки система умуман сохта наметавонад. Ҳалли ростқавлона
// иваз кардани НОМ буд, на сохтани PDF: «Дидан» ва «Чоп» + огоҳии ошкор
// (ҳамон намунаи `executive.review.print`/`printHint`).
//
// *** ЧӢ ИЛОВА ШУД: ТУГМАИ ПАРДОХТ ***
// То мавҷи пешин ин саҳифа ЯГОНА тугма дошт — ҳамон «Боргирии PDF»-и
// болоӣ. Дар ҳамон вақт
// `checkout` ва `declare-payment` — ду ЯГОНА сарҳади пули муштарӣ — дар
// backend кор мекарданд, вале дар тамоми frontend ҳатто як ишора ба онҳо
// набуд. Натиҷаи амалӣ: муштарӣ ҳисобномаи SaaS-и худро пардохт карда
// НАМЕТАВОНИСТ, дар ҳоле ки занҷири dunning ӯро ба
// `past_due -> grace_period -> suspended` мебурд.
//
// *** ЧАРО ДУ ДИАЛОГИ ҶУДО, НА ЯК ***
// «Дидан» амали ХОНИШ аст ва бе ҳеҷ оқибат баста мешавад; «Пардохт» амали
// ПУЛ аст, ҳолати форма ва хатои сервер дорад. Дар як диалог ҳолати эъломияи
// нимкора ҳангоми варақгардонии ҳисобномаҳо боқӣ мемонд.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { BillingCheckout, BillingInvoice, BillingInvoiceDetail } from "@buildhub/types";
import { Button, IconExternal, Panel, bhColors, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../../features/saas/navigation";
import {
  EMPTY_TEXT,
  SAAS_NAMESPACES,
  SAAS_PERMISSIONS,
  SaasDialog,
  SaasErrorState,
  SaasField,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  SaasPagination,
  SaasStatusBadge,
  SaasTable,
  dateText,
  moneyText,
  newIdempotencyKey,
  saasControlStyle,
  useSaasError,
  useSaasList,
  useSaasMutation,
  useSaasQuery,
  useSaasSharedStyles,
  type SaasColumn,
} from "../../../../features/saas/shared";
import { INVOICE_STATUS_TONES } from "../../../../features/saas/shared/styles";

export default function InvoicesPage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.billingView}>
      <InvoicesBody />
    </SaasGuard>
  );
}

const NO_FILTERS = {} as const;

function InvoicesBody() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();
  useSaasSharedStyles();

  const list = useSaasList<BillingInvoice, Record<string, never>>({
    defaults: NO_FILTERS,
    fetch: (params) => client.saas.billing.invoices(params),
  });

  const [openId, setOpenId] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<BillingInvoice | null>(null);

  const detail = useSaasQuery<BillingInvoiceDetail>(
    () => client.saas.billing.invoice(openId as string),
    { enabled: openId !== null, deps: [openId ?? ""] }
  );

  const onPrint = useCallback(() => {
    // Диалог аллакай дар DOM аст — чопи браузер ҳамон мазмунро мебарад.
    if (typeof window !== "undefined") window.print();
  }, []);

  const columns: ReadonlyArray<SaasColumn<BillingInvoice>> = useMemo(
    () => [
      {
        key: "number",
        header: t("saas.billing.number"),
        render: (row) => <strong>{row.number || EMPTY_TEXT}</strong>,
      },
      {
        key: "period",
        header: t("saas.billing.period"),
        render: (row) =>
          `${dateText(locale, row.period_start)} — ${dateText(locale, row.period_end)}`,
      },
      {
        key: "issued",
        header: t("saas.billing.issuedAt"),
        hideOnMobile: true,
        render: (row) => dateText(locale, row.issued_at),
      },
      {
        key: "due",
        header: t("saas.billing.dueAt"),
        render: (row) => dateText(locale, row.due_date),
      },
      {
        key: "total",
        header: t("saas.billing.total"),
        numeric: true,
        // Сатри ХОМ дар `data-amount` — ҳеҷ табдил.
        render: (row) => (
          <span data-amount={row.total}>{moneyText(locale, row.total, row.currency)}</span>
        ),
      },
      {
        key: "due_amount",
        header: t("saas.billing.amount"),
        numeric: true,
        render: (row) => (
          <span data-amount-due={row.amount_due}>
            {moneyText(locale, row.amount_due, row.currency)}
          </span>
        ),
      },
      {
        key: "status",
        header: t("saas.common.showing"),
        render: (row) => (
          <SaasStatusBadge
            code={row.status}
            namespace={SAAS_NAMESPACES.invoiceStatus}
            toneMap={INVOICE_STATUS_TONES}
            withDot
          />
        ),
      },
      {
        key: "actions",
        header: t("saas.common.action.manage"),
        render: (row) => (
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <Button
              variant="secondary"
              size="sm"
              data-testid={`invoice-open-${row.id}`}
              onClick={() => setOpenId(row.id)}
            >
              {t("saas.billing.view")}
            </Button>
            {/*
              Тугма танҳо дар ҳуҷҷати воқеан пардохтшаванда пайдо мешавад.
              Дар ҳуҷҷати баста он фиреб мебуд: backend 422
              `billing_invoice_not_payable` медиҳад ва корбар сабабро
              намефаҳмид.
            */}
            {isPayable(row) ? (
              <Button
                variant="outline"
                size="sm"
                data-testid={`invoice-pay-${row.id}`}
                onClick={() => setPayTarget(row)}
              >
                {t("saas.billing.pay")}
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [locale, t]
  );

  if (list.error !== null && list.items.length === 0) {
    return (
      <SaasErrorState
        variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
        message={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        onRetry={list.reload}
      />
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.billing.invoices")}
        subtitle={t("saas.billing.subtitle")}
        breadcrumbs={saasNavTrail("/settings/billing/invoices").map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
      />

      <SaasTable
        columns={columns}
        rows={list.items}
        rowKey={(row) => row.id}
        caption={t("saas.billing.invoicesCaption")}
        loading={list.loading}
      />

      <SaasPagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />

      <SaasDialog
        open={openId !== null}
        title={detail.data?.number ?? t("saas.billing.invoices")}
        cancelLabel={t("saas.common.action.close")}
        confirmLabel={t("saas.billing.print")}
        onConfirm={onPrint}
        onCancel={() => setOpenId(null)}
      >
        {/*
          Огоҳии ошкор дар паҳлӯи тугма меистад, на дар ҳуҷҷат: маҳз ин ҷумла
          интизории «файли PDF ҳозир меафтад»-ро пеш аз клик мебандад.
        */}
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("saas.billing.printHint")}
        </p>

        {detail.loading && detail.data === null ? (
          <SaasLoadingState variant="inline" rows={4} />
        ) : detail.error !== null ? (
          <SaasErrorState
            message={errors.message(detail.error)}
            requestId={errors.requestId(detail.error)}
            onRetry={detail.reload}
            compact
          />
        ) : detail.data === null ? null : (
          <InvoiceDetail invoice={detail.data} />
        )}
      </SaasDialog>

      {payTarget === null ? null : (
        <PayDialog
          invoice={payTarget}
          onClose={() => setPayTarget(null)}
          onDeclared={list.reload}
        />
      )}
    </div>
  );
}

/**
 * Оё ҳуҷҷат воқеан пардохт мехоҳад?
 *
 * *** ЧАРО МАБЛАҒ БО REGEX САНҶИДА МЕШАВАД, НА БО `parseFloat` ***
 * `amount_due` `Decimal(16, 2)`-и DRF аст ва САТР мемонад (ниг. сарлавҳаи
 * файл). `parseFloat("0.00") === 0` дуруст кор мекард, вале он дари
 * `parseFloat`-ро дар ҳуҷҷати молиявӣ мекушод — маҳз ҳамон дар, ки ин файл
 * қасдан баста нигоҳ медорад. Саволи мо танҳо «оё ягон рақами ғайрисифр
 * ҳаст?» аст ва он бе ҳеҷ табдили адад ҷавоб дорад.
 */
function isPayable(invoice: BillingInvoice): boolean {
  const payableStatus = invoice.status === "open" || invoice.status === "past_due";
  return payableStatus && /[1-9]/.test(invoice.amount_due);
}

interface PayDialogProps {
  invoice: BillingInvoice;
  onClose: () => void;
  onDeclared: () => void;
}

/**
 * Диалоги пардохт — ду сарҳади ВОҚЕИИ backend дар як экран.
 *
 * 1. `checkout` — provider-и ҷорӣ, дастури ӯ ва (агар бошад) саҳифаи пардохт;
 * 2. `declare-payment` — эъломияи боҷи бонкӣ.
 *
 * *** ЧАРО НОКОМИИ `checkout` ДИАЛОГРО НАМЕБАНДАД ***
 * Provider метавонад хомӯш ё бе калид бошад (422
 * `billing_payment_provider_unknown`), вале роҳи ДАСТӢ ҳамоно кор мекунад.
 * Бастани форма дар он ҳолат муштариро маҳз ба ҳамон вазъият бармегардонд,
 * ки ин мавҷ мебандад: пул ҳаст, роҳи гуфтани он нест.
 *
 * *** ЧАРО КАЛИДИ ИДЕМПОТЕНТӢ БА МАЗМУНИ ФОРМА БАСТА МЕШАВАД ***
 * View `@idempotent(scope="billing_declare_payment")` дорад. Калиди НАВ дар
 * ҳар кӯшиш ҳимояро бемаъно мекард — такрори шабакавӣ ду эъломияи ҳамон боҷ
 * месохт. Калиди ЯГОНАИ доимӣ бошад баръакс: корбар рақами боҷро ислоҳ
 * мекард ва сервер 409 `idempotency_key_conflict` медод, зеро бадан фарқ
 * мекунад. Аз ин рӯ калид ба ҷуфти «маблағ + рақами боҷ» баста мешавад.
 */
function PayDialog({ invoice, onClose, onDeclared }: PayDialogProps) {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();

  const [checkout, setCheckout] = useState<BillingCheckout | null>(null);
  const [amount, setAmount] = useState(invoice.amount_due);
  const [reference, setReference] = useState("");
  const [declared, setDeclared] = useState(false);
  const [keys] = useState(() => new Map<string, string>());

  // Дастури provider ҲАМЕША аз СЕРВЕР меояд: реквизити бонк дар мизоҷ такрор
  // мешуд ва рӯзи иваз шудани ҳисоб хомӯшона кӯҳна мемонд.
  useEffect(() => {
    let cancelled = false;
    client.saas.billing
      .checkout(invoice.id)
      .then((result) => {
        if (!cancelled) setCheckout(result);
      })
      .catch(() => {
        // Қасдан фурӯ бурда мешавад — ниг. docstring. Роҳи дастии поён
        // ҳамоно дастрас аст ва хатои provider ба он дахл надорад.
        if (!cancelled) setCheckout(null);
      });
    return () => {
      cancelled = true;
    };
  }, [client, invoice.id]);

  const declare = useSaasMutation(
    (body: { amount: string; reference: string }) => {
      const signature = `${body.amount}|${body.reference}`;
      let key = keys.get(signature);
      if (key === undefined) {
        key = newIdempotencyKey();
        keys.set(signature, key);
      }
      return client.saas.billing.declarePayment(invoice.id, body, key);
    },
    {
      onSuccess: () => {
        setDeclared(true);
        // Ҳисобнома КУШОДА мемонад, вале ҷузъиёти он акнун эъломияи нави
        // `pending`-ро нишон медиҳад.
        onDeclared();
      },
    }
  );

  const trimmedReference = reference.trim();
  const canSubmit = trimmedReference.length > 0 && !declare.loading && !declared;

  const onSubmit = useCallback(() => {
    if (!canSubmit) return;
    void declare.mutate({ amount, reference: trimmedReference });
  }, [amount, canSubmit, declare, trimmedReference]);

  return (
    <SaasDialog
      open
      title={t("saas.billing.payTitle")}
      message={`${invoice.number} · ${moneyText(locale, invoice.amount_due, invoice.currency)}`}
      cancelLabel={t("saas.common.action.close")}
      pending={declare.loading}
      onCancel={onClose}
    >
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("saas.billing.payHint")}
      </p>

      {checkout?.is_demo ? (
        <p role="status" style={{ margin: 0, fontWeight: 600 }}>
          {t("saas.billing.demoProvider")}
        </p>
      ) : null}

      {checkout !== null && checkout.instructions !== "" ? (
        <section className="stack" style={{ gap: 4 }}>
          <strong style={{ fontSize: 13 }}>{t("saas.billing.paymentInstructions")}</strong>
          <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{checkout.instructions}</p>
        </section>
      ) : null}

      {/*
        Provider-и дастӣ саҳифаи пардохт НАДОРАД ва `checkout_url` он ҷо
        `null` мемонад (§11.9). Тугмае, ки ба `null` мебарад, аз набудани
        тугма бадтар аст.
      */}
      {checkout?.checkout_url ? (
        <a
          className="bh-btn"
          data-variant="primary"
          data-testid="checkout-link"
          href={checkout.checkout_url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ justifySelf: "start" }}
        >
          {t("saas.billing.checkoutOpen")}
          <IconExternal size={14} />
        </a>
      ) : null}

      <Panel as="section" tone="sunken" padding={16} style={{ display: "grid", gap: 10 }}>
        <strong style={{ fontSize: 13 }}>{t("saas.billing.declareTitle")}</strong>

        <SaasField label={t("saas.billing.declareAmount")} htmlFor="declare-amount" required>
          {({ describedBy, invalid }) => (
            <input
              id="declare-amount"
              data-testid="declare-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              aria-describedby={describedBy}
              disabled={declared}
              onChange={(event) => setAmount(event.target.value)}
              style={saasControlStyle(invalid)}
            />
          )}
        </SaasField>

        <SaasField
          label={t("saas.billing.declareReference")}
          htmlFor="declare-reference"
          hint={t("saas.billing.declareReferenceHint")}
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="declare-reference"
              data-testid="declare-reference"
              type="text"
              value={reference}
              aria-describedby={describedBy}
              disabled={declared}
              onChange={(event) => setReference(event.target.value)}
              style={saasControlStyle(invalid)}
            />
          )}
        </SaasField>

        {declared ? (
          <p role="status" style={{ margin: 0, fontWeight: 600 }}>
            {t("saas.billing.declarePending")}
          </p>
        ) : (
          <div>
            <Button
              variant={checkout?.checkout_url ? "secondary" : "primary"}
              data-testid="declare-submit"
              onClick={onSubmit}
              disabled={!canSubmit}
            >
              {t("saas.billing.declareSubmit")}
            </Button>
          </div>
        )}

        {declare.error === null ? null : (
          <p data-testid="declare-error" role="alert" className="error" style={{ margin: 0 }}>
            {errors.message(declare.error)}
          </p>
        )}
      </Panel>
    </SaasDialog>
  );
}

function InvoiceDetail({ invoice }: { invoice: BillingInvoiceDetail }) {
  const { t, locale } = useLocale();

  return (
    <div className="stack" style={{ gap: 14 }}>
      <dl style={{ margin: 0, display: "grid" }}>
        <Row label={t("saas.billing.period")} value={`${dateText(locale, invoice.period_start)} — ${dateText(locale, invoice.period_end)}`} />
        <Row label={t("saas.subscription.plan")} value={invoice.plan_code} />
        <Row label={t("saas.billing.issuedAt")} value={dateText(locale, invoice.issued_at)} />
        <Row label={t("saas.billing.dueAt")} value={dateText(locale, invoice.due_date)} />
        <Row label={t("saas.billing.paidAt")} value={dateText(locale, invoice.paid_at)} />
      </dl>

      {/* Обёрткаи лағжанда — сатрҳои ҳисобнома дар экрани танг корт мешаванд. */}
      <div className="bhsa-table-wrap">
        <table className="bhsa-table">
          <caption style={{ textAlign: "left", fontWeight: 600, fontSize: 13, padding: "8px 12px" }}>
            {t("saas.billing.invoicesCaption")}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t("saas.billing.number")}</th>
              <th scope="col" data-numeric="1">
                {t("saas.billing.amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line) => (
              <tr key={line.id} data-invoice-line={line.id}>
                <td>
                  <span className="bhsa-cell-label" aria-hidden="true">
                    {t("saas.billing.number")}
                  </span>
                  <span>{line.description}</span>
                </td>
                <td data-numeric="1" data-amount={line.amount}>
                  <span className="bhsa-cell-label" aria-hidden="true">
                    {t("saas.billing.amount")}
                  </span>
                  <span>{moneyText(locale, line.amount, invoice.currency)}</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>{t("saas.billing.tax")}</td>
              <td data-numeric="1" data-amount={invoice.tax}>
                {moneyText(locale, invoice.tax, invoice.currency)}
              </td>
            </tr>
            <tr>
              <td>
                <strong>{t("saas.billing.total")}</strong>
              </td>
              <td data-numeric="1" data-amount={invoice.total}>
                <strong>{moneyText(locale, invoice.total, invoice.currency)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {invoice.payments.length === 0 ? null : (
        <section className="stack" style={{ gap: 4 }}>
          <strong style={{ fontSize: 13 }}>{t("saas.billing.paymentMethod")}</strong>
          <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 2, fontSize: 13 }}>
            {invoice.payments.map((payment) => (
              <li key={payment.id} data-payment={payment.id}>
                {moneyText(locale, payment.amount, payment.currency)} ·{" "}
                {t(`${SAAS_NAMESPACES.paymentStatus}.${payment.status}`)} ·{" "}
                {t(`${SAAS_NAMESPACES.paymentMethod}.${paymentMethodKey(payment.provider)}`)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * `BillingPayment.Provider` -> калиди луғати `saas.paymentMethod.*`.
 *
 * Луғат `card|bank_transfer|cash|invoice` дорад, вале backend
 * `manual|demo`-ро мефиристад — ду рӯйхати ГУНОГУН. Бе ин харита корбар
 * коди хоми `manual`-ро медид (§127). `demo` низ ба `invoice` меафтад: он
 * сандуқи санҷишист ва тарзи пардохти ҳақиқӣ надорад.
 */
function paymentMethodKey(provider: string): string {
  return provider === "manual" || provider === "demo" ? "invoice" : provider;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        padding: "6px 0",
        borderBottom: `1px solid ${bhColors.border}`,
        fontSize: 13,
      }}
    >
      <dt style={{ margin: 0, color: bhColors.textMuted }}>{label}</dt>
      <dd style={{ ...numericStyle, margin: 0, fontWeight: 600, whiteSpace: "normal" }}>
        {value || EMPTY_TEXT}
      </dd>
    </div>
  );
}
