"use client";

// Тафсилоти ҳисобномаи таъминкунанда (Phase 7.5): сатрҳо, ҷамъҳои СЕРВЕР,
// ПАНЕЛИ МУТОБИҚАТИ СЕҶОНИБА, тасдиқ, пардохтҳо, замимаҳо ва таърих.
//
// *** ЧАРО ҲАМАИ ҶАМЪҲО АЗ СЕРВЕР ***
// `outstanding_amount = total_amount − paid_amount` содда ба назар мерасад,
// вале дар клиент он `parseFloat` мехоҳад ва дар ҳисоби ҳазор сатр аз ledger
// ҷудо мешавад. Ҳар рақами ин саҳифа сатри `Decimal`-и backend аст.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  InvoiceAttachment,
  InvoiceMatchFlag,
  InvoiceMatchLine,
  InvoiceMatchResult,
  PaymentAllocation,
  VendorInvoice,
  VendorInvoiceLine,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_TONES,
  FinanceAmountRow,
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceGuard,
  FinanceLoadingState,
  FinancePageHeader,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  badgeStyle,
  controlStyle,
  counterpartyText,
  dateText,
  financePayablesRoutes,
  invoiceActionsFor,
  invoiceMatchAction,
  isForbiddenError,
  isInvoiceEditable,
  isNotFoundError,
  moneyText,
  panelStyle,
  shortId,
  useFinanceError,
  useFinanceMutation,
  useInvoiceAllocations,
  useInvoiceSummary,
  useVendorInvoice,
  type FinanceActionSpec,
  type FinanceColumn,
  type InvoiceAction,
} from "../../../../features/finance/payables";

// =============================================================================
// Амалҳои ҳисобнома
// =============================================================================

type InvoiceTransition = Exclude<InvoiceAction, "match">;

function InvoiceActions({
  invoice,
  onUpdated,
  onReload,
}: {
  invoice: VendorInvoice;
  onUpdated: (next: VendorInvoice) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const [pendingSpec, setPendingSpec] = useState<FinanceActionSpec<InvoiceAction> | null>(null);
  const [reason, setReason] = useState("");

  const transition = useFinanceMutation(
    (spec: FinanceActionSpec<InvoiceAction>) => {
      const action = spec.action as InvoiceTransition;
      return client.finance.invoices[action](
        invoice.id,
        reason === "" ? {} : { reason },
        invoice.row_version
      );
    },
    {
      onSuccess: (next) => {
        onUpdated(next);
        setPendingSpec(null);
        setReason("");
      },
    }
  );

  const actions = invoiceActionsFor(invoice.status, hasPermission);
  if (actions.length === 0) return null;

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((spec) => (
          <button
            key={spec.action}
            type="button"
            className="bhf-focusable"
            onClick={() => {
              transition.reset();
              setReason("");
              setPendingSpec(spec);
            }}
          >
            {t(spec.labelKey)}
          </button>
        ))}
      </div>

      <FinanceDialog
        open={pendingSpec !== null && !errors.isStale(transition.error)}
        title={pendingSpec ? t(pendingSpec.labelKey) : ""}
        message={
          pendingSpec?.action === "approve"
            ? t("finance.invoices.approveHint")
            : pendingSpec?.action === "dispute"
              ? t("finance.invoices.disputeHint")
              : undefined
        }
        danger={pendingSpec?.danger === true}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={pendingSpec?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingSpec !== null) void transition.mutate(pendingSpec);
        }}
        onCancel={() => {
          setPendingSpec(null);
          setReason("");
          transition.reset();
        }}
      >
        <FinanceField
          label={t("finance.common.field.reason")}
          htmlFor="invoice-action-reason"
          hint={pendingSpec?.requiresReason === true ? t("finance.common.reasonRequired") : undefined}
          required={pendingSpec?.requiresReason === true}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="invoice-action-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </FinanceField>
      </FinanceDialog>

      <FinanceVersionConflictDialog
        error={transition.error}
        onReload={() => {
          transition.reset();
          setPendingSpec(null);
          onReload();
        }}
        onDismiss={transition.reset}
      />
    </>
  );
}

// =============================================================================
// Панели мутобиқати сеҷониба
// =============================================================================

function MatchFlagBadge({ flag }: { flag: InvoiceMatchFlag }) {
  const { t } = useLocale();
  const palette = FINANCE_TONES.warning;
  return (
    <span
      data-flag={flag}
      style={{
        ...badgeStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
      }}
    >
      {t(`${FINANCE_NAMESPACES.matchFlag}.${flag}`)}
    </span>
  );
}

function MatchPanel({
  invoice,
  onMatched,
}: {
  invoice: VendorInvoice;
  onMatched: (next: VendorInvoice) => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const spec = invoiceMatchAction(hasPermission);

  /**
   * Натиҷаи ТАФСИЛӢ (сатрҳо, таҳаммул, лаҳзаи санҷиш) дар ҳуҷҷат нигоҳ дошта
   * НАМЕШАВАД — дар он танҳо `match_status` ва `match_flags` мемонанд.
   * Бинобар ин ҷадвали тафсилот танҳо пас аз даъвати ОШКОРО пайдо мешавад.
   */
  const [detail, setDetail] = useState<InvoiceMatchResult | null>(null);

  const match = useFinanceMutation(() => client.finance.invoices.match(invoice.id), {
    onSuccess: (result) => {
      setDetail(result);
      // `match/` ҳолати ҳуҷҷатро МЕНАВИСАД — сарлавҳа бояд ҳамон лаҳза
      // рақами навро нишон диҳад, вагарна корбар «мутобиқат кардам, вале
      // ҳеҷ чиз тағйир наёфт»-ро мебинад.
      onMatched({
        ...invoice,
        match_status: result.match_status,
        match_flags: result.match_flags,
      });
    },
  });

  const lineColumns: ReadonlyArray<FinanceColumn<InvoiceMatchLine>> = [
    {
      key: "line",
      header: t("finance.invoices.matchLineColumn"),
      render: (row) => shortId(row.line_id),
    },
    {
      key: "ordered",
      header: t("finance.invoices.matchOrdered"),
      numeric: true,
      render: (row) => moneyText(row.ordered),
    },
    {
      key: "received",
      header: t("finance.invoices.matchReceived"),
      numeric: true,
      render: (row) => moneyText(row.received),
    },
    {
      key: "invoiced",
      header: t("finance.invoices.matchInvoiced"),
      numeric: true,
      render: (row) => moneyText(row.invoiced),
    },
    {
      key: "po_price",
      header: t("finance.invoices.matchPoPrice"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => moneyText(row.po_price),
    },
    {
      key: "invoice_price",
      header: t("finance.invoices.matchInvoicePrice"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => moneyText(row.invoice_price),
    },
    {
      key: "flags",
      header: t("finance.invoices.matchFlagsTitle"),
      render: (row) => (
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {row.flags.map((flag) => (
            <MatchFlagBadge key={flag} flag={flag} />
          ))}
        </span>
      ),
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.invoices.matchTitle")}</h2>
        {spec === null ? null : (
          <button
            type="button"
            className="bhf-focusable"
            disabled={match.loading}
            onClick={() => void match.mutate()}
          >
            {match.loading ? t("finance.common.saving") : t(spec.labelKey)}
          </button>
        )}
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.invoices.matchHint")}
      </p>

      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <FinanceStatusBadge
          code={invoice.match_status}
          namespace={FINANCE_NAMESPACES.matchStatus}
        />
        {invoice.match_flags.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>
            {t("finance.invoices.matchNoFlags")}
          </span>
        ) : (
          invoice.match_flags.map((flag) => <MatchFlagBadge key={flag} flag={flag} />)
        )}
      </div>

      {match.error !== null ? (
        <FinanceErrorState
          compact
          variant={
            isForbiddenError(match.error)
              ? "forbidden"
              : errors.isBusinessRule(match.error)
                ? "businessRule"
                : "error"
          }
          message={errors.message(match.error)}
          requestId={errors.requestId(match.error)}
          requiredPermission={errors.requiredPermission(match.error)}
        />
      ) : null}

      {detail === null ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("finance.invoices.matchNotRun")}
        </p>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 16, flexWrap: "wrap", fontSize: 12 }}>
            <span>{`${t("finance.invoices.matchTolerance")}: ${detail.tolerance_percent}`}</span>
            <span>{`${t("finance.invoices.matchCheckedAt")}: ${detail.checked_at}`}</span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("finance.invoices.matchToleranceHint")}
          </p>
          {detail.lines.length === 0 ? (
            <FinanceEmptyState compact title={t("finance.invoices.matchNoFlags")} hint="" />
          ) : (
            <FinanceTable
              caption={t("finance.invoices.matchTitle")}
              columns={lineColumns}
              rows={detail.lines}
              rowKey={(row) => row.line_id}
            />
          )}
        </div>
      )}
    </section>
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

function InvoiceDetailContent({ invoiceId }: { invoiceId: string }) {
  const { t } = useLocale();
  const errors = useFinanceError();

  const detail = useVendorInvoice(invoiceId);
  const summary = useInvoiceSummary(invoiceId);
  const allocations = useInvoiceAllocations(invoiceId);

  const invoice = detail.data;

  if (detail.loading && invoice === null) return <FinanceLoadingState rows={6} />;

  if (invoice === null) {
    const notFound = isNotFoundError(detail.error);
    const forbidden = isForbiddenError(detail.error);
    return (
      <FinanceErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        onRetry={notFound || forbidden ? undefined : detail.reload}
      />
    );
  }

  const lineColumns: ReadonlyArray<FinanceColumn<VendorInvoiceLine>> = [
    {
      key: "description",
      header: t("finance.common.field.description"),
      render: (row) => (row.description === "" ? shortId(row.cost_code) : row.description),
    },
    {
      key: "cost_code",
      header: t("finance.common.field.costCode"),
      hideOnMobile: true,
      render: (row) => shortId(row.cost_code),
    },
    {
      key: "quantity",
      header: t("finance.common.field.quantity"),
      numeric: true,
      render: (row) => moneyText(row.quantity),
    },
    {
      key: "unit_rate",
      header: t("finance.common.field.unitRate"),
      numeric: true,
      render: (row) => moneyText(row.unit_rate),
    },
    {
      key: "tax_percent",
      header: t("finance.invoiceLines.taxPercent"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => moneyText(row.tax_percent),
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => moneyText(row.amount),
    },
    {
      key: "po_line",
      header: t("finance.invoiceLines.poLine"),
      hideOnMobile: true,
      render: (row) => (row.po_line === null ? t("finance.common.notSet") : shortId(row.po_line)),
    },
  ];

  const allocationColumns: ReadonlyArray<FinanceColumn<PaymentAllocation>> = [
    {
      key: "payment",
      header: t("finance.payments.title"),
      render: (row) => shortId(row.payment),
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => moneyText(row.amount),
    },
    {
      key: "created_at",
      header: t("finance.payments.paymentDate"),
      render: (row) => dateText(row.created_at),
    },
  ];

  const attachmentColumns: ReadonlyArray<FinanceColumn<InvoiceAttachment>> = [
    {
      key: "title",
      header: t("finance.common.field.title"),
      render: (row) => (row.title === "" ? shortId(row.file) : row.title),
    },
    {
      key: "created_at",
      header: t("finance.common.field.createdAt"),
      render: (row) => dateText(row.created_at),
    },
  ];

  const title = invoice.number === "" ? shortId(invoice.id) : invoice.number;
  const allocationRows = allocations.data?.results ?? [];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={title}
        subtitle={t("finance.invoices.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.invoices.title"), href: financePayablesRoutes.invoices },
          { label: title },
        ]}
        backHref={financePayablesRoutes.invoices}
        backLabel={t("finance.invoices.title")}
        badges={
          <>
            <FinanceStatusBadge
              code={invoice.status}
              namespace={FINANCE_NAMESPACES.invoiceStatus}
            />
            <FinanceStatusBadge
              code={invoice.match_status}
              namespace={FINANCE_NAMESPACES.matchStatus}
            />
          </>
        }
        meta={
          <>
            <span>
              {`${t("finance.invoices.invoiceNumber")}: ${invoice.invoice_number}`}
            </span>
            <span>
              {`${t("finance.common.field.counterparty")}: ${counterpartyText(
                invoice.counterparty_label,
                t("finance.common.notSet")
              )}`}
            </span>
            <span>{`${t("finance.invoices.invoiceDate")}: ${dateText(invoice.invoice_date)}`}</span>
            <span>
              {`${t("finance.invoices.dueDate")}: ${dateText(
                invoice.due_date,
                t("finance.common.notSet")
              )}`}
            </span>
            {invoice.contract === null ? null : (
              <span>
                {`${t("finance.invoices.contract")}: `}
                <Link
                  href={financePayablesRoutes.contract(invoice.contract)}
                  className="bhf-focusable"
                >
                  {shortId(invoice.contract)}
                </Link>
              </span>
            )}
            {invoice.purchase_order === null ? null : (
              <span>
                {`${t("finance.invoices.purchaseOrder")}: ${shortId(invoice.purchase_order)}`}
              </span>
            )}
            {isInvoiceEditable(invoice.status) ? null : (
              <span>{t("finance.invoices.duplicateHint")}</span>
            )}
          </>
        }
        actions={
          <InvoiceActions
            invoice={invoice}
            onUpdated={(next) => {
              detail.setData(next);
              summary.reload();
            }}
            onReload={() => {
              detail.reload();
              summary.reload();
            }}
          />
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.invoices.summaryTitle")}</h2>
        {summary.loading && summary.data === null ? (
          <FinanceLoadingState variant="inline" label={t("finance.common.loadingNumbers")} />
        ) : null}
        <div className="stack" style={{ gap: 6, maxWidth: 460, marginLeft: "auto", width: "100%" }}>
          <FinanceAmountRow
            label={t("finance.invoices.linesTotal")}
            value={moneyText(summary.data?.lines_total)}
          />
          <FinanceAmountRow
            label={t("finance.invoices.subtotal")}
            value={moneyText(invoice.subtotal)}
          />
          <FinanceAmountRow
            label={t("finance.invoices.taxAmount")}
            value={moneyText(invoice.tax_amount)}
          />
          <FinanceAmountRow
            label={t("finance.invoices.discountAmount")}
            value={moneyText(invoice.discount_amount)}
          />
          <FinanceAmountRow
            label={t("finance.invoices.totalAmount")}
            value={moneyText(invoice.total_amount)}
            currency={invoice.currency}
            strong
          />
          <FinanceAmountRow
            label={t("finance.invoices.paidAmount")}
            value={moneyText(invoice.paid_amount)}
          />
          <FinanceAmountRow
            label={t("finance.common.term.outstanding")}
            value={moneyText(invoice.outstanding_amount)}
            hint={t("finance.common.term.outstandingHint")}
            currency={invoice.currency}
            strong
          />
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: "right" }}>
          {t("finance.common.serverCalculated")}
        </p>
      </section>

      <MatchPanel invoice={invoice} onMatched={(next) => detail.setData(next)} />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.invoiceLines.title")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.invoiceLines.linksHint")}
        </p>
        {invoice.lines.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.invoiceLines.emptyTitle")}
            hint={t("finance.invoiceLines.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.invoiceLines.title")}
            columns={lineColumns}
            rows={invoice.lines}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.invoices.paymentsTitle")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.paymentAllocations.readOnlyHint")}
        </p>
        {allocations.loading && allocationRows.length === 0 ? (
          <FinanceLoadingState variant="inline" />
        ) : allocationRows.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.paymentAllocations.emptyTitle")}
            hint={t("finance.paymentAllocations.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.invoices.paymentsTitle")}
            columns={allocationColumns}
            rows={allocationRows}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.invoices.attachmentsTitle")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.invoices.attachmentsHint")}
        </p>
        {invoice.attachments.length === 0 ? (
          <FinanceEmptyState compact title={t("finance.common.empty")} hint="" />
        ) : (
          <FinanceTable
            caption={t("finance.invoices.attachmentsTitle")}
            columns={attachmentColumns}
            rows={invoice.attachments}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.invoices.timelineTitle")}</h2>
        <ol className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
          <li className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("finance.common.field.createdAt")}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {dateText(invoice.created_at)}
            </span>
          </li>
          {allocationRows.map((row) => (
            <li key={row.id} className="stack" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>
                {`${t("finance.paymentAllocations.allocated")}: ${moneyText(row.amount)}`}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                {dateText(row.created_at)}
              </span>
            </li>
          ))}
          <li className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("finance.common.field.updatedAt")}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {dateText(invoice.updated_at)}
            </span>
          </li>
        </ol>
      </section>
    </div>
  );
}

export default function FinanceInvoiceDetailPage() {
  const params = useParams();
  const raw = params.invoiceId;
  const invoiceId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <FinanceGuard>
      <InvoiceDetailContent invoiceId={invoiceId} />
    </FinanceGuard>
  );
}
