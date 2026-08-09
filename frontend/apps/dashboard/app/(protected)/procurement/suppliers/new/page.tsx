"use client";

// Таъминкунандаи нав — ҳамеша `draft`; `supplier_code` autogen аз сервер.
// Хатоҳои майдонҳо аз ҷавоби 400 дар назди худи майдон нишон дода мешаванд.

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@buildhub/auth";
import {
  SUPPLIER_RISK_STATUSES,
  type SupplierCreateBody,
  type SupplierRiskStatus,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  NON_FIELD_KEY,
  PROCUREMENT_NAMESPACES,
  PROCUREMENT_PERMISSIONS,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementPageHeader,
  controlStyle,
  procurementColors,
  procurementRoutes,
  useProcurementError,
  useProcurementMutation,
} from "../../../../features/procurement";

function SupplierNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useProcurementError();

  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [currency, setCurrency] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [leadTimeDays, setLeadTimeDays] = useState("");
  const [minimumOrderAmount, setMinimumOrderAmount] = useState("");
  const [riskStatus, setRiskStatus] = useState<SupplierRiskStatus>("normal");
  const [notes, setNotes] = useState("");

  const create = useProcurementMutation(
    (body: SupplierCreateBody) => client.procurement.suppliers.create(body),
    {
      onSuccess: (supplier) => {
        router.push(procurementRoutes.supplier(supplier.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body: SupplierCreateBody = { legal_name: legalName };
    if (displayName !== "") body.display_name = displayName;
    if (taxId !== "") body.tax_id = taxId;
    if (registrationNumber !== "") body.registration_number = registrationNumber;
    if (currency !== "") body.currency = currency;
    if (paymentTerms !== "") body.payment_terms = paymentTerms;
    if (leadTimeDays !== "") body.lead_time_days = Number(leadTimeDays);
    if (minimumOrderAmount !== "") body.minimum_order_amount = minimumOrderAmount;
    body.risk_status = riskStatus;
    if (notes !== "") body.notes = notes;
    void create.mutate(body);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.suppliers.createTitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.suppliers.title"), href: procurementRoutes.suppliers },
          { label: t("procurement.suppliers.createTitle") },
        ]}
        backHref={procurementRoutes.suppliers}
      />

      <form onSubmit={submit} className="stack" style={{ gap: 14, maxWidth: 720 }}>
        <div className="bhp-grid-3">
          <ProcurementField
            label={t("procurement.suppliers.field.legalName")}
            htmlFor="supplier-legal-name"
            required
            error={fieldErrors.legal_name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-legal-name"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={legalName}
                required
                onChange={(event) => setLegalName(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.displayName")}
            htmlFor="supplier-display-name"
            error={fieldErrors.display_name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-display-name"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.taxId")}
            htmlFor="supplier-tax-id"
            error={fieldErrors.tax_id}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-tax-id"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={taxId}
                onChange={(event) => setTaxId(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.registrationNumber")}
            htmlFor="supplier-reg-number"
            error={fieldErrors.registration_number}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-reg-number"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={registrationNumber}
                onChange={(event) => setRegistrationNumber(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.currency")}
            htmlFor="supplier-currency"
            error={fieldErrors.currency}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-currency"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={currency}
                maxLength={3}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.paymentTerms")}
            htmlFor="supplier-payment-terms"
            error={fieldErrors.payment_terms}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-payment-terms"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={paymentTerms}
                onChange={(event) => setPaymentTerms(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.leadTimeDays")}
            htmlFor="supplier-lead-time"
            error={fieldErrors.lead_time_days}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-lead-time"
                type="number"
                min={0}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={leadTimeDays}
                onChange={(event) => setLeadTimeDays(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.minimumOrderAmount")}
            htmlFor="supplier-min-order"
            error={fieldErrors.minimum_order_amount}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-min-order"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={minimumOrderAmount}
                onChange={(event) => setMinimumOrderAmount(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.suppliers.field.riskStatus")}
            htmlFor="supplier-risk-status"
            error={fieldErrors.risk_status}
          >
            {({ describedBy, invalid }) => (
              <select
                id="supplier-risk-status"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={riskStatus}
                onChange={(event) => setRiskStatus(event.target.value as SupplierRiskStatus)}
              >
                {SUPPLIER_RISK_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${PROCUREMENT_NAMESPACES.riskStatus}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ProcurementField>
        </div>

        <ProcurementField
          label={t("procurement.suppliers.field.notes")}
          htmlFor="supplier-notes"
          error={fieldErrors.notes}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="supplier-notes"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </ProcurementField>

        {create.error !== null &&
        create.error !== undefined &&
        Object.keys(fieldErrors).length === 0 ? (
          <ProcurementErrorState
            compact
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}
        {fieldErrors[NON_FIELD_KEY] ? (
          <p role="alert" style={{ margin: 0, color: procurementColors.danger }}>
            {fieldErrors[NON_FIELD_KEY]}
          </p>
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhp-focusable"
            disabled={create.loading || legalName.trim() === ""}
            style={{
              background: procurementColors.accent,
              borderColor: procurementColors.accent,
              color: "#fff",
              fontWeight: 600,
            }}
          >
            {create.loading ? t("procurement.common.saving") : t("procurement.common.create")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ProcurementSupplierNewPage() {
  return (
    <ProcurementGuard code={PROCUREMENT_PERMISSIONS.manage}>
      <SupplierNewContent />
    </ProcurementGuard>
  );
}
