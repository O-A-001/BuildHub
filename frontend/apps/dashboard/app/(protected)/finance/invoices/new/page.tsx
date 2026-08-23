"use client";

// Ворид кардани ҳисобномаи таъминкунанда (Phase 7.5).
//
// *** `claimed_total` ДАЪВОи МУҲОСИБ АСТ, НА ТАЪИНОТИ ҶАМЪ ***
// Муҳосиб рақами КОҒАЗро менависад; сервер ҷамъи худро месозад ва фарқро 422
// `invoice_total_invalid` медиҳад. Бинобар ин ин ҷо ҳеҷ ҷамъи маҳаллӣ ҳисоб
// намешавад — вагарна форма ҳамон хатои коғазро «ислоҳ» мекард ва санҷиши
// сервер бемаъно мешуд.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  VendorInvoiceCreateBody,
  VendorInvoiceLineNestedBody,
} from "@buildhub/types/src/finance";
import { IconAdd, IconClose } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  FINANCE_PERMISSIONS,
  FinanceErrorState,
  FinanceField,
  FinanceGuard,
  FinancePageHeader,
  controlStyle,
  financePayablesRoutes,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
} from "../../../../features/finance/payables";

interface LineDraft {
  key: string;
  cost_code: string;
  description: string;
  quantity: string;
  unit_rate: string;
  tax_percent: string;
  po_line: string;
  goods_receipt_line: string;
}

function emptyLine(index: number): LineDraft {
  return {
    key: `invoice-line-${index}`,
    cost_code: "",
    description: "",
    quantity: "",
    unit_rate: "",
    tax_percent: "",
    po_line: "",
    goods_receipt_line: "",
  };
}

function InvoiceCreateForm() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useFinanceError();

  const [project, setProject] = useState("");
  const [supplier, setSupplier] = useState("");
  const [counterpartyName, setCounterpartyName] = useState("");
  const [contract, setContract] = useState("");
  const [purchaseOrder, setPurchaseOrder] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [currency, setCurrency] = useState("TJS");
  const [discountAmount, setDiscountAmount] = useState("");
  const [claimedTotal, setClaimedTotal] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine(0)]);

  const create = useFinanceMutation(
    () => {
      const body: VendorInvoiceCreateBody = {
        project,
        invoice_number: invoiceNumber,
        invoice_date: invoiceDate,
        currency,
      };
      if (supplier !== "") body.supplier = supplier;
      if (counterpartyName !== "") body.counterparty_name = counterpartyName;
      if (contract !== "") body.contract = contract;
      if (purchaseOrder !== "") body.purchase_order = purchaseOrder;
      if (dueDate !== "") body.due_date = dueDate;
      if (discountAmount !== "") body.discount_amount = discountAmount;
      if (claimedTotal !== "") body.claimed_total = claimedTotal;
      if (notes !== "") body.notes = notes;

      const filled: VendorInvoiceLineNestedBody[] = lines
        .filter((line) => line.cost_code !== "" && line.quantity !== "" && line.unit_rate !== "")
        .map((line) => {
          const nested: VendorInvoiceLineNestedBody = {
            cost_code: line.cost_code,
            quantity: line.quantity,
            unit_rate: line.unit_rate,
          };
          if (line.description !== "") nested.description = line.description;
          if (line.tax_percent !== "") nested.tax_percent = line.tax_percent;
          if (line.po_line !== "") nested.po_line = line.po_line;
          if (line.goods_receipt_line !== "") nested.goods_receipt_line = line.goods_receipt_line;
          return nested;
        });
      if (filled.length > 0) body.lines = filled;

      return client.finance.invoices.create(body);
    },
    {
      onSuccess: (created) => {
        router.push(financePayablesRoutes.invoice(created.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const canSubmit =
    project !== "" &&
    invoiceNumber !== "" &&
    invoiceDate !== "" &&
    (supplier !== "" || counterpartyName !== "");

  const patchLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((previous) =>
      previous.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.invoices.createTitle")}
        subtitle={t("finance.invoices.createHint")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.invoices.title"), href: financePayablesRoutes.invoices },
          { label: t("finance.invoices.createTitle") },
        ]}
        backHref={financePayablesRoutes.invoices}
        backLabel={t("finance.invoices.title")}
        meta={<span>{t("finance.invoices.duplicateHint")}</span>}
      />

      <form
        className="stack"
        style={{ ...panelStyle, gap: 14 }}
        onSubmit={(event) => {
          event.preventDefault();
          void create.mutate();
        }}
      >
        <div className="bhf-grid-2">
          <FinanceField
            label={t("finance.common.field.project")}
            htmlFor="invoice-new-project"
            error={fieldErrors.project}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-project"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={project}
                onChange={(event) => setProject(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.supplier")}
            htmlFor="invoice-new-supplier"
            hint={t("finance.contracts.counterpartyHint")}
            error={fieldErrors.supplier}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-supplier"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={supplier}
                onChange={(event) => setSupplier(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.counterparty")}
            htmlFor="invoice-new-counterparty"
            error={fieldErrors.counterparty_name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-counterparty"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={counterpartyName}
                onChange={(event) => setCounterpartyName(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.invoiceNumber")}
            htmlFor="invoice-new-number"
            hint={t("finance.invoices.duplicateHint")}
            error={fieldErrors.invoice_number}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-number"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={invoiceNumber}
                onChange={(event) => setInvoiceNumber(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.invoiceDate")}
            htmlFor="invoice-new-date"
            error={fieldErrors.invoice_date}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-date"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={invoiceDate}
                onChange={(event) => setInvoiceDate(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.dueDate")}
            htmlFor="invoice-new-due"
            error={fieldErrors.due_date}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-due"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.contract")}
            htmlFor="invoice-new-contract"
            error={fieldErrors.contract}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-contract"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={contract}
                onChange={(event) => setContract(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.purchaseOrder")}
            htmlFor="invoice-new-po"
            error={fieldErrors.purchase_order}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-po"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={purchaseOrder}
                onChange={(event) => setPurchaseOrder(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.currency")}
            htmlFor="invoice-new-currency"
            error={fieldErrors.currency}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-currency"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.discountAmount")}
            htmlFor="invoice-new-discount"
            error={fieldErrors.discount_amount}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-discount"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={discountAmount}
                onChange={(event) => setDiscountAmount(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.invoices.claimedTotal")}
            htmlFor="invoice-new-claimed"
            hint={t("finance.invoices.claimedTotalHint")}
            error={fieldErrors.claimed_total}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-new-claimed"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={claimedTotal}
                onChange={(event) => setClaimedTotal(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.notes")}
            htmlFor="invoice-new-notes"
            error={fieldErrors.notes}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="invoice-new-notes"
                rows={2}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            )}
          </FinanceField>
        </div>

        <fieldset className="stack" style={{ gap: 12, border: 0, margin: 0, padding: 0 }}>
          <legend style={{ fontSize: 15, fontWeight: 700, padding: 0 }}>
            {t("finance.invoiceLines.title")}
          </legend>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("finance.invoiceLines.linksHint")}
          </p>

          {lines.map((line, index) => (
            <div key={line.key} className="bhf-grid-3">
              <FinanceField
                label={t("finance.common.field.costCode")}
                htmlFor={`invoice-line-code-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-code-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.cost_code}
                    onChange={(event) => patchLine(line.key, { cost_code: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.description")}
                htmlFor={`invoice-line-desc-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-desc-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.description}
                    onChange={(event) => patchLine(line.key, { description: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.quantity")}
                htmlFor={`invoice-line-qty-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-qty-${index}`}
                    inputMode="decimal"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.quantity}
                    onChange={(event) => patchLine(line.key, { quantity: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.unitRate")}
                htmlFor={`invoice-line-rate-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-rate-${index}`}
                    inputMode="decimal"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.unit_rate}
                    onChange={(event) => patchLine(line.key, { unit_rate: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.invoiceLines.taxPercent")}
                htmlFor={`invoice-line-tax-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-tax-${index}`}
                    inputMode="decimal"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.tax_percent}
                    onChange={(event) => patchLine(line.key, { tax_percent: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.invoiceLines.poLine")}
                htmlFor={`invoice-line-poline-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-poline-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.po_line}
                    onChange={(event) => patchLine(line.key, { po_line: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.invoiceLines.goodsReceiptLine")}
                htmlFor={`invoice-line-grn-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`invoice-line-grn-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.goods_receipt_line}
                    onChange={(event) =>
                      patchLine(line.key, { goods_receipt_line: event.target.value })
                    }
                  />
                )}
              </FinanceField>
              <div className="row" style={{ alignItems: "flex-end" }}>
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="ghost"
                  data-size="sm"
                  disabled={lines.length === 1}
                  onClick={() =>
                    setLines((previous) => previous.filter((item) => item.key !== line.key))
                  }
                >
                  <IconClose size={14} />

                  {t("finance.common.action.delete")}
                </button>
              </div>
            </div>
          ))}

          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              onClick={() => setLines((previous) => [...previous, emptyLine(previous.length)])}
            >
              <IconAdd size={16} />
              {t("finance.common.action.create")}
            </button>
          </div>
        </fieldset>

        {create.error !== null ? (
          <FinanceErrorState
            compact
            variant={
              errors.isBusinessRule(create.error) || errors.isConflict(create.error)
                ? "businessRule"
                : "error"
            }
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={!canSubmit || create.loading}>
            {create.loading ? t("finance.common.saving") : t("finance.common.action.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function FinanceInvoiceCreatePage() {
  return (
    <FinanceGuard code={FINANCE_PERMISSIONS.manageInvoice}>
      <InvoiceCreateForm />
    </FinanceGuard>
  );
}
