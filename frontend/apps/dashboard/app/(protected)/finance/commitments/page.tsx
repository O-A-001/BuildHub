"use client";

// Реестри ӯҳдадорӣ (Phase 7.4) — «ваъда додаем, вале ҳанӯз пардохт накардаем».
//
// Реестр ТАНҲО ХОНДАНӢ аст: сатр аз манбаи худ (PO / шартнома / фармоиши
// тағйирот) таваллуд мешавад ва танҳо `release/` онро кам мекунад. Маҳз
// барои ҳамин ин ҷо тугмаи «Сохтан» НЕСТ — ӯҳдадории бе ҳуҷҷат ledger-и
// «ваъда/факт»-ро аз ҳуҷҷатҳо ҷудо мекард.

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  COMMITMENT_SOURCE_TYPES,
  COMMITMENT_STATUSES,
  type Commitment,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceGuard,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  commitmentActionsFor,
  controlStyle,
  dateText,
  financePayablesRoutes,
  isForbiddenError,
  moneyText,
  shortId,
  useCommitmentList,
  useFinanceError,
  useFinanceMutation,
  type FinanceColumn,
} from "../../../features/finance/payables";

/** Истиноди ҳуҷҷати манбаъ — танҳо барои манбаъҳое, ки саҳифаи худро доранд. */
function SourceLink({ row, fallback }: { row: Commitment; fallback: string }) {
  if (row.source_type === "contract") {
    return (
      <Link href={financePayablesRoutes.contract(row.source_id)} className="bhf-focusable">
        {shortId(row.source_id)}
      </Link>
    );
  }
  return <span title={row.source_id}>{row.source_id === "" ? fallback : shortId(row.source_id)}</span>;
}

function CommitmentsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = useCommitmentList();

  const [target, setTarget] = useState<Commitment | null>(null);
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
        list.setItems(list.items.map((item) => (item.id === next.id ? next : item)));
        setTarget(null);
        setAmount("");
        setReason("");
      },
    }
  );

  const columns: ReadonlyArray<FinanceColumn<Commitment>> = [
    {
      key: "source_type",
      header: t("finance.commitments.sourceType"),
      render: (row) => (
        <FinanceStatusBadge
          code={row.source_type}
          namespace={FINANCE_NAMESPACES.commitmentSource}
          tone="info"
          withDot={false}
        />
      ),
    },
    {
      key: "source_id",
      header: t("finance.commitments.sourceDocument"),
      render: (row) => <SourceLink row={row} fallback={t("finance.common.notSet")} />,
    },
    {
      key: "cost_code",
      header: t("finance.common.field.costCode"),
      hideOnMobile: true,
      render: (row) =>
        row.cost_code === null ? t("finance.common.notSet") : shortId(row.cost_code),
    },
    {
      key: "committed_at",
      header: t("finance.commitments.committedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.committed_at),
    },
    {
      key: "current_amount",
      header: t("finance.commitments.currentAmount"),
      numeric: true,
      render: (row) => `${moneyText(row.current_amount)} ${row.currency}`,
    },
    {
      key: "released_amount",
      header: t("finance.commitments.releasedAmount"),
      numeric: true,
      render: (row) => moneyText(row.released_amount),
    },
    {
      key: "open_amount",
      header: t("finance.commitments.openAmount"),
      numeric: true,
      render: (row) => moneyText(row.open_amount),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.commitmentStatus} />
      ),
    },
    {
      key: "actions",
      header: t("finance.common.field.actions"),
      render: (row) => {
        const actions = commitmentActionsFor(row.status, hasPermission);
        if (actions.length === 0) return null;
        return (
          <button
            type="button"
            className="bhf-focusable"
            onClick={() => {
              release.reset();
              setAmount("");
              setReason("");
              setTarget(row);
            }}
          >
            {t("finance.common.action.release")}
          </button>
        );
      },
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.commitments.title")}
        subtitle={t("finance.commitments.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.commitments.title") },
        ]}
        meta={<span>{t("finance.commitments.readOnlyHint")}</span>}
      />

      <FinanceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <FinanceField label={t("finance.commitments.sourceType")} htmlFor="commitment-source">
          {({ describedBy, invalid }) => (
            <select
              id="commitment-source"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.source_type}
              onChange={(event) => list.setFilters({ source_type: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {COMMITMENT_SOURCE_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.commitmentSource}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.status")} htmlFor="commitment-status">
          {({ describedBy, invalid }) => (
            <select
              id="commitment-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {COMMITMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.commitmentStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.project")} htmlFor="commitment-project">
          {({ describedBy, invalid }) => (
            <input
              id="commitment-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.costCode")} htmlFor="commitment-cost-code">
          {({ describedBy, invalid }) => (
            <input
              id="commitment-cost-code"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.cost_code}
              onChange={(event) => list.setFilters({ cost_code: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.currency")} htmlFor="commitment-currency">
          {({ describedBy, invalid }) => (
            <input
              id="commitment-currency"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.currency}
              onChange={(event) => list.setFilters({ currency: event.target.value })}
            />
          )}
        </FinanceField>
      </FinanceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <FinanceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <FinanceEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? undefined : t("finance.commitments.emptyTitle")}
          hint={list.hasActiveFilters ? undefined : t("finance.commitments.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.commitments.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <FinancePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />

      <FinanceDialog
        open={target !== null && !errors.isStale(release.error)}
        title={t("finance.commitments.releaseTitle")}
        message={t("finance.commitments.releaseHint")}
        pending={release.loading}
        error={
          release.error === null || errors.isStale(release.error)
            ? null
            : errors.message(release.error)
        }
        confirmDisabled={amount.trim() === ""}
        onConfirm={() => {
          if (target !== null) void release.mutate(target);
        }}
        onCancel={() => {
          setTarget(null);
          release.reset();
        }}
      >
        <FinanceField
          label={t("finance.commitments.releaseAmount")}
          htmlFor="commitment-list-release-amount"
          hint={
            target === null
              ? undefined
              : `${t("finance.commitments.openAmount")}: ${moneyText(target.open_amount)}`
          }
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="commitment-list-release-amount"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          )}
        </FinanceField>
        <FinanceField
          label={t("finance.common.field.reason")}
          htmlFor="commitment-list-release-reason"
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="commitment-list-release-reason"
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
          setTarget(null);
          list.reload();
        }}
        onDismiss={release.reset}
      />
    </div>
  );
}

export default function FinanceCommitmentsPage() {
  return (
    <FinanceGuard>
      <CommitmentsContent />
    </FinanceGuard>
  );
}
