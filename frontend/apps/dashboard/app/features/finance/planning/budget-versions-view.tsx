"use client";

// `/finance/projects/[projectId]/budget/versions` — версияҳо ва муқоисаи ду версия.
//
// *** ЧАРО ФАРҚ ДАР БРАУЗЕР ҲИСОБ НАМЕШАВАД ***
// Backend барои БУҶЕТ endpoint-и `compare/` НАДОРАД (он танҳо дар смета ҳаст).
// Тарҳи `amount`-и ду версия дар JavaScript ҳисоби ПУЛӢ мебуд — маҳз ҳамон
// чизе, ки қоидаи модул манъ мекунад (Decimal-и сатрӣ, round-и сервер). Барои
// ҳамин ду сутун АЙНАН рақамҳои серверии ҳар версияро нишон медиҳанд ва
// «ҳолати сатр» (`added`/`removed`/`changed`/`same`) аз МУҚОИСАИ САТРӢ меояд,
// на аз тарҳ. Дар зери ҷадвал ин ошкоро навишта шудааст.

import Link from "next/link";
import { useMemo, useState } from "react";
import type { BudgetLine, ProjectBudget } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { FINANCE_NAMESPACES, dateText, documentLabel, financeRoutes } from "../constants";
import { useBudgetLinesOf, useCostCodeTree, useProjectBudgets } from "../hooks";
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceLoadingState,
  FinancePageHeader,
  FinanceStatusBadge,
  FinanceTable,
  MoneyDisplay,
  controlStyle,
  panelStyle,
  useFinanceError,
  type FinanceColumn,
} from "../shared";
import { costCodeLabels } from "./grouping";

export interface BudgetVersionsViewProps {
  projectId: string;
}

type CompareStatus = "added" | "removed" | "changed" | "same";

interface CompareRow {
  costCodeId: string;
  label: string;
  first: string | null;
  second: string | null;
  status: CompareStatus;
}

/**
 * Сатрҳои ду версияро аз рӯи коди хароҷот ҷуфт мекунад.
 *
 * Агар як код дар як версия чанд сатр дошта бошад, сатри АВВАЛ гирифта
 * намешавад ва қимат `null` мемонад: «чанд сатр» -ро бе ҷамъ нишон додан
 * ғайриимкон аст, ва ҷамъ маҳз ҳамон чизест, ки клиент намекунад.
 */
function buildComparison(
  first: readonly BudgetLine[],
  second: readonly BudgetLine[],
  labels: ReadonlyMap<string, string>
): CompareRow[] {
  const collect = (lines: readonly BudgetLine[]): Map<string, string | null> => {
    const map = new Map<string, string | null>();
    for (const line of lines) {
      if (map.has(line.cost_code)) map.set(line.cost_code, null);
      else map.set(line.cost_code, line.amount);
    }
    return map;
  };

  const left = collect(first);
  const right = collect(second);
  const codes = [...new Set([...left.keys(), ...right.keys()])];

  return codes.map((costCodeId) => {
    const a = left.has(costCodeId) ? (left.get(costCodeId) ?? null) : undefined;
    const b = right.has(costCodeId) ? (right.get(costCodeId) ?? null) : undefined;

    let status: CompareStatus;
    if (a === undefined) status = "added";
    else if (b === undefined) status = "removed";
    else status = a === b ? "same" : "changed";

    return {
      costCodeId,
      label: labels.get(costCodeId) ?? costCodeId,
      first: a ?? null,
      second: b ?? null,
      status,
    };
  });
}

export function BudgetVersionsView({ projectId }: BudgetVersionsViewProps) {
  const { t } = useLocale();
  const errors = useFinanceError();

  const budgets = useProjectBudgets(projectId);
  const tree = useCostCodeTree();
  const labels = useMemo(() => costCodeLabels(tree.data ?? []), [tree.data]);

  const versions = budgets.data?.results ?? [];
  const [firstId, setFirstId] = useState("");
  const [secondId, setSecondId] = useState("");

  const firstLines = useBudgetLinesOf(firstId);
  const secondLines = useBudgetLinesOf(secondId);

  const ready = firstId !== "" && secondId !== "" && firstId !== secondId;
  const compareRows = useMemo(
    () =>
      ready && firstLines.data !== null && secondLines.data !== null
        ? buildComparison(firstLines.data.results, secondLines.data.results, labels)
        : [],
    [firstLines.data, labels, ready, secondLines.data]
  );

  const versionColumns: ReadonlyArray<FinanceColumn<ProjectBudget>> = [
    {
      key: "version",
      header: t("finance.common.field.version"),
      render: (row) => `v${row.version}`,
    },
    {
      key: "number",
      header: t("finance.common.field.number"),
      render: (row) => documentLabel(row.number, row.id),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.budgetStatus} />
      ),
    },
    {
      key: "total",
      header: t("finance.budgets.totalBudget"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.total_budget} currency={row.currency} />,
    },
    {
      key: "grand_total",
      header: t("finance.budgets.grandTotal"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.grand_total} />,
    },
    {
      key: "approved_at",
      header: t("finance.common.field.approvedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.approved_at),
    },
  ];

  const compareColumns: ReadonlyArray<FinanceColumn<CompareRow>> = [
    { key: "code", header: t("finance.common.field.costCode"), render: (row) => row.label },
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
      render: (row) => <MoneyDisplay value={row.first} />,
    },
    {
      key: "second",
      header: t("finance.budgets.compareSecond"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.second} />,
    },
  ];

  const compareError = firstLines.error ?? secondLines.error;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.budgets.versionsTitle")}
        subtitle={t("finance.budgets.versionsHint")}
        backHref={financeRoutes.projectBudget(projectId)}
        backLabel={t("finance.common.projects.openBudget")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: t("finance.common.projects.title"), href: financeRoutes.projects },
          {
            label: t("finance.common.projects.openBudget"),
            href: financeRoutes.projectBudget(projectId),
          },
          { label: t("finance.budgets.versionsTitle") },
        ]}
        meta={
          <Link href={financeRoutes.project(projectId)} className="bhf-focusable">
            {t("finance.common.projects.title")}
          </Link>
        }
      />

      {budgets.error !== null && budgets.error !== undefined ? (
        <FinanceErrorState
          variant={errors.isForbidden(budgets.error) ? "forbidden" : "error"}
          message={errors.message(budgets.error)}
          requestId={errors.requestId(budgets.error)}
          requiredPermission={errors.requiredPermission(budgets.error)}
          onRetry={budgets.reload}
        />
      ) : budgets.loading && budgets.data === null ? (
        <FinanceLoadingState rows={4} />
      ) : versions.length === 0 ? (
        <FinanceEmptyState
          title={t("finance.budgets.emptyTitle")}
          hint={t("finance.budgets.emptyHint")}
        />
      ) : (
        <>
          <FinanceTable
            caption={t("finance.budgets.versionsTitle")}
            columns={versionColumns}
            rows={versions}
            rowKey={(row) => row.id}
          />

          <section className="stack" style={{ ...panelStyle, gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.budgets.compareTitle")}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {t("finance.budgets.compareHint")}
            </p>

            <div className="bhf-grid-3">
              <FinanceField
                label={t("finance.budgets.compareFirst")}
                htmlFor="budget-compare-first"
              >
                {({ describedBy, invalid }) => (
                  <select
                    id="budget-compare-first"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={firstId}
                    onChange={(event) => setFirstId(event.target.value)}
                  >
                    <option value="">{t("finance.common.notSet")}</option>
                    {versions.map((row) => (
                      <option key={row.id} value={row.id}>
                        {`v${row.version} · ${t(`${FINANCE_NAMESPACES.budgetStatus}.${row.status}`)}`}
                      </option>
                    ))}
                  </select>
                )}
              </FinanceField>

              <FinanceField
                label={t("finance.budgets.compareSecond")}
                htmlFor="budget-compare-second"
              >
                {({ describedBy, invalid }) => (
                  <select
                    id="budget-compare-second"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={secondId}
                    onChange={(event) => setSecondId(event.target.value)}
                  >
                    <option value="">{t("finance.common.notSet")}</option>
                    {versions.map((row) => (
                      <option key={row.id} value={row.id}>
                        {`v${row.version} · ${t(`${FINANCE_NAMESPACES.budgetStatus}.${row.status}`)}`}
                      </option>
                    ))}
                  </select>
                )}
              </FinanceField>
            </div>

            {!ready ? (
              <FinanceEmptyState compact title={t("finance.budgets.compareSelectTwo")} hint="" />
            ) : compareError !== null && compareError !== undefined ? (
              <FinanceErrorState
                compact
                message={errors.message(compareError)}
                requestId={errors.requestId(compareError)}
                onRetry={() => {
                  firstLines.reload();
                  secondLines.reload();
                }}
              />
            ) : firstLines.loading || secondLines.loading ? (
              <FinanceLoadingState rows={3} />
            ) : (
              <>
                <FinanceTable
                  caption={t("finance.budgets.compareTitle")}
                  columns={compareColumns}
                  rows={compareRows}
                  rowKey={(row) => row.costCodeId}
                />
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {t("finance.budgets.compareNoDelta")}
                </p>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
