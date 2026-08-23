"use client";

// `/finance/costs` — транзаксияҳои хароҷоти воқеӣ (Phase 7.6).
//
// *** МАСЪАЛАИ МАРКАЗИИ ИН САҲИФА: ҲИСОБИ ДУКАРАТА ***
// `accrual` (қарзи эҳтимолӣ), `actual` (ҳисобномаи тасдиқшуда) ва `cash`
// (пул аз касса баромад) СЕ ЧЕНАКИ ҶУДОянд. Ҳамон хариди 10 000 сомонӣ дар
// ҳар се дида мешавад, бинобар ин:
//
//   * филтри `basis` пешфарзи ОШКОРО дорад (`actual`) ва ҳеҷ гоҳ холӣ
//     намемонад — рӯйхати «ҳама ченакҳо» маҳз он ҷоест, ки корбар се сатри
//     як хариди ягонаро бешуурона ҷамъ мекард;
//   * ҷамъбасти лоиҳа чор рақами ҶУДО нишон медиҳад ва калиди «ҷамъи умумӣ»
//     умуман НАДОРАД (`ProjectCostSummary`).

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { COST_BASES, COST_SOURCE_TYPES, COST_TRANSACTION_STATUSES } from "@buildhub/types/src/finance";
import type {
  CostAllocationRowBody,
  CostBasis,
  CostTransfer,
  ProjectCostTransaction,
} from "@buildhub/types/src/finance";
import { IconAdd, IconClose } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  FINANCE_BASIS_TONES,
  FINANCE_NAMESPACES,
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceGuard,
  FinanceLoadingState,
  FinancePageHeader,
  FinancePagination,
  FinanceStatCard,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  costActionsFor,
  controlStyle,
  dateText,
  decimalText,
  financeColors,
  financeRoutes,
  isCostAllocatable,
  moneyToMinor,
  panelStyle,
  shortId,
  sumMoneyPreview,
  transferActionsFor,
  useCostSummary,
  useCostTransactionList,
  useCostTransferList,
  useFinanceError,
  useFinanceMutation,
  type FinanceActionSpec,
  type FinanceColumn,
  type CostTransactionAction,
  type CostTransferAction,
} from "../../../features/finance/insights";

// =============================================================================
// 1. Ҷамъбасти ЧОР ченаки ҶУДО
// =============================================================================

function CostSummaryPanel({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const errors = useFinanceError();
  const summary = useCostSummary(projectId);

  if (projectId === "") return null;

  if (summary.error !== null && summary.error !== undefined) {
    return (
      <FinanceErrorState
        compact
        message={errors.message(summary.error)}
        requestId={errors.requestId(summary.error)}
        onRetry={summary.reload}
      />
    );
  }
  if (summary.loading || summary.data === null) return <FinanceLoadingState rows={2} />;

  const data = summary.data;

  return (
    <section className="stack" style={{ gap: 10 }}>
      <div className="stack" style={{ gap: 2 }}>
        <h2 style={{ margin: 0 }}>{t("finance.costTransactions.summaryTitle")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.costTransactions.summaryHint")}
        </p>
      </div>

      <div className="bhfi-grid-4">
        <FinanceStatCard
          label={t("finance.common.term.committed")}
          hint={t("finance.common.term.committedHint")}
          value={decimalText(data.committed)}
        />
        <FinanceStatCard
          label={t("finance.common.term.accrual")}
          hint={t("finance.common.term.accrualHint")}
          value={decimalText(data.accrual)}
        />
        <FinanceStatCard
          label={t("finance.common.term.actual")}
          hint={t("finance.common.term.actualHint")}
          value={decimalText(data.actual)}
        />
        <FinanceStatCard
          label={t("finance.common.term.cash")}
          hint={t("finance.common.term.cashHint")}
          value={decimalText(data.cash)}
        />
        <FinanceStatCard
          label={t("finance.common.term.unallocated")}
          hint={t("finance.common.term.unallocatedHint")}
          tone="warning"
          value={decimalText(data.unallocated)}
        />
      </div>

      {/* Ҳушдори ҲАМЕШАГӢ: ин чор рақам ҷамъ намешаванд. */}
      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: financeColors.danger }}>
        {t("finance.common.term.noGrandTotal")}
      </p>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.common.generatedAt")}: {data.generated_at}
      </p>
    </section>
  );
}

// =============================================================================
// 2. Муҳаррири ТАҚСИМ
// =============================================================================

interface AllocationDraft {
  cost_code: string;
  amount: string;
}

const EMPTY_ROW: AllocationDraft = { cost_code: "", amount: "" };

/**
 * `CostAllocationEditor` — тақсими як транзаксия байни кодҳои хароҷот.
 *
 * ИНВАРИАНТ (`services_cost.allocate`): `Σ allocations ≤ transaction.amount`.
 * Тақсими ҚИСМАН иҷозат аст — боқимонда дар `unallocated_amount` мемонад.
 * Ҷамъи ин ҷо ПЕШНАМОИШ аст: манбаи ҳақиқат ҷавоби сервер мебошад.
 */
function CostAllocationEditor({
  transaction,
  onClose,
  onSaved,
}: {
  transaction: ProjectCostTransaction;
  onClose: () => void;
  onSaved: (next: ProjectCostTransaction) => void;
}) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useFinanceError();

  const [rows, setRows] = useState<AllocationDraft[]>(
    transaction.allocations.length > 0
      ? transaction.allocations.map((item) => ({
          cost_code: item.cost_code,
          amount: item.amount,
        }))
      : [EMPTY_ROW]
  );

  const allocate = useFinanceMutation(
    (body: CostAllocationRowBody[]) =>
      client.finance.costTransactions.allocate(
        transaction.id,
        { allocations: body },
        transaction.row_version
      ),
    { onSuccess: (next) => onSaved(next) }
  );

  const preview = sumMoneyPreview(rows.map((row) => row.amount));
  const limit = moneyToMinor(transaction.amount);
  const previewMinor = preview === null ? null : moneyToMinor(preview);
  const exceedsLimit =
    limit !== null && previewMinor !== null && previewMinor > (limit < 0n ? -limit : limit);

  const complete = rows.every((row) => row.cost_code.trim() !== "" && row.amount.trim() !== "");
  const canSubmit = complete && preview !== null && !exceedsLimit && rows.length > 0;

  const submit = useCallback(() => {
    void allocate.mutate(
      rows.map((row) => ({ cost_code: row.cost_code.trim(), amount: row.amount.trim() }))
    );
  }, [allocate, rows]);

  const patch = (index: number, next: Partial<AllocationDraft>) =>
    setRows((current) =>
      current.map((row, position) => (position === index ? { ...row, ...next } : row))
    );

  return (
    <FinanceDialog
      open
      title={t("finance.costAllocations.createTitle")}
      message={t("finance.costAllocations.limitHint")}
      confirmLabel={t("finance.common.action.allocate")}
      pending={allocate.loading}
      confirmDisabled={!canSubmit}
      error={allocate.error ? errors.message(allocate.error) : null}
      onConfirm={submit}
      onCancel={onClose}
    >
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.costAllocations.partialAllowed")}
      </p>

      <div className="stack" style={{ gap: 10 }}>
        {rows.map((row, index) => (
          <div
            key={index}
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "end" }}
          >
            <FinanceField
              label={t("finance.common.field.costCode")}
              htmlFor={`allocation-code-${index}`}
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`allocation-code-${index}`}
                  type="text"
                  value={row.cost_code}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => patch(index, { cost_code: event.target.value })}
                />
              )}
            </FinanceField>

            <FinanceField
              label={t("finance.common.field.amount")}
              htmlFor={`allocation-amount-${index}`}
              required
              error={
                moneyToMinor(row.amount) === null && row.amount.trim() !== ""
                  ? t("finance.errors.validation_error")
                  : undefined
              }
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`allocation-amount-${index}`}
                  type="text"
                  inputMode="decimal"
                  value={row.amount}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => patch(index, { amount: event.target.value })}
                />
              )}
            </FinanceField>

            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={rows.length <= 1}
              onClick={() => setRows((current) => current.filter((_row, i) => i !== index))}
            >
              <IconClose size={14} />
              {t("common.remove")}
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="bh-btn"
        data-variant="secondary"
        data-size="sm"
        onClick={() => setRows((current) => [...current, EMPTY_ROW])}
      >
        <IconAdd size={16} />
        {t("common.add")}
      </button>

      <dl style={{ margin: 0, display: "grid", gap: 4 }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
          <dt style={{ fontSize: 13, color: financeColors.textMuted }}>
            {t("finance.common.field.amount")}
          </dt>
          <dd style={{ margin: 0, fontWeight: 600 }}>{decimalText(transaction.amount)}</dd>
        </div>
        <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
          <dt style={{ fontSize: 13, color: financeColors.textMuted }}>
            {t("finance.costTransactions.allocatedAmount")}
          </dt>
          <dd
            style={{
              margin: 0,
              fontWeight: 600,
              color: exceedsLimit ? financeColors.danger : financeColors.text,
            }}
          >
            {preview ?? "—"}
          </dd>
        </div>
      </dl>

      {exceedsLimit ? (
        <p role="alert" className="error" style={{ margin: 0, fontWeight: 600 }}>
          {t("finance.errors.cost_allocation_invalid")}
        </p>
      ) : null}

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.insights.allocationPreview")}
      </p>
    </FinanceDialog>
  );
}

// =============================================================================
// 3. Амалҳои сатр (post / reverse)
// =============================================================================

function TransactionActions({
  transaction,
  onUpdated,
  onStale,
}: {
  transaction: ProjectCostTransaction;
  onUpdated: (next: ProjectCostTransaction) => void;
  onStale: (error: unknown) => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const [spec, setSpec] = useState<FinanceActionSpec<CostTransactionAction> | null>(null);
  const [reason, setReason] = useState("");

  const transition = useFinanceMutation(
    (action: CostTransactionAction) => {
      if (action === "reverse") {
        return client.finance.costTransactions.reverse(
          transaction.id,
          { reason },
          transaction.row_version
        );
      }
      return client.finance.costTransactions.post(
        transaction.id,
        reason === "" ? {} : { reason },
        transaction.row_version
      );
    },
    {
      onSuccess: (next) => {
        onUpdated(next);
        setSpec(null);
        setReason("");
      },
      onStale: (error) => {
        setSpec(null);
        onStale(error);
      },
    }
  );

  const actions = costActionsFor(transaction.status, hasPermission);
  if (actions.length === 0) return null;

  const needsReason = spec?.requiresReason === true;

  return (
    <>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {actions.map((item) => (
          <button
            key={item.action}
            type="button"
            className="bhfi-focusable"
            onClick={() => {
              setSpec(item);
              setReason("");
              transition.reset();
            }}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      {spec ? (
        <FinanceDialog
          open
          title={t(spec.labelKey)}
          message={
            spec.action === "reverse"
              ? t("finance.costTransactions.reverseHint")
              : t("finance.common.confirmTitle")
          }
          danger={spec.danger === true}
          pending={transition.loading}
          confirmDisabled={needsReason && reason.trim() === ""}
          error={transition.error ? errors.message(transition.error) : null}
          onConfirm={() => void transition.mutate(spec.action)}
          onCancel={() => setSpec(null)}
        >
          {needsReason ? (
            <FinanceField
              label={t("finance.common.field.reason")}
              htmlFor="cost-action-reason"
              hint={t("finance.common.reasonRequired")}
              required
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="cost-action-reason"
                  rows={3}
                  value={reason}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => setReason(event.target.value)}
                />
              )}
            </FinanceField>
          ) : null}
        </FinanceDialog>
      ) : null}
    </>
  );
}

// =============================================================================
// 4. Интиқоли хароҷот
// =============================================================================

function TransferSection({ onStale }: { onStale: (error: unknown) => void }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = useCostTransferList();

  const [pending, setPending] = useState<{
    transfer: CostTransfer;
    spec: FinanceActionSpec<CostTransferAction>;
  } | null>(null);

  const transition = useFinanceMutation(
    (transfer: CostTransfer, action: CostTransferAction) =>
      client.finance.costTransfers[action](transfer.id, {}, transfer.row_version),
    {
      onSuccess: () => {
        setPending(null);
        list.reload();
      },
      onStale: (error) => {
        setPending(null);
        onStale(error);
      },
    }
  );

  const columns: ReadonlyArray<FinanceColumn<CostTransfer>> = useMemo(
    () => [
      {
        key: "date",
        header: t("finance.costTransfers.transferDate"),
        render: (row) => dateText(row.transfer_date),
      },
      {
        key: "from",
        header: t("finance.costTransfers.fromCostCode"),
        render: (row) => shortId(row.from_cost_code),
      },
      {
        key: "to",
        header: t("finance.costTransfers.toCostCode"),
        render: (row) => shortId(row.to_cost_code),
      },
      {
        key: "amount",
        header: t("finance.common.field.amount"),
        numeric: true,
        render: (row) => `${decimalText(row.amount)} ${row.currency}`,
      },
      {
        key: "reason",
        header: t("finance.common.field.reason"),
        hideOnMobile: true,
        render: (row) => row.reason,
      },
      {
        key: "status",
        header: t("finance.common.field.status"),
        render: (row) => (
          <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.transferStatus} />
        ),
      },
      {
        key: "actions",
        header: t("common.actions"),
        render: (row) => {
          const actions = transferActionsFor(row.status, hasPermission);
          if (actions.length === 0) return <span style={{ color: financeColors.textMuted }}>—</span>;
          return (
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {actions.map((spec) => (
                <button
                  key={spec.action}
                  type="button"
                  className="bhfi-focusable"
                  onClick={() => {
                    setPending({ transfer: row, spec });
                    transition.reset();
                  }}
                >
                  {t(spec.labelKey)}
                </button>
              ))}
            </div>
          );
        },
      },
    ],
    [hasPermission, t, transition]
  );

  return (
    <section className="stack" style={{ gap: 10 }}>
      <div className="stack" style={{ gap: 2 }}>
        <h2 style={{ margin: 0 }}>{t("finance.costTransfers.title")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.costTransfers.applyHint")}
        </p>
      </div>

      {list.error !== null && list.error !== undefined ? (
        <FinanceErrorState
          compact
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          onRetry={list.reload}
        />
      ) : list.items.length === 0 && !list.loading ? (
        <FinanceEmptyState
          compact
          title={t("finance.costTransfers.emptyTitle")}
          hint={t("finance.costTransfers.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.costTransfers.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      {pending ? (
        <FinanceDialog
          open
          title={t(pending.spec.labelKey)}
          message={
            pending.spec.action === "apply"
              ? t("finance.costTransfers.applyHint")
              : t("finance.costTransfers.approveHint")
          }
          danger={pending.spec.danger === true}
          pending={transition.loading}
          error={transition.error ? errors.message(transition.error) : null}
          onConfirm={() => void transition.mutate(pending.transfer, pending.spec.action)}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </section>
  );
}

// =============================================================================
// 5. Саҳифа
// =============================================================================

function CostsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = useCostTransactionList();

  const [allocating, setAllocating] = useState<ProjectCostTransaction | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);

  const replaceRow = useCallback(
    (next: ProjectCostTransaction) => {
      list.setItems(list.items.map((row) => (row.id === next.id ? next : row)));
    },
    [list]
  );

  const columns: ReadonlyArray<FinanceColumn<ProjectCostTransaction>> = useMemo(
    () => [
      {
        key: "date",
        header: t("finance.costTransactions.transactionDate"),
        render: (row) => dateText(row.transaction_date),
      },
      {
        key: "cost_code",
        header: t("finance.common.field.costCode"),
        render: (row) => shortId(row.cost_code),
      },
      {
        key: "basis",
        header: t("finance.costTransactions.basis"),
        // Ченак дар ҲАР сатр дида мешавад, ҳатто вақте филтр як ченак аст —
        // то ҳеҷ кас сатрро ба ченаки дигар мансуб надонад.
        render: (row) => (
          <FinanceStatusBadge
            code={row.basis}
            namespace={FINANCE_NAMESPACES.costBasis}
            toneMap={FINANCE_BASIS_TONES}
          />
        ),
      },
      {
        key: "source",
        header: t("finance.costTransactions.sourceType"),
        hideOnMobile: true,
        render: (row) => t(`${FINANCE_NAMESPACES.costSourceType}.${row.source_type}`),
      },
      {
        key: "amount",
        header: t("finance.common.field.amount"),
        numeric: true,
        render: (row) => `${decimalText(row.amount)} ${row.currency}`,
      },
      {
        key: "allocated",
        header: t("finance.costTransactions.allocatedAmount"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => decimalText(row.allocated_amount),
      },
      {
        key: "unallocated",
        header: t("finance.costTransactions.unallocatedAmount"),
        numeric: true,
        render: (row) => (
          <span
            style={{
              color:
                moneyToMinor(row.unallocated_amount) !== 0n
                  ? financeColors.danger
                  : financeColors.text,
            }}
          >
            {decimalText(row.unallocated_amount)}
          </span>
        ),
      },
      {
        key: "status",
        header: t("finance.common.field.status"),
        render: (row) => (
          <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.costStatus} />
        ),
      },
      {
        key: "actions",
        header: t("common.actions"),
        render: (row) => (
          <div className="stack" style={{ gap: 6 }}>
            <TransactionActions
              transaction={row}
              onUpdated={replaceRow}
              onStale={setStaleError}
            />
            {isCostAllocatable(row.status) && hasPermission("finance.manage_cost") ? (
              <button
                type="button"
                className="bhfi-focusable"
                onClick={() => setAllocating(row)}
              >
                {t("finance.common.action.allocate")}
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [hasPermission, replaceRow, t]
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.costTransactions.title")}
        subtitle={t("finance.costTransactions.subtitle")}
        backHref={financeRoutes.home}
        backLabel={t("finance.common.moduleName")}
      />

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        defaultOpen
        toolbar={
          <div className="stack" style={{ gap: 4, minWidth: 220 }}>
            <label htmlFor="cost-basis" style={{ fontSize: 13, fontWeight: 600 }}>
              {t("finance.costTransactions.basis")}
            </label>
            {/* Ченак ҳеҷ гоҳ холӣ намемонад — ниг. шарҳи сарлавҳаи файл. */}
            <select
              id="cost-basis"
              value={list.filters.basis}
              onChange={(event) => list.setFilters({ basis: event.target.value as CostBasis })}
            >
              {COST_BASES.map((basis) => (
                <option key={basis} value={basis}>
                  {t(`${FINANCE_NAMESPACES.costBasis}.${basis}`)}
                </option>
              ))}
            </select>
            <span className="muted" style={{ fontSize: 12 }}>
              {t("finance.insights.basisSwitchHint")}
            </span>
          </div>
        }
      >
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.common.field.project")}</span>
          <input
            type="text"
            value={list.filters.project}
            onChange={(event) => list.setFilters({ project: event.target.value })}
          />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {t("finance.common.field.costCode")}
          </span>
          <input
            type="text"
            value={list.filters.cost_code}
            onChange={(event) => list.setFilters({ cost_code: event.target.value })}
          />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.common.field.status")}</span>
          <select
            value={list.filters.status}
            onChange={(event) => list.setFilters({ status: event.target.value })}
          >
            <option value="">{t("common.all")}</option>
            {COST_TRANSACTION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`${FINANCE_NAMESPACES.costStatus}.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {t("finance.costTransactions.sourceType")}
          </span>
          <select
            value={list.filters.source_type}
            onChange={(event) => list.setFilters({ source_type: event.target.value })}
          >
            <option value="">{t("common.all")}</option>
            {COST_SOURCE_TYPES.map((source) => (
              <option key={source} value={source}>
                {t(`${FINANCE_NAMESPACES.costSourceType}.${source}`)}
              </option>
            ))}
          </select>
        </label>
      </FinanceFilters>

      <CostSummaryPanel projectId={list.filters.project} />

      <section className="stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>
          {t(`${FINANCE_NAMESPACES.costBasis}.${list.filters.basis}`)}
        </h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.costTransactions.basisHint")}
        </p>

        {list.error !== null && list.error !== undefined ? (
          <FinanceErrorState
            message={errors.message(list.error)}
            requestId={errors.requestId(list.error)}
            requiredPermission={errors.requiredPermission(list.error)}
            onRetry={list.reload}
          />
        ) : list.items.length === 0 && !list.loading ? (
          <FinanceEmptyState
            variant={list.hasActiveFilters ? "noResults" : "empty"}
            title={t("finance.costTransactions.emptyTitle")}
            hint={t("finance.costTransactions.emptyHint")}
          />
        ) : (
          <div style={panelStyle}>
            <FinanceTable
              caption={t("finance.costTransactions.title")}
              columns={columns}
              rows={list.items}
              rowKey={(row) => row.id}
              loading={list.loading}
            />
            <FinancePagination
              page={list.page}
              pageCount={list.pageCount}
              count={list.count}
              pageSize={list.pageSize}
              onPage={list.setPage}
              disabled={list.loading}
            />
          </div>
        )}
      </section>

      <TransferSection onStale={setStaleError} />

      {allocating ? (
        <CostAllocationEditor
          transaction={allocating}
          onClose={() => setAllocating(null)}
          onSaved={(next) => {
            replaceRow(next);
            setAllocating(null);
          }}
        />
      ) : null}

      <FinanceVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          list.reload();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

export default function FinanceCostsPage() {
  return (
    <FinanceGuard>
      <CostsContent />
    </FinanceGuard>
  );
}
