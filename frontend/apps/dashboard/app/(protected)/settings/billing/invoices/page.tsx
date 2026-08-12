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

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { BillingInvoice, BillingInvoiceDetail } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../../features/saas/navigation";
import {
  EMPTY_TEXT,
  SAAS_NAMESPACES,
  SAAS_PERMISSIONS,
  SaasDialog,
  SaasErrorState,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  SaasPagination,
  SaasStatusBadge,
  SaasTable,
  dateText,
  moneyText,
  useSaasError,
  useSaasList,
  useSaasQuery,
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

  const list = useSaasList<BillingInvoice, Record<string, never>>({
    defaults: NO_FILTERS,
    fetch: (params) => client.saas.billing.invoices(params),
  });

  const [openId, setOpenId] = useState<string | null>(null);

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
          <button
            type="button"
            data-testid={`invoice-open-${row.id}`}
            onClick={() => setOpenId(row.id)}
          >
            {t("saas.billing.download")}
          </button>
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
        confirmLabel={t("saas.billing.download")}
        onConfirm={onPrint}
        onCancel={() => setOpenId(null)}
      >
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
    </div>
  );
}

function InvoiceDetail({ invoice }: { invoice: BillingInvoiceDetail }) {
  const { t, locale } = useLocale();

  return (
    <div className="stack" style={{ gap: 12 }}>
      <dl className="stack" style={{ gap: 4, margin: 0 }}>
        <Row label={t("saas.billing.period")} value={`${dateText(locale, invoice.period_start)} — ${dateText(locale, invoice.period_end)}`} />
        <Row label={t("saas.subscription.plan")} value={invoice.plan_code} />
        <Row label={t("saas.billing.issuedAt")} value={dateText(locale, invoice.issued_at)} />
        <Row label={t("saas.billing.dueAt")} value={dateText(locale, invoice.due_date)} />
        <Row label={t("saas.billing.paidAt")} value={dateText(locale, invoice.paid_at)} />
      </dl>

      <table>
        <caption style={{ textAlign: "left", fontWeight: 600 }}>
          {t("saas.billing.invoicesCaption")}
        </caption>
        <thead>
          <tr>
            <th>{t("saas.billing.number")}</th>
            <th>{t("saas.billing.amount")}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line) => (
            <tr key={line.id} data-invoice-line={line.id}>
              <td>{line.description}</td>
              <td data-amount={line.amount}>
                {moneyText(locale, line.amount, invoice.currency)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>{t("saas.billing.tax")}</td>
            <td data-amount={invoice.tax}>{moneyText(locale, invoice.tax, invoice.currency)}</td>
          </tr>
          <tr>
            <td>
              <strong>{t("saas.billing.total")}</strong>
            </td>
            <td data-amount={invoice.total}>
              <strong>{moneyText(locale, invoice.total, invoice.currency)}</strong>
            </td>
          </tr>
        </tfoot>
      </table>

      {invoice.payments.length === 0 ? null : (
        <section className="stack" style={{ gap: 4 }}>
          <strong>{t("saas.billing.paymentMethod")}</strong>
          <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 2 }}>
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
    <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
      <dt className="muted" style={{ margin: 0 }}>
        {label}
      </dt>
      <dd style={{ margin: 0, fontWeight: 600 }}>{value || EMPTY_TEXT}</dd>
    </div>
  );
}
