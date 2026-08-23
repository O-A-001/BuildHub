"use client";

// Тафсилоти таъминкунанда: майдонҳо, гузаришҳои ҳолат (аз рӯи status +
// permission), контактҳо, суроғаҳо, ҳуҷҷатҳо, арзёбӣ, шартномаҳо ва реквизити
// бонкӣ.
//
// *** PII: РЕКВИЗИТИ БОНКӢ ***
// Рӯйхати nested ҲАМЕША маскшуда меояд. Шакли пурра танҳо бо
// `procurement.manage` ва танҳо пас аз пахши ОШКОРОи тугма бор мешавад —
// рақами пурраи ҳисоб набояд «худ ба худ» дар экран пайдо шавад.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { IconAdd, IconShow } from "@buildhub/ui";
import type {
  Supplier,
  SupplierBankDetailCreateBody,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  PROCUREMENT_PERMISSIONS,
  ProcurementDetailField,
  ProcurementDialog,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementSection,
  ProcurementStatusBadge,
  ProcurementVersionConflictDialog,
  controlStyle,
  dateText,
  decimalText,
  isForbiddenError,
  isNotFoundError,
  procurementRoutes,
  supplierActionsFor,
  useProcurementError,
  useProcurementMutation,
  useSupplier,
  useSupplierAddresses,
  useSupplierBankDetails,
  useSupplierContacts,
  useSupplierContractsOf,
  useSupplierDocuments,
  useSupplierEvaluations,
  type ProcurementActionSpec,
  type SupplierAction,
} from "../../../../features/procurement";

/** Панели амалҳои гузариш + диалоги сабаб + 409 stale. */
function SupplierActions({
  supplier,
  onUpdated,
  onReload,
}: {
  supplier: Supplier;
  onUpdated: (next: Supplier) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useProcurementError();

  const [pendingSpec, setPendingSpec] = useState<ProcurementActionSpec<SupplierAction> | null>(
    null
  );
  const [reason, setReason] = useState("");

  const mutation = useProcurementMutation(
    (spec: ProcurementActionSpec<SupplierAction>) =>
      client.procurement.suppliers[spec.action](
        supplier.id,
        reason === "" ? {} : { reason },
        supplier.row_version
      ),
    {
      onSuccess: (next) => {
        onUpdated(next);
        setPendingSpec(null);
        setReason("");
      },
    }
  );

  const actions = supplierActionsFor(supplier.status, hasPermission);
  if (actions.length === 0) return null;

  const close = () => {
    setPendingSpec(null);
    setReason("");
    mutation.reset();
  };

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((spec) => (
          <button
            key={spec.action}
            type="button"
            className="bh-btn bhp-focusable"
            data-variant={spec.danger ? "danger" : "secondary"}
            onClick={() => {
              mutation.reset();
              setReason("");
              setPendingSpec(spec);
            }}
          >
            {t(spec.labelKey)}
          </button>
        ))}
      </div>

      <ProcurementDialog
        open={pendingSpec !== null && !errors.isStale(mutation.error)}
        title={pendingSpec ? t(pendingSpec.labelKey) : ""}
        danger={pendingSpec?.danger === true}
        pending={mutation.loading}
        error={
          mutation.error === null || errors.isStale(mutation.error)
            ? null
            : errors.message(mutation.error)
        }
        confirmDisabled={pendingSpec?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingSpec !== null) void mutation.mutate(pendingSpec);
        }}
        onCancel={close}
      >
        <ProcurementField
          label={
            pendingSpec?.requiresReason === true
              ? t("procurement.common.reason")
              : t("procurement.common.reasonOptional")
          }
          htmlFor="supplier-action-reason"
          required={pendingSpec?.requiresReason === true}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="supplier-action-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </ProcurementField>
      </ProcurementDialog>

      <ProcurementVersionConflictDialog
        error={mutation.error}
        onReload={() => {
          mutation.reset();
          setPendingSpec(null);
          onReload();
        }}
        onDismiss={mutation.reset}
      />
    </>
  );
}

/** Реквизити бонкӣ: маскшуда ҳамеша, пурра — танҳо бо иҷозат ва бо пахш. */
function BankDetailsPanel({ supplier, canManage }: { supplier: Supplier; canManage: boolean }) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useProcurementError();

  const [revealed, setRevealed] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bik, setBik] = useState("");
  const [swift, setSwift] = useState("");
  const [comment, setComment] = useState("");

  const full = useSupplierBankDetails(supplier.id, canManage && revealed);

  const add = useProcurementMutation(
    (body: SupplierBankDetailCreateBody) =>
      client.procurement.suppliers.addBankDetail(supplier.id, body),
    {
      onSuccess: () => {
        setAddOpen(false);
        setBankName("");
        setAccountNumber("");
        setBik("");
        setSwift("");
        setComment("");
        if (revealed) full.reload();
      },
    }
  );

  const rows = revealed && full.data !== null ? full.data : supplier.bank_details;

  return (
    <ProcurementSection title={t("procurement.suppliers.bank.title")}>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("procurement.suppliers.bank.maskedHint")}
      </p>

      {rows.length === 0 ? (
        <ProcurementEmptyState compact title={t("procurement.suppliers.bank.empty")} hint="" />
      ) : (
        <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
          {rows.map((detail) => (
            <li key={detail.id} className="bhp-detail-grid">
              <ProcurementDetailField label={t("procurement.suppliers.bank.bankName")} value={detail.bank_name} />
              <ProcurementDetailField
                label={t("procurement.suppliers.bank.accountNumber")}
                value={detail.account_number}
              />
              {detail.bik !== "" ? (
                <ProcurementDetailField label={t("procurement.suppliers.bank.bik")} value={detail.bik} />
              ) : null}
              {detail.swift !== "" ? (
                <ProcurementDetailField label={t("procurement.suppliers.bank.swift")} value={detail.swift} />
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {full.loading ? <ProcurementLoadingState variant="inline" /> : null}
      {revealed && full.error !== null && full.error !== undefined ? (
        <ProcurementErrorState
          compact
          message={errors.message(full.error)}
          requestId={errors.requestId(full.error)}
          requiredPermission={errors.requiredPermission(full.error)}
          onRetry={full.reload}
        />
      ) : null}

      {canManage ? (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {!revealed ? (
            <button
              type="button"
              className="bh-btn bhp-focusable"
              data-variant="secondary"
              onClick={() => setRevealed(true)}
            >
              <IconShow size={16} />
              {t("procurement.suppliers.bank.showFull")}
            </button>
          ) : null}
          <button
            type="button"
            className="bh-btn bhp-focusable"
            data-variant="secondary"
            onClick={() => setAddOpen(true)}
          >
            <IconAdd size={16} />
            {t("procurement.suppliers.bank.addTitle")}
          </button>
        </div>
      ) : null}

      <ProcurementDialog
        open={addOpen}
        title={t("procurement.suppliers.bank.addTitle")}
        pending={add.loading}
        error={add.error === null ? null : errors.message(add.error)}
        confirmDisabled={bankName.trim() === "" || accountNumber.trim() === ""}
        onConfirm={() => {
          const body: SupplierBankDetailCreateBody = {
            bank_name: bankName,
            account_number: accountNumber,
          };
          if (bik !== "") body.bik = bik;
          if (swift !== "") body.swift = swift;
          if (comment !== "") body.comment = comment;
          void add.mutate(body);
        }}
        onCancel={() => {
          setAddOpen(false);
          add.reset();
        }}
      >
        <ProcurementField
          label={t("procurement.suppliers.bank.bankName")}
          htmlFor="bank-name"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="bank-name"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={bankName}
              onChange={(event) => setBankName(event.target.value)}
            />
          )}
        </ProcurementField>
        <ProcurementField
          label={t("procurement.suppliers.bank.accountNumber")}
          htmlFor="bank-account"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="bank-account"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value)}
            />
          )}
        </ProcurementField>
        <ProcurementField label={t("procurement.suppliers.bank.bik")} htmlFor="bank-bik">
          {({ describedBy, invalid }) => (
            <input
              id="bank-bik"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={bik}
              onChange={(event) => setBik(event.target.value)}
            />
          )}
        </ProcurementField>
        <ProcurementField label={t("procurement.suppliers.bank.swift")} htmlFor="bank-swift">
          {({ describedBy, invalid }) => (
            <input
              id="bank-swift"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={swift}
              onChange={(event) => setSwift(event.target.value)}
            />
          )}
        </ProcurementField>
        <ProcurementField label={t("procurement.suppliers.bank.comment")} htmlFor="bank-comment">
          {({ describedBy, invalid }) => (
            <input
              id="bank-comment"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          )}
        </ProcurementField>
      </ProcurementDialog>
    </ProcurementSection>
  );
}

function SupplierDetailContent({ supplierId }: { supplierId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useProcurementError();

  const detail = useSupplier(supplierId);
  const contacts = useSupplierContacts(supplierId);
  const addresses = useSupplierAddresses(supplierId);
  const documents = useSupplierDocuments(supplierId);
  const evaluations = useSupplierEvaluations(supplierId);
  const contracts = useSupplierContractsOf(supplierId);

  const canManage = hasPermission(PROCUREMENT_PERMISSIONS.manage);

  const supplier = detail.data;

  const notFound = useMemo(() => isNotFoundError(detail.error), [detail.error]);
  const forbidden = useMemo(() => isForbiddenError(detail.error), [detail.error]);

  if (detail.loading && supplier === null) {
    return <ProcurementLoadingState rows={6} />;
  }

  if (supplier === null) {
    return (
      <ProcurementErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        onRetry={notFound || forbidden ? undefined : detail.reload}
      />
    );
  }

  const name = supplier.display_name === "" ? supplier.legal_name : supplier.display_name;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={name}
        subtitle={supplier.supplier_code}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.suppliers.title"), href: procurementRoutes.suppliers },
          { label: name },
        ]}
        backHref={procurementRoutes.suppliers}
        badges={
          <>
            <ProcurementStatusBadge
              code={supplier.status}
              namespace={PROCUREMENT_NAMESPACES.supplierStatus}
            />
            <ProcurementStatusBadge
              code={supplier.risk_status}
              namespace={PROCUREMENT_NAMESPACES.riskStatus}
            />
          </>
        }
        meta={
          <>
            <span>{`${t("procurement.common.createdAt")}: ${dateText(supplier.created_at)}`}</span>
            <span>{`${t("procurement.common.updatedAt")}: ${dateText(supplier.updated_at)}`}</span>
          </>
        }
        actions={
          <SupplierActions
            supplier={supplier}
            onUpdated={(next) => detail.setData(next)}
            onReload={detail.reload}
          />
        }
      />

      <ProcurementSection title={t("procurement.common.details")}>
        <div className="bhp-detail-grid">
          <ProcurementDetailField label={t("procurement.suppliers.field.legalName")} value={supplier.legal_name} />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.taxId")}
            value={supplier.tax_id === "" ? t("procurement.common.notSet") : supplier.tax_id}
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.registrationNumber")}
            value={
              supplier.registration_number === ""
                ? t("procurement.common.notSet")
                : supplier.registration_number
            }
          />
          <ProcurementDetailField label={t("procurement.suppliers.field.currency")} value={supplier.currency} />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.paymentTerms")}
            value={
              supplier.payment_terms === ""
                ? t("procurement.common.notSet")
                : supplier.payment_terms
            }
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.leadTimeDays")}
            value={
              supplier.lead_time_days === null
                ? t("procurement.common.notSet")
                : String(supplier.lead_time_days)
            }
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.minimumOrderAmount")}
            value={decimalText(supplier.minimum_order_amount, t("procurement.common.notSet"))}
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.rating")}
            value={decimalText(supplier.rating, t("procurement.common.notSet"))}
          />
        </div>
        {supplier.notes !== "" ? (
          <ProcurementDetailField label={t("procurement.suppliers.field.notes")} value={supplier.notes} />
        ) : null}
      </ProcurementSection>

      <ProcurementSection title={t("procurement.suppliers.contacts.title")}>
        {contacts.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(contacts.data?.results ?? []).length === 0 && !contacts.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.suppliers.contacts.empty")}
            hint=""
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
            {(contacts.data?.results ?? []).map((contact) => (
              <li key={contact.id} className="bhp-detail-grid">
                <ProcurementDetailField
                  label={t("procurement.suppliers.contacts.name")}
                  value={
                    contact.is_primary
                      ? `${contact.name} · ${t("procurement.suppliers.contacts.isPrimary")}`
                      : contact.name
                  }
                />
                {contact.role !== "" ? (
                  <ProcurementDetailField label={t("procurement.suppliers.contacts.role")} value={contact.role} />
                ) : null}
                {contact.phone !== "" ? (
                  <ProcurementDetailField label={t("procurement.suppliers.contacts.phone")} value={contact.phone} />
                ) : null}
                {contact.email !== "" ? (
                  <ProcurementDetailField label={t("procurement.suppliers.contacts.email")} value={contact.email} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </ProcurementSection>

      <ProcurementSection title={t("procurement.suppliers.addresses.title")}>
        {addresses.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(addresses.data?.results ?? []).length === 0 && !addresses.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.suppliers.addresses.empty")}
            hint=""
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
            {(addresses.data?.results ?? []).map((address) => (
              <li key={address.id} className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                <ProcurementStatusBadge
                  code={address.kind}
                  namespace={PROCUREMENT_NAMESPACES.addressKind}
                  tone="neutral"
                  withDot={false}
                />
                <span style={{ fontSize: 14 }}>
                  {[address.address_line, address.city, address.country]
                    .filter((part) => part !== "")
                    .join(", ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ProcurementSection>

      <ProcurementSection title={t("procurement.suppliers.documents.title")}>
        {documents.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(documents.data?.results ?? []).length === 0 && !documents.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.suppliers.documents.empty")}
            hint=""
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
            {(documents.data?.results ?? []).map((doc) => (
              <li key={doc.id} className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                <ProcurementStatusBadge
                  code={doc.kind}
                  namespace={PROCUREMENT_NAMESPACES.supplierDocumentKind}
                  tone="neutral"
                  withDot={false}
                />
                <span style={{ fontSize: 14, fontWeight: 600 }}>{doc.title}</span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.suppliers.documents.expiresAt")}: ${dateText(
                    doc.expires_at,
                    t("procurement.common.notSet")
                  )}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ProcurementSection>

      <ProcurementSection title={t("procurement.suppliers.evaluations.title")}>
        {evaluations.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(evaluations.data?.results ?? []).length === 0 && !evaluations.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.suppliers.evaluations.empty")}
            hint=""
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
            {(evaluations.data?.results ?? []).map((evaluation) => (
              <li key={evaluation.id} className="bhp-detail-grid">
                <ProcurementDetailField
                  label={t("procurement.suppliers.evaluations.period")}
                  value={evaluation.period}
                />
                <ProcurementDetailField
                  label={t("procurement.suppliers.evaluations.quality")}
                  value={evaluation.quality}
                />
                <ProcurementDetailField
                  label={t("procurement.suppliers.evaluations.delivery")}
                  value={evaluation.delivery}
                />
                <ProcurementDetailField
                  label={t("procurement.suppliers.evaluations.price")}
                  value={evaluation.price}
                />
                <ProcurementDetailField
                  label={t("procurement.suppliers.evaluations.communication")}
                  value={evaluation.communication}
                />
                <ProcurementDetailField
                  label={t("procurement.suppliers.evaluations.compliance")}
                  value={evaluation.compliance}
                />
              </li>
            ))}
          </ul>
        )}
      </ProcurementSection>

      <ProcurementSection title={t("procurement.suppliers.contracts.title")}>
        {contracts.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(contracts.data?.results ?? []).length === 0 && !contracts.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.suppliers.contracts.empty")}
            hint=""
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
            {(contracts.data?.results ?? []).map((contract) => (
              <li key={contract.id} className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                <Link
                  href={procurementRoutes.supplierContract(contract.id)}
                  className="bhp-focusable"
                  style={{ fontWeight: 600 }}
                >
                  {contract.contract_number}
                </Link>
                <ProcurementStatusBadge
                  code={contract.status}
                  namespace={PROCUREMENT_NAMESPACES.contractStatus}
                />
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${dateText(contract.start_date)} — ${dateText(
                    contract.end_date,
                    t("procurement.common.notSet")
                  )}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ProcurementSection>

      <BankDetailsPanel supplier={supplier} canManage={canManage} />
    </div>
  );
}

export default function ProcurementSupplierDetailPage() {
  const params = useParams();
  const raw = params.supplierId;
  const supplierId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <SupplierDetailContent supplierId={supplierId} />
    </ProcurementGuard>
  );
}
