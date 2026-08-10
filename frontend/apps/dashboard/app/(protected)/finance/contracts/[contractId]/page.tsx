"use client";

// Тафсилоти шартномаи лоиҳа: сатрҳо, ҷамъҳои СЕРВЕР, марҳилаҳо, ревизияҳо,
// нигоҳдошт, ӯҳдадорӣ, ҳисобномаҳо ва таърихи ҳуҷҷат.
//
// *** ДУ РОҲИ ТАҒЙИРИ МАБЛАҒ ***
// То тасдиқ — таҳрири мустақим (танҳо `draft`). Пас аз тасдиқ — ТАНҲО
// `revise/`, ки сабти ревизия месозад ва `current_value`-ро аз нав ҳисоб
// мекунад. Бинобар ин ин саҳифа ҳеҷ гоҳ `original_value + Σdelta`-ро худаш
// ҳисоб намекунад: ҳар ду рақам аз сервер меоянд.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  Commitment,
  ContractMilestone,
  ContractRevision,
  ProjectContract,
  ProjectContractLine,
  VendorInvoice,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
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
  contractActionsFor,
  controlStyle,
  counterpartyText,
  dateText,
  financePayablesRoutes,
  isContractEditable,
  isForbiddenError,
  isNotFoundError,
  moneyText,
  panelStyle,
  shortId,
  useCommitment,
  useContractInvoices,
  useContractMilestones,
  useContractRevisions,
  useContractSummary,
  useFinanceError,
  useFinanceMutation,
  useProjectContract,
  type ContractAction,
  type FinanceActionSpec,
  type FinanceColumn,
} from "../../../../features/finance/payables";

// =============================================================================
// Амалҳои шартнома
// =============================================================================

type TransitionAction = Exclude<ContractAction, "revise">;

function ContractActions({
  contract,
  onUpdated,
  onReload,
}: {
  contract: ProjectContract;
  onUpdated: (next: ProjectContract) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const [pendingSpec, setPendingSpec] = useState<FinanceActionSpec<ContractAction> | null>(null);
  const [reason, setReason] = useState("");
  const [valueDelta, setValueDelta] = useState("");

  const transition = useFinanceMutation(
    (spec: FinanceActionSpec<ContractAction>) => {
      if (spec.action === "revise") {
        return client.finance.contracts
          .revise(contract.id, { reason, value_delta: valueDelta }, contract.row_version)
          .then((result) => result.contract);
      }
      const action: TransitionAction = spec.action;
      return client.finance.contracts[action](
        contract.id,
        reason === "" ? {} : { reason },
        contract.row_version
      );
    },
    {
      onSuccess: (next) => {
        onUpdated(next);
        setPendingSpec(null);
        setReason("");
        setValueDelta("");
      },
    }
  );

  const actions = contractActionsFor(contract.status, hasPermission);
  if (actions.length === 0) return null;

  const isRevise = pendingSpec?.action === "revise";
  const missingReason = pendingSpec?.requiresReason === true && reason.trim() === "";
  const missingDelta = isRevise && valueDelta.trim() === "";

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
              setValueDelta("");
              setPendingSpec(spec);
            }}
          >
            {t(spec.labelKey)}
          </button>
        ))}
      </div>

      <FinanceDialog
        open={pendingSpec !== null && !errors.isStale(transition.error)}
        title={
          isRevise
            ? t("finance.contractRevisions.createTitle")
            : pendingSpec
              ? t(pendingSpec.labelKey)
              : ""
        }
        message={
          isRevise
            ? t("finance.contractRevisions.valueDeltaHint")
            : pendingSpec?.action === "approve"
              ? t("finance.contracts.approveHint")
              : undefined
        }
        danger={pendingSpec?.danger === true}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={missingReason || missingDelta}
        onConfirm={() => {
          if (pendingSpec !== null) void transition.mutate(pendingSpec);
        }}
        onCancel={() => {
          setPendingSpec(null);
          setReason("");
          setValueDelta("");
          transition.reset();
        }}
      >
        {isRevise ? (
          <FinanceField
            label={t("finance.contractRevisions.valueDelta")}
            htmlFor="contract-revise-delta"
            hint={t("finance.contractRevisions.valueDeltaHint")}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-revise-delta"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={valueDelta}
                onChange={(event) => setValueDelta(event.target.value)}
              />
            )}
          </FinanceField>
        ) : null}

        <FinanceField
          label={t("finance.common.field.reason")}
          htmlFor="contract-action-reason"
          hint={pendingSpec?.requiresReason === true ? t("finance.common.reasonRequired") : undefined}
          required={pendingSpec?.requiresReason === true}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="contract-action-reason"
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
// Ӯҳдадории шартнома
// =============================================================================

function CommitmentPanel({ commitmentId }: { commitmentId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();
  const query = useCommitment(commitmentId);

  const [releaseOpen, setReleaseOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  const release = useFinanceMutation(
    (current: Commitment) =>
      client.finance.commitments.release(
        current.id,
        reason === "" ? { amount } : { amount, reason },
        current.row_version
      ),
    {
      onSuccess: (next) => {
        query.setData(next);
        setReleaseOpen(false);
        setAmount("");
        setReason("");
      },
    }
  );

  if (query.loading && query.data === null) return <FinanceLoadingState variant="inline" />;

  const commitment = query.data;
  if (commitment === null) {
    return (
      <FinanceErrorState
        compact
        variant={isForbiddenError(query.error) ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        onRetry={query.reload}
      />
    );
  }

  const canRelease =
    hasPermission(FINANCE_PERMISSIONS.manageContract) &&
    (commitment.status === "active" || commitment.status === "partially_released");

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <FinanceStatusBadge
          code={commitment.status}
          namespace={FINANCE_NAMESPACES.commitmentStatus}
        />
        <FinanceStatusBadge
          code={commitment.source_type}
          namespace={FINANCE_NAMESPACES.commitmentSource}
          tone="info"
          withDot={false}
        />
      </div>

      <div className="stack" style={{ gap: 6 }}>
        <FinanceAmountRow
          label={t("finance.commitments.currentAmount")}
          value={moneyText(commitment.current_amount)}
          currency={commitment.currency}
        />
        <FinanceAmountRow
          label={t("finance.commitments.releasedAmount")}
          value={moneyText(commitment.released_amount)}
          currency={commitment.currency}
        />
        <FinanceAmountRow
          label={t("finance.commitments.openAmount")}
          value={moneyText(commitment.open_amount)}
          currency={commitment.currency}
          hint={t("finance.common.serverCalculated")}
          strong
        />
      </div>

      {canRelease ? (
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="bhf-focusable"
            onClick={() => {
              release.reset();
              setAmount("");
              setReason("");
              setReleaseOpen(true);
            }}
          >
            {t("finance.commitments.releaseTitle")}
          </button>
        </div>
      ) : null}

      <FinanceDialog
        open={releaseOpen && !errors.isStale(release.error)}
        title={t("finance.commitments.releaseTitle")}
        message={t("finance.commitments.releaseHint")}
        pending={release.loading}
        error={
          release.error === null || errors.isStale(release.error)
            ? null
            : errors.message(release.error)
        }
        confirmDisabled={amount.trim() === ""}
        onConfirm={() => void release.mutate(commitment)}
        onCancel={() => {
          setReleaseOpen(false);
          release.reset();
        }}
      >
        <FinanceField
          label={t("finance.commitments.releaseAmount")}
          htmlFor="commitment-release-amount"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="commitment-release-amount"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          )}
        </FinanceField>
        <FinanceField label={t("finance.common.field.reason")} htmlFor="commitment-release-reason">
          {({ describedBy, invalid }) => (
            <textarea
              id="commitment-release-reason"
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
        error={release.error}
        onReload={() => {
          release.reset();
          setReleaseOpen(false);
          query.reload();
        }}
        onDismiss={release.reset}
      />
    </div>
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

function ContractDetailContent({ contractId }: { contractId: string }) {
  const { t } = useLocale();
  const errors = useFinanceError();

  const detail = useProjectContract(contractId);
  const summary = useContractSummary(contractId);
  const revisions = useContractRevisions(contractId);
  const milestones = useContractMilestones(contractId);
  const invoices = useContractInvoices(contractId);

  const contract = detail.data;

  if (detail.loading && contract === null) return <FinanceLoadingState rows={6} />;

  if (contract === null) {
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

  const lineColumns: ReadonlyArray<FinanceColumn<ProjectContractLine>> = [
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
      render: (row) => `${moneyText(row.quantity)} ${row.unit}`.trim(),
    },
    {
      key: "unit_rate",
      header: t("finance.common.field.unitRate"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => moneyText(row.unit_rate),
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => moneyText(row.amount),
    },
  ];

  const milestoneColumns: ReadonlyArray<FinanceColumn<ContractMilestone>> = [
    { key: "name", header: t("finance.common.field.name"), render: (row) => row.name },
    {
      key: "due_date",
      header: t("finance.contractMilestones.dueDate"),
      render: (row) => dateText(row.due_date),
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => moneyText(row.amount),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.milestoneStatus} />
      ),
    },
  ];

  const revisionColumns: ReadonlyArray<FinanceColumn<ContractRevision>> = [
    {
      key: "sequence",
      header: t("finance.contractRevisions.sequence"),
      render: (row) => String(row.sequence),
    },
    { key: "reason", header: t("finance.common.field.reason"), render: (row) => row.reason },
    {
      key: "value_delta",
      header: t("finance.contractRevisions.valueDelta"),
      numeric: true,
      render: (row) => moneyText(row.value_delta),
    },
    {
      key: "applied",
      header: t("finance.contractRevisions.applied"),
      render: (row) => (row.applied ? t("finance.common.yes") : t("finance.common.no")),
    },
    {
      key: "created_at",
      header: t("finance.common.field.createdAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.created_at),
    },
  ];

  const invoiceColumns: ReadonlyArray<FinanceColumn<VendorInvoice>> = [
    {
      key: "number",
      header: t("finance.invoices.internalNumber"),
      render: (row) => (
        <Link href={financePayablesRoutes.invoice(row.id)} className="bhf-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "invoice_date",
      header: t("finance.invoices.invoiceDate"),
      render: (row) => dateText(row.invoice_date),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.invoiceStatus} />
      ),
    },
    {
      key: "total_amount",
      header: t("finance.invoices.totalAmount"),
      numeric: true,
      render: (row) => moneyText(row.total_amount),
    },
    {
      key: "outstanding_amount",
      header: t("finance.common.term.outstanding"),
      numeric: true,
      render: (row) => moneyText(row.outstanding_amount),
    },
  ];

  const title = contract.number === "" ? shortId(contract.id) : contract.number;
  const revisionRows = revisions.data?.results ?? [];
  const milestoneRows = milestones.data?.results ?? [];
  const invoiceRows = invoices.data?.results ?? [];
  const commitmentId = summary.data?.commitment_id ?? "";

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={title}
        subtitle={contract.title}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.contracts.title"), href: financePayablesRoutes.contracts },
          { label: title },
        ]}
        backHref={financePayablesRoutes.contracts}
        backLabel={t("finance.contracts.title")}
        badges={
          <FinanceStatusBadge
            code={contract.status}
            namespace={FINANCE_NAMESPACES.contractStatus}
          />
        }
        meta={
          <>
            <span>
              {`${t("finance.common.field.counterparty")}: ${counterpartyText(
                contract.counterparty_label,
                t("finance.common.notSet")
              )}`}
            </span>
            <span>
              {`${t("finance.contracts.contractNumber")}: ${
                contract.contract_number === ""
                  ? t("finance.common.notSet")
                  : contract.contract_number
              }`}
            </span>
            <span>
              {`${t("finance.contracts.contractType")}: ${t(
                `${FINANCE_NAMESPACES.contractType}.${contract.contract_type}`
              )}`}
            </span>
            <span>
              {`${t("finance.contracts.startDate")}: ${dateText(contract.start_date)} — ${dateText(
                contract.end_date,
                t("finance.common.notSet")
              )}`}
            </span>
            {isContractEditable(contract.status) ? null : (
              <span>{t("finance.contracts.editOnlyDraft")}</span>
            )}
          </>
        }
        actions={
          <ContractActions
            contract={contract}
            onUpdated={(next) => {
              detail.setData(next);
              summary.reload();
              revisions.reload();
            }}
            onReload={() => {
              detail.reload();
              summary.reload();
            }}
          />
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contracts.summaryTitle")}</h2>
        {summary.loading && summary.data === null ? (
          <FinanceLoadingState variant="inline" label={t("finance.common.loadingNumbers")} />
        ) : null}
        <div className="stack" style={{ gap: 6, maxWidth: 460, marginLeft: "auto", width: "100%" }}>
          <FinanceAmountRow
            label={t("finance.contracts.originalValue")}
            value={moneyText(contract.original_value)}
            currency={contract.currency}
          />
          <FinanceAmountRow
            label={t("finance.contracts.currentValue")}
            value={moneyText(contract.current_value)}
            currency={contract.currency}
            hint={t("finance.contracts.currentValueHint")}
            strong
          />
          <FinanceAmountRow
            label={t("finance.contracts.linesTotal")}
            value={moneyText(summary.data?.lines_total)}
          />
          <FinanceAmountRow
            label={t("finance.contracts.milestonesTotal")}
            value={moneyText(summary.data?.milestones_total)}
          />
          <FinanceAmountRow
            label={t("finance.contracts.commitmentOpen")}
            value={moneyText(summary.data?.commitment_open)}
          />
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: "right" }}>
          {t("finance.common.serverCalculated")}
        </p>
        {summary.data !== null ? (
          <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: "right" }}>
            {`${t("finance.common.generatedAt")}: ${summary.data.generated_at}`}
          </p>
        ) : null}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contracts.retentionTitle")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.contracts.retentionHint")}
        </p>
        {contract.retention === null ? (
          <FinanceEmptyState compact title={t("finance.common.empty")} hint="" />
        ) : (
          <div className="stack" style={{ gap: 6, maxWidth: 460, marginLeft: "auto", width: "100%" }}>
            <FinanceAmountRow
              label={t("finance.contracts.retentionPercent")}
              value={moneyText(contract.retention_percent)}
            />
            <FinanceAmountRow
              label={t("finance.contracts.retentionAmount")}
              value={moneyText(contract.retention.retention_amount)}
            />
            <FinanceAmountRow
              label={t("finance.contracts.retentionReleased")}
              value={moneyText(contract.retention.released_amount)}
            />
          </div>
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contractLines.title")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.contractLines.amountHint")}
        </p>
        {contract.lines.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.contractLines.emptyTitle")}
            hint={t("finance.contractLines.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.contractLines.title")}
            columns={lineColumns}
            rows={contract.lines}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contractMilestones.title")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.contractMilestones.noBackward")}
        </p>
        {milestones.loading && milestoneRows.length === 0 ? (
          <FinanceLoadingState variant="inline" />
        ) : milestoneRows.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.contractMilestones.emptyTitle")}
            hint={t("finance.contractMilestones.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.contractMilestones.title")}
            columns={milestoneColumns}
            rows={milestoneRows}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contractRevisions.title")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.contractRevisions.immutable")}
        </p>
        {revisions.loading && revisionRows.length === 0 ? (
          <FinanceLoadingState variant="inline" />
        ) : revisionRows.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.contractRevisions.emptyTitle")}
            hint={t("finance.contractRevisions.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.contractRevisions.title")}
            columns={revisionColumns}
            rows={revisionRows}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contracts.commitmentTitle")}</h2>
        {commitmentId === "" ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("finance.contracts.commitmentPending")}
          </p>
        ) : (
          <CommitmentPanel commitmentId={commitmentId} />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contracts.invoicesTitle")}</h2>
        {invoices.loading && invoiceRows.length === 0 ? (
          <FinanceLoadingState variant="inline" />
        ) : invoiceRows.length === 0 ? (
          <FinanceEmptyState compact title={t("finance.invoices.emptyTitle")} hint="" />
        ) : (
          <FinanceTable
            caption={t("finance.contracts.invoicesTitle")}
            columns={invoiceColumns}
            rows={invoiceRows}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.contracts.timelineTitle")}</h2>
        <ol className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
          <li className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("finance.common.field.createdAt")}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {dateText(contract.created_at)}
            </span>
          </li>
          {revisionRows.map((revision) => (
            <li key={revision.id} className="stack" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>
                {`${t("finance.contractRevisions.sequence")} ${revision.sequence}: ${moneyText(
                  revision.value_delta
                )}`}
              </span>
              <span style={{ fontSize: 13 }}>{revision.reason}</span>
              <span className="muted" style={{ fontSize: 12 }}>
                {dateText(revision.created_at)}
              </span>
            </li>
          ))}
          <li className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("finance.common.field.updatedAt")}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {dateText(contract.updated_at)}
            </span>
          </li>
        </ol>
      </section>
    </div>
  );
}

export default function FinanceContractDetailPage() {
  const params = useParams();
  const raw = params.contractId;
  const contractId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <FinanceGuard>
      <ContractDetailContent contractId={contractId} />
    </FinanceGuard>
  );
}
