"use client";

// Тафсилоти шартномаи таъминкунанда: хониш + таҳрир бо `procurement.manage`.
// Ҳар навсозӣ `expected_version` мефиристад; 409 `stale_version` -> диалог.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { IconEdit, IconForward } from "@buildhub/ui";
import {
  SUPPLIER_CONTRACT_STATUSES,
  type SupplierContract,
  type SupplierContractStatus,
  type SupplierContractUpdateBody,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  PROCUREMENT_PERMISSIONS,
  ProcurementDialog,
  ProcurementErrorState,
  ProcurementDetailField,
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
  useContract,
  useProcurementError,
  useProcurementMutation,
} from "../../../../features/procurement";

/** Диалоги таҳрири шартнома — танҳо майдонҳои иҷозатдодаи serializer. */
function EditContractDialog({
  contract,
  open,
  onClose,
  onUpdated,
  onReload,
}: {
  contract: SupplierContract;
  open: boolean;
  onClose: () => void;
  onUpdated: (next: SupplierContract) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useProcurementError();

  const [status, setStatus] = useState<SupplierContractStatus>(contract.status);
  const [endDate, setEndDate] = useState(contract.end_date ?? "");
  const [paymentTerms, setPaymentTerms] = useState(contract.payment_terms);
  const [deliveryTerms, setDeliveryTerms] = useState(contract.delivery_terms);
  const [limitAmount, setLimitAmount] = useState(contract.limit_amount ?? "");

  const update = useProcurementMutation(
    (body: SupplierContractUpdateBody) =>
      client.procurement.supplierContracts.update(contract.id, body, contract.row_version),
    {
      onSuccess: (next) => {
        onUpdated(next);
        onClose();
      },
    }
  );

  const fieldErrors = errors.fieldErrors(update.error);

  return (
    <>
      <ProcurementDialog
        open={open && !errors.isStale(update.error)}
        title={t("procurement.suppliers.contracts.title")}
        pending={update.loading}
        error={
          update.error === null || errors.isStale(update.error)
            ? null
            : errors.message(update.error)
        }
        onConfirm={() => {
          const body: SupplierContractUpdateBody = {
            status,
            payment_terms: paymentTerms,
            delivery_terms: deliveryTerms,
            end_date: endDate === "" ? null : endDate,
            limit_amount: limitAmount === "" ? null : limitAmount,
          };
          void update.mutate(body);
        }}
        onCancel={() => {
          update.reset();
          onClose();
        }}
      >
        <ProcurementField
          label={t("procurement.suppliers.field.status")}
          htmlFor="contract-edit-status"
          error={fieldErrors.status}
        >
          {({ describedBy, invalid }) => (
            <select
              id="contract-edit-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={status}
              onChange={(event) => setStatus(event.target.value as SupplierContractStatus)}
            >
              {SUPPLIER_CONTRACT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.contractStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.suppliers.contracts.endDate")}
          htmlFor="contract-edit-end"
          error={fieldErrors.end_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="contract-edit-end"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.suppliers.field.paymentTerms")}
          htmlFor="contract-edit-payment"
          error={fieldErrors.payment_terms}
        >
          {({ describedBy, invalid }) => (
            <input
              id="contract-edit-payment"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={paymentTerms}
              onChange={(event) => setPaymentTerms(event.target.value)}
            />
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.suppliers.contracts.deliveryTerms")}
          htmlFor="contract-edit-delivery"
          error={fieldErrors.delivery_terms}
        >
          {({ describedBy, invalid }) => (
            <input
              id="contract-edit-delivery"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={deliveryTerms}
              onChange={(event) => setDeliveryTerms(event.target.value)}
            />
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.suppliers.contracts.limitAmount")}
          htmlFor="contract-edit-limit"
          error={fieldErrors.limit_amount}
        >
          {({ describedBy, invalid }) => (
            <input
              id="contract-edit-limit"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={limitAmount}
              onChange={(event) => setLimitAmount(event.target.value)}
            />
          )}
        </ProcurementField>
      </ProcurementDialog>

      <ProcurementVersionConflictDialog
        error={update.error}
        hasUnsavedChanges
        onReload={() => {
          update.reset();
          onClose();
          onReload();
        }}
        onDismiss={update.reset}
      />
    </>
  );
}

function ContractDetailContent({ contractId }: { contractId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useProcurementError();
  const detail = useContract(contractId);
  const [editOpen, setEditOpen] = useState(false);

  const contract = detail.data;
  const canManage = hasPermission(PROCUREMENT_PERMISSIONS.manage);

  if (detail.loading && contract === null) return <ProcurementLoadingState rows={6} />;

  if (contract === null) {
    const notFound = isNotFoundError(detail.error);
    const forbidden = isForbiddenError(detail.error);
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

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={contract.contract_number}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          {
            label: t("procurement.suppliers.contracts.title"),
            href: procurementRoutes.supplierContracts,
          },
          { label: contract.contract_number },
        ]}
        backHref={procurementRoutes.supplierContracts}
        badges={
          <ProcurementStatusBadge
            code={contract.status}
            namespace={PROCUREMENT_NAMESPACES.contractStatus}
          />
        }
        actions={
          canManage ? (
            <button
              type="button"
              className="bh-btn bhp-focusable"
              data-variant="primary"
              onClick={() => setEditOpen(true)}
            >
              <IconEdit size={16} />
              {t("procurement.common.edit")}
            </button>
          ) : null
        }
      />

      <ProcurementSection
        title={t("procurement.common.details")}
        actions={
          <Link
            href={procurementRoutes.supplier(contract.supplier)}
            className="bhp-focusable"
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13 }}
          >
            <span>{t("procurement.suppliers.title")}</span>
            <IconForward size={14} />
          </Link>
        }
      >
        <div className="bhp-detail-grid">
          <ProcurementDetailField
            label={t("procurement.quotations.field.supplier")}
            value={contract.supplier}
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.contracts.startDate")}
            value={dateText(contract.start_date)}
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.contracts.endDate")}
            value={dateText(contract.end_date, t("procurement.common.notSet"))}
          />
          <ProcurementDetailField label={t("procurement.common.currency")} value={contract.currency} />
          <ProcurementDetailField
            label={t("procurement.suppliers.field.paymentTerms")}
            value={
              contract.payment_terms === ""
                ? t("procurement.common.notSet")
                : contract.payment_terms
            }
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.contracts.deliveryTerms")}
            value={
              contract.delivery_terms === ""
                ? t("procurement.common.notSet")
                : contract.delivery_terms
            }
          />
          <ProcurementDetailField
            label={t("procurement.suppliers.contracts.limitAmount")}
            value={decimalText(contract.limit_amount, t("procurement.common.notSet"))}
          />
        </div>
      </ProcurementSection>

      {canManage ? (
        <EditContractDialog
          // `key` формаро ҳангоми навсозии сатр аз нав месозад, то қиматҳои
          // кӯҳна дар майдонҳо намонанд.
          key={`${contract.id}-${contract.row_version}`}
          contract={contract}
          open={editOpen}
          onClose={() => setEditOpen(false)}
          onUpdated={(next) => detail.setData(next)}
          onReload={detail.reload}
        />
      ) : null}
    </div>
  );
}

export default function ProcurementContractDetailPage() {
  const params = useParams();
  const raw = params.contractId;
  const contractId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <ContractDetailContent contractId={contractId} />
    </ProcurementGuard>
  );
}
