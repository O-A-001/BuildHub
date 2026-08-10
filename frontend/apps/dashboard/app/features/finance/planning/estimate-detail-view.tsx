"use client";

// Тафсилоти смета/BOQ: сарлавҳа, бахшҳо ва сатрҳо, ҷамъи СЕРВЕР, гузаришҳои
// ҳолат, муқоисаи ду версия ва «сохтани буҷети draft».
//
// *** ҶАМЪ ***
// `estimate.total` ва `item.amount` ҳарду ҳисоби серверанд
// (`services_estimate.item_amount` = миқдор × (1 + ҳадаррав) × нарх). Ин ҷо
// ҳеҷ сатр ҷамъ намешавад ва ҳеҷ формула такрор намеёбад.
//
// *** «БУҶЕТИ DRAFT» ҲУҶҶАТИ ДИГАР МЕСОЗАД ***
// Ҷавоби `create-budget-draft/` `ProjectBudget` аст, на смета. Барои ҳамин
// баъди муваффақият саҳифа ба буҷети ҳамон лоиҳа МЕГУЗАРАД — навсозии смета
// корбарро дар ҷои кӯҳна мемонд ва натиҷа ноаён мешуд.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  Estimate,
  EstimateItem,
  EstimateKind,
  EstimateCompareRow,
  ProjectBudget,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  documentLabel,
  estimateActionsFor,
  financeRoutes,
  type EstimateAction,
} from "../constants";
import { useEstimate, useEstimateComparison, useEstimateVersionOptions } from "../hooks";
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceLoadingState,
  FinanceMetric,
  FinanceMetricGrid,
  FinancePageHeader,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  MoneyDisplay,
  PercentDisplay,
  controlStyle,
  financeColors,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
  type FinanceColumn,
} from "../shared";
import { FinanceActionBar } from "./action-bar";

export interface EstimateDetailViewProps {
  kind: EstimateKind;
  estimateId: string;
}

// --- бахшҳо ва сатрҳо ---------------------------------------------------------

function ItemsPanel({ estimate }: { estimate: Estimate }) {
  const { t } = useLocale();

  const sectionNames = useMemo(
    () => new Map(estimate.sections.map((section) => [section.id, section.name])),
    [estimate.sections]
  );

  const columns: ReadonlyArray<FinanceColumn<EstimateItem>> = [
    {
      key: "section",
      header: t("finance.estimateItems.section"),
      hideOnMobile: true,
      render: (row) => (row.section === null ? "—" : (sectionNames.get(row.section) ?? "—")),
    },
    {
      key: "description",
      header: t("finance.common.field.description"),
      render: (row) => (row.description === "" ? "—" : row.description),
    },
    {
      key: "quantity",
      header: t("finance.common.field.quantity"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.quantity} />,
    },
    {
      key: "uom",
      header: t("finance.estimateItems.uom"),
      hideOnMobile: true,
      render: (row) => (row.uom === "" ? "—" : row.uom),
    },
    {
      key: "unit_rate",
      header: t("finance.common.field.unitRate"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.unit_rate} />,
    },
    {
      key: "waste",
      header: t("finance.estimateItems.waste"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <PercentDisplay value={row.waste_percentage} />,
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.amount} currency={estimate.currency} />,
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.estimates.sectionsAndItems")}</h2>
        <span className="muted" style={{ fontSize: 12 }}>
          {t("finance.estimateSections.noOwnTotal")}
        </span>
      </div>

      {estimate.items.length === 0 ? (
        <FinanceEmptyState
          compact
          title={t("finance.estimateItems.emptyTitle")}
          hint={t("finance.estimateItems.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.estimateItems.title")}
          columns={columns}
          rows={estimate.items}
          rowKey={(row) => row.id}
          footer={
            <tr>
              <th scope="row" colSpan={columns.length - 1} style={{ padding: "10px 12px" }}>
                {t("finance.estimates.total")}
              </th>
              <td style={{ padding: "10px 12px", textAlign: "right" }}>
                <MoneyDisplay bold value={estimate.total} currency={estimate.currency} />
              </td>
            </tr>
          }
        />
      )}
    </section>
  );
}

// --- муқоисаи ду версия --------------------------------------------------------

function ComparePanel({ estimate, kind }: { estimate: Estimate; kind: EstimateKind }) {
  const { t } = useLocale();
  const errors = useFinanceError();
  const [otherId, setOtherId] = useState("");

  const options = useEstimateVersionOptions(estimate.project, kind);
  const comparison = useEstimateComparison(estimate.id, otherId);

  const others = (options.data?.results ?? []).filter((row) => row.id !== estimate.id);

  const columns: ReadonlyArray<FinanceColumn<EstimateCompareRow>> = [
    { key: "cost_code", header: t("finance.common.field.costCode"), render: (row) => row.cost_code },
    { key: "name", header: t("finance.common.field.name"), hideOnMobile: true, render: (row) => row.name },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.compareRowStatus} />
      ),
    },
    {
      key: "first",
      header: t("finance.budgets.compareFirst"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.amount.first} />,
    },
    {
      key: "second",
      header: t("finance.budgets.compareSecond"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.amount.second} />,
    },
    {
      key: "delta",
      header: t("finance.estimates.compareTotalDelta"),
      numeric: true,
      render: (row) => <MoneyDisplay signedTone value={row.amount.delta} />,
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.estimates.compareTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>
        {t("finance.estimates.compareHint")}
      </p>

      <FinanceField label={t("finance.estimates.compareSelect")} htmlFor="estimate-compare-other">
        {({ describedBy, invalid }) => (
          <select
            id="estimate-compare-other"
            style={controlStyle(invalid)}
            aria-describedby={describedBy}
            value={otherId}
            onChange={(event) => setOtherId(event.target.value)}
          >
            <option value="">{t("finance.common.notSet")}</option>
            {others.map((row) => (
              <option key={row.id} value={row.id}>
                {`${documentLabel(row.number, row.id)} · v${row.version}`}
              </option>
            ))}
          </select>
        )}
      </FinanceField>

      {otherId === "" ? (
        <FinanceEmptyState compact title={t("finance.budgets.compareSelectTwo")} hint="" />
      ) : comparison.error !== null && comparison.error !== undefined ? (
        <FinanceErrorState
          compact
          variant={errors.isBusinessRule(comparison.error) ? "businessRule" : "error"}
          message={errors.message(comparison.error)}
          requestId={errors.requestId(comparison.error)}
          onRetry={comparison.reload}
        />
      ) : comparison.loading ? (
        <FinanceLoadingState rows={3} />
      ) : comparison.data === null ? null : (
        <>
          <div className="row" style={{ gap: 16, flexWrap: "wrap" }}>
            <span>
              {`${t("finance.estimates.compareTotalDelta")}: `}
              <MoneyDisplay bold signedTone value={comparison.data.total_delta} />
            </span>
          </div>
          <FinanceTable
            caption={t("finance.estimates.compareTitle")}
            columns={columns}
            rows={comparison.data.rows}
            rowKey={(row) => row.cost_code_id}
          />
        </>
      )}
    </section>
  );
}

// --- саҳифаи тафсилот ----------------------------------------------------------

export function EstimateDetailView({ kind, estimateId }: EstimateDetailViewProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const query = useEstimate(estimateId);
  const estimate = query.data;

  const [staleError, setStaleError] = useState<unknown>(null);

  const run = useCallback(
    async (action: EstimateAction, reason: string): Promise<Estimate | ProjectBudget> => {
      if (estimate === null) throw new Error("estimate is not loaded");
      const version = estimate.row_version;
      const api = client.finance.estimates;
      switch (action) {
        case "submit":
          return api.submit(estimate.id, {}, version);
        case "approve":
          return api.approve(estimate.id, {}, version);
        case "reject":
          return api.reject(estimate.id, { reason }, version);
        case "cancel":
          return api.cancel(estimate.id, { reason }, version);
        case "createBudgetDraft":
          return api.createBudgetDraft(estimate.id, {}, version);
      }
    },
    [client, estimate]
  );

  const mutation = useFinanceMutation(run, {
    onStale: (error) => setStaleError(error),
  });

  const onRun = useCallback(
    async (action: EstimateAction, reason: string): Promise<boolean> => {
      const outcome = await mutation.mutate(action, reason);
      if (outcome.status === "success") {
        if (action === "createBudgetDraft") {
          // Ҷавоб БУҶЕТ аст — ба ҳуҷҷати нав мегузарем.
          const budget = outcome.data as ProjectBudget;
          router.push(financeRoutes.projectBudget(budget.project));
          return true;
        }
        query.reload();
        return true;
      }
      // 409 — диалоги ихтилофи версия ҷавобгар аст (ниг. `budget-lines-view`).
      if (outcome.status === "error" && errors.isStale(outcome.error)) return true;
      return false;
    },
    [errors, mutation, query, router]
  );

  const isBoq = kind === "boq";
  const listTitle = isBoq ? t("finance.estimates.boqTitle") : t("finance.estimates.title");
  const listRoute = isBoq ? financeRoutes.boq : financeRoutes.estimates;

  if (query.loading && estimate === null) return <FinanceLoadingState rows={5} variant="panel" />;

  if (query.error !== null && query.error !== undefined) {
    const notFound = errors.isNotFound(query.error);
    const forbidden = errors.isForbidden(query.error);
    return (
      <FinanceErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={notFound || forbidden ? undefined : query.reload}
        action={
          <Link href={listRoute} className="bhf-focusable">
            {listTitle}
          </Link>
        }
      />
    );
  }

  if (estimate === null) return null;

  const actions = estimateActionsFor(estimate.status, hasPermission);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={documentLabel(estimate.number, estimate.id)}
        subtitle={estimate.name}
        backHref={listRoute}
        backLabel={listTitle}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: listTitle, href: listRoute },
          { label: documentLabel(estimate.number, estimate.id) },
        ]}
        badges={
          <>
            <FinanceStatusBadge
              code={estimate.status}
              namespace={FINANCE_NAMESPACES.estimateStatus}
            />
            <FinanceStatusBadge
              code={estimate.kind}
              namespace={FINANCE_NAMESPACES.estimateKind}
              tone="info"
              withDot={false}
            />
          </>
        }
        meta={
          <>
            <span>{`${t("finance.common.field.version")}: ${estimate.version}`}</span>
            <Link href={financeRoutes.project(estimate.project)} className="bhf-focusable">
              {t("finance.common.field.project")}
            </Link>
          </>
        }
        actions={
          <FinanceActionBar
            actions={actions}
            onRun={onRun}
            pending={mutation.loading}
            error={mutation.error === null ? null : errors.message(mutation.error)}
            requestId={mutation.error === null ? null : errors.requestId(mutation.error)}
            hintFor={(action) =>
              action === "createBudgetDraft" ? t("finance.estimates.budgetDraftHint") : undefined
            }
          />
        }
      />

      {mutation.error !== null && !errors.isStale(mutation.error) ? (
        <FinanceErrorState
          compact
          variant={errors.isBusinessRule(mutation.error) ? "businessRule" : "error"}
          message={errors.message(mutation.error)}
          requestId={errors.requestId(mutation.error)}
          requiredPermission={errors.requiredPermission(mutation.error)}
        />
      ) : null}

      <FinanceMetricGrid footnote={t("finance.common.serverCalculated")}>
        <FinanceMetric
          label={t("finance.estimates.total")}
          value={<MoneyDisplay bold value={estimate.total} currency={estimate.currency} />}
        />
        <FinanceMetric
          label={t("finance.common.field.version")}
          value={String(estimate.version)}
          hint={estimate.superseded_by === null ? undefined : t("finance.budgets.supersededBy")}
        />
        <FinanceMetric
          label={t("finance.common.field.currency")}
          value={estimate.currency}
        />
      </FinanceMetricGrid>

      {estimate.notes === "" ? null : (
        <p style={{ margin: 0, color: financeColors.textMuted }}>{estimate.notes}</p>
      )}

      <ItemsPanel estimate={estimate} />

      <ComparePanel estimate={estimate} kind={kind} />

      <FinanceVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          query.reload();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
