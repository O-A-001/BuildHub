"use client";

// `/finance/change-orders/[changeOrderId]` — тафсилот, таъсир ва гузаришҳо.
//
// *** ТАСДИҚ ≠ ТАТБИҚ ***
// Пас аз `approve` пул ҳанӯз ҳисоб НАШУДААСТ. Маҳз `apply` буҷет, шартнома
// ва ledger-и ӯҳдадориро дар ЯК транзаксия иваз мекунад, ва он ЯК БОР иҷро
// мешавад: идемпотентӣ дар сатҳи БАЗА баста аст
// (`uq_change_order_impact_target`) ва дархости дуюм 409 мегирад, на таъсири
// дукарата. Барои ҳамин тугмаи `apply` диалоги ҷудои ошкоро дорад ва пас аз
// татбиқ умуман нопадид мешавад.
//
// `ChangeOrderImpact` реестри ТАҒЙИРНОПАЗИРи «чӣ ба чӣ иваз шуд» аст —
// саҳифа онро танҳо мехонад.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ChangeOrder,
  ChangeOrderImpact,
  ChangeOrderLine,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../../locale";
import {
  FINANCE_NAMESPACES,
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceGuard,
  FinanceLoadingState,
  FinancePageHeader,
  FinanceStatCard,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  changeOrderActionsFor,
  controlStyle,
  dateText,
  decimalText,
  financeColors,
  financeRoutes,
  isForbiddenError,
  isNegativeDecimal,
  isNotFoundError,
  panelStyle,
  shortId,
  useChangeOrder,
  useChangeOrderSummary,
  useFinanceError,
  useFinanceMutation,
  type ChangeOrderAction,
  type FinanceActionSpec,
  type FinanceColumn,
} from "../../../../features/finance/insights";

// =============================================================================
// Амалҳо
// =============================================================================

function ChangeOrderActions({
  order,
  onUpdated,
  onStale,
}: {
  order: ChangeOrder;
  onUpdated: (next: ChangeOrder) => void;
  onStale: (error: unknown) => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const [spec, setSpec] = useState<FinanceActionSpec<ChangeOrderAction> | null>(null);
  const [reason, setReason] = useState("");

  const transition = useFinanceMutation(
    (action: ChangeOrderAction) => {
      const api = client.finance.changeOrders;
      if (action === "reject") return api.reject(order.id, { reason }, order.row_version);
      if (action === "cancel") return api.cancel(order.id, { reason }, order.row_version);
      const body = reason === "" ? {} : { reason };
      return api[action](order.id, body, order.row_version);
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

  const actions = changeOrderActionsFor(order.status, hasPermission);
  if (actions.length === 0) return null;

  const needsReason = spec?.requiresReason === true;
  const isApply = spec?.action === "apply";

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((item) => (
          <button
            key={item.action}
            type="button"
            className="bhfi-focusable"
            style={
              item.action === "apply"
                ? {
                    background: financeColors.danger,
                    borderColor: financeColors.danger,
                    color: "#fff",
                    fontWeight: 600,
                  }
                : undefined
            }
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
          message={isApply ? t("finance.changeOrders.applyHint") : t("finance.common.confirmTitle")}
          danger={spec.danger === true}
          pending={transition.loading}
          confirmDisabled={needsReason && reason.trim() === ""}
          error={transition.error ? errors.message(transition.error) : null}
          onConfirm={() => void transition.mutate(spec.action)}
          onCancel={() => setSpec(null)}
        >
          {isApply ? (
            <div className="stack" style={{ gap: 6 }}>
              {/* Татбиқ ЯК БОРИНА аст — корбар бояд инро ошкоро бифаҳмад. */}
              <p style={{ margin: 0, fontWeight: 600 }}>
                {t("finance.changeOrders.approveNotApply")}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {`${t("finance.changeOrders.costImpact")}: ${decimalText(order.cost_impact)} ${order.currency}`}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {`${t("finance.changeOrders.scheduleImpact")}: ${order.schedule_impact_days}`}
              </p>
            </div>
          ) : null}

          {needsReason ? (
            <FinanceField
              label={t("finance.common.field.reason")}
              htmlFor="co-action-reason"
              hint={t("finance.common.reasonRequired")}
              required
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="co-action-reason"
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
// Ҷамъбасти таъсир
// =============================================================================

function ImpactSummary({ changeOrderId }: { changeOrderId: string }) {
  const { t } = useLocale();
  const errors = useFinanceError();
  const summary = useChangeOrderSummary(changeOrderId);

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
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.changeOrders.summaryTitle")}</h2>

      <div className="bhfi-grid-4">
        <FinanceStatCard
          label={t("finance.changeOrderLines.title")}
          value={decimalText(data.lines_total)}
        />
        <FinanceStatCard
          label={t("finance.changeOrders.costImpact")}
          hint={t("finance.changeOrders.costImpactHint")}
          value={decimalText(data.cost_impact)}
        />
        <FinanceStatCard
          label={t("finance.changeOrders.scheduleImpact")}
          value={String(data.schedule_impact_days)}
        />
        <FinanceStatCard
          label={t("finance.changeOrders.isApplied")}
          tone={data.applied ? "success" : "muted"}
          value={data.applied ? t("common.yes") : t("common.no")}
        />
      </div>

      {/* Се рақами буҷет ОШКОРО ҷудо — то «плани аслӣ» ва «плани ҷорӣ»
          омехта нашаванд. `null` = лоиҳа буҷети тасдиқшуда надорад. */}
      <div className="bhfi-grid-3">
        <FinanceStatCard
          label={t("finance.common.term.originalBudget")}
          hint={t("finance.common.term.originalBudgetHint")}
          value={decimalText(data.budget_original_total, t("common.none"))}
        />
        <FinanceStatCard
          label={t("finance.changeOrders.title")}
          value={decimalText(data.budget_approved_changes_total, t("common.none"))}
        />
        <FinanceStatCard
          label={t("finance.common.term.currentBudget")}
          hint={t("finance.common.term.currentBudgetHint")}
          value={decimalText(data.budget_current_total, t("common.none"))}
        />
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.common.generatedAt")}: {data.generated_at}
      </p>
    </section>
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

function ChangeOrderDetailContent({ changeOrderId }: { changeOrderId: string }) {
  const { t } = useLocale();
  const errors = useFinanceError();
  const order = useChangeOrder(changeOrderId);

  const [staleError, setStaleError] = useState<unknown>(null);

  const lineColumns: ReadonlyArray<FinanceColumn<ChangeOrderLine>> = useMemo(
    () => [
      {
        key: "cost_code",
        header: t("finance.common.field.costCode"),
        render: (row) => shortId(row.cost_code),
      },
      {
        key: "description",
        header: t("finance.common.field.description"),
        render: (row) => row.description,
      },
      {
        key: "quantity",
        header: t("finance.common.field.quantity"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => decimalText(row.quantity),
      },
      {
        key: "unit",
        header: t("finance.common.field.unit"),
        hideOnMobile: true,
        render: (row) => row.unit,
      },
      {
        key: "unit_rate",
        header: t("finance.common.field.unitRate"),
        numeric: true,
        render: (row) => decimalText(row.unit_rate),
      },
      {
        key: "amount",
        header: t("finance.common.field.amount"),
        numeric: true,
        // СЕРВЕР-ҳисоб: `(quantity ё 1) × unit_rate`.
        render: (row) => decimalText(row.amount),
      },
    ],
    [t]
  );

  const impactColumns: ReadonlyArray<FinanceColumn<ChangeOrderImpact>> = useMemo(
    () => [
      {
        key: "target",
        header: t("finance.changeOrderImpacts.targetType"),
        render: (row) => t(`${FINANCE_NAMESPACES.impactTarget}.${row.target_type}`),
      },
      {
        key: "target_id",
        header: t("finance.common.field.number"),
        hideOnMobile: true,
        render: (row) => shortId(row.target_id),
      },
      {
        key: "before",
        header: t("finance.changeOrderImpacts.amountBefore"),
        numeric: true,
        render: (row) => decimalText(row.amount_before),
      },
      {
        key: "after",
        header: t("finance.changeOrderImpacts.amountAfter"),
        numeric: true,
        render: (row) => decimalText(row.amount_after),
      },
      {
        key: "delta",
        header: t("finance.changeOrderImpacts.delta"),
        numeric: true,
        render: (row) => (
          <span
            style={{
              fontWeight: 600,
              color: isNegativeDecimal(row.delta) ? financeColors.positive : financeColors.text,
            }}
          >
            {decimalText(row.delta)}
          </span>
        ),
      },
      {
        key: "applied_at",
        header: t("finance.changeOrders.appliedAt"),
        hideOnMobile: true,
        render: (row) => dateText(row.applied_at),
      },
    ],
    [t]
  );

  if (order.error !== null && order.error !== undefined) {
    const notFound = isNotFoundError(order.error);
    const forbidden = isForbiddenError(order.error);
    return (
      <FinanceErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(order.error)}
        requestId={errors.requestId(order.error)}
        requiredPermission={errors.requiredPermission(order.error)}
        onRetry={notFound || forbidden ? undefined : order.reload}
        action={
          <Link className="bhfi-focusable" href={financeRoutes.changeOrders}>
            {t("finance.changeOrders.title")}
          </Link>
        }
      />
    );
  }

  if (order.loading || order.data === null) {
    return <FinanceLoadingState rows={4} variant="panel" />;
  }

  const data = order.data;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={data.number}
        subtitle={data.title}
        backHref={financeRoutes.changeOrders}
        backLabel={t("finance.changeOrders.title")}
        badges={
          <>
            <FinanceStatusBadge
              code={data.status}
              namespace={FINANCE_NAMESPACES.changeOrderStatus}
            />
            {data.is_applied ? (
              <FinanceStatusBadge
                tone="success"
                withDot={false}
                label={t("finance.changeOrders.isApplied")}
              />
            ) : null}
          </>
        }
        meta={
          <>
            <span>
              {t("finance.changeOrders.changeType")}:{" "}
              {t(`${FINANCE_NAMESPACES.changeType}.${data.change_type}`)}
            </span>
            <span>
              {t("finance.changeOrders.effectiveDate")}: {dateText(data.effective_date)}
            </span>
            <span>
              {t("finance.changeOrders.appliedAt")}: {dateText(data.applied_at)}
            </span>
          </>
        }
        actions={
          <ChangeOrderActions
            order={data}
            onUpdated={(next) => order.setData(next)}
            onStale={setStaleError}
          />
        }
      />

      <section className="stack" style={{ gap: 6, ...panelStyle }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.common.field.reason")}</h2>
        <p style={{ margin: 0 }}>{data.reason}</p>
      </section>

      <ImpactSummary changeOrderId={changeOrderId} />

      <section className="stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.changeOrderLines.title")}</h2>
        {data.lines.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.changeOrderLines.emptyTitle")}
            hint={t("finance.changeOrderLines.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.changeOrderLines.title")}
            columns={lineColumns}
            rows={data.lines}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ gap: 10 }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.changeOrderImpacts.title")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("finance.changeOrderImpacts.immutable")}
          </p>
        </div>
        {data.impacts.length === 0 ? (
          <FinanceEmptyState
            compact
            title={t("finance.changeOrderImpacts.emptyTitle")}
            hint={t("finance.changeOrderImpacts.emptyHint")}
          />
        ) : (
          <FinanceTable
            caption={t("finance.changeOrderImpacts.title")}
            columns={impactColumns}
            rows={data.impacts}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <FinanceVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          order.reload();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

export default function FinanceChangeOrderDetailPage() {
  const params = useParams();
  const raw = params.changeOrderId;
  const changeOrderId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <FinanceGuard>
      <ChangeOrderDetailContent changeOrderId={changeOrderId} />
    </FinanceGuard>
  );
}
