"use client";

// `/finance/projects/[projectId]/budget` — сатрҳои буҷет.
//
// *** КАДОМ БУҶЕТ? ***
// Роҳ `budgetId` надорад, зеро корбар «буҷети лоиҳа»-ро мехоҳад, на ҳуҷҷати
// муайянро. Версияи ПЕШФАРЗ: `approved` (дар як лоиҳа маҳз ЯКтоаш зинда аст),
// вагарна навтарин. Дигар версияҳо аз ҳамон интихобкунанда дастрасанд — ҳамин
// тавр URL-и «буҷети лоиҳа» ҳамеша кор мекунад.
//
// *** ҶАМЪ ВА VARIANCE ***
// `total_budget`/`grand_total`/`current_total` аз САРЛАВҲАи сервер; сутунҳои
// variance (буҷет/факт/VAC) аз `analytics/project/` дар сатҳи КОДИ ХАРОҶОТ.
// Ин ҷо ҳеҷ ҷамъи браузерӣ нест — ҳангоми таҳрир танҳо пешнамоиши сатр дида
// мешавад ва манбаи ҳақиқат ҳамеша ҷавоби навбатии сервер аст.

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  BUDGET_LINE_SOURCES,
  type BudgetLine,
  type BudgetLineCreateBody,
  type BudgetLineUpdateBody,
  type FinanceCostCodeRow,
  type ProjectBudget,
} from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  budgetActionsFor,
  documentLabel,
  financeRoutes,
  isBudgetEditable,
  type BudgetAction,
} from "../constants";
import {
  flattenCostCodes,
  useBudgetLineList,
  useCostCategoryOptions,
  useCostCodeTree,
  useProjectAnalytics,
  useProjectBudgets,
} from "../hooks";
import {
  BudgetVarianceBadge,
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceLoadingState,
  FinanceMetric,
  FinanceMetricGrid,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  MoneyDisplay,
  MoneyInput,
  PercentDisplay,
  controlStyle,
  financeColors,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
  type FinanceColumn,
} from "../shared";
import { FinanceActionBar } from "./action-bar";
import { costCodeLabels, groupBudgetLines } from "./grouping";

export interface BudgetLinesViewProps {
  projectId: string;
}

/** Версияи «кории» лоиҳа: тасдиқшуда, вагарна навтарин. */
function pickActiveBudget(budgets: readonly ProjectBudget[]): ProjectBudget | null {
  return budgets.find((budget) => budget.status === "approved") ?? budgets[0] ?? null;
}

// --- диалоги сатр --------------------------------------------------------------

interface LineFormState {
  cost_code: string;
  category: string;
  description: string;
  quantity: string;
  unit: string;
  unit_rate: string;
  amount: string;
  contingency: string;
  notes: string;
}

const EMPTY_LINE: LineFormState = {
  cost_code: "",
  category: "",
  description: "",
  quantity: "",
  unit: "",
  unit_rate: "",
  amount: "",
  contingency: "",
  notes: "",
};

function lineToForm(line: BudgetLine): LineFormState {
  return {
    cost_code: line.cost_code,
    category: line.category ?? "",
    description: line.description,
    quantity: line.quantity ?? "",
    unit: line.unit,
    unit_rate: line.unit_rate ?? "",
    amount: line.amount,
    contingency: line.contingency,
    notes: line.notes,
  };
}

/** Майдони холӣ ба сервер НАМЕРАВАД — `""` барои Decimal хатои 400 медод. */
function optionalDecimal(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

function BudgetLineDialog({
  open,
  title,
  form,
  setForm,
  costCodes,
  categories,
  pending,
  error,
  fieldErrors,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  form: LineFormState;
  setForm: (patch: Partial<LineFormState>) => void;
  costCodes: ReadonlyArray<{ id: string; code: string; name: string; depth: number }>;
  categories: ReadonlyArray<{ id: string; code: string; name: string }>;
  pending: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();

  return (
    <FinanceDialog
      open={open}
      title={title}
      pending={pending}
      error={error}
      confirmLabel={t("finance.common.action.save")}
      confirmDisabled={form.cost_code === ""}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <FinanceField
        label={t("finance.common.field.costCode")}
        htmlFor="budget-line-cost-code"
        required
        error={fieldErrors.cost_code}
      >
        {({ describedBy, invalid }) => (
          <select
            id="budget-line-cost-code"
            style={controlStyle(invalid)}
            aria-describedby={describedBy}
            value={form.cost_code}
            onChange={(event) => setForm({ cost_code: event.target.value })}
          >
            <option value="">{t("finance.common.notSet")}</option>
            {costCodes.map((code) => (
              <option key={code.id} value={code.id}>
                {`${"— ".repeat(code.depth)}${code.code} ${code.name}`}
              </option>
            ))}
          </select>
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.field.costCategory")}
        htmlFor="budget-line-category"
        error={fieldErrors.category}
      >
        {({ describedBy, invalid }) => (
          <select
            id="budget-line-category"
            style={controlStyle(invalid)}
            aria-describedby={describedBy}
            value={form.category}
            onChange={(event) => setForm({ category: event.target.value })}
          >
            <option value="">{t("finance.common.notSet")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {`${category.code} ${category.name}`}
              </option>
            ))}
          </select>
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.field.description")}
        htmlFor="budget-line-description"
        error={fieldErrors.description}
      >
        {({ describedBy, invalid }) => (
          <input
            id="budget-line-description"
            type="text"
            style={controlStyle(invalid)}
            aria-describedby={describedBy}
            value={form.description}
            onChange={(event) => setForm({ description: event.target.value })}
          />
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.field.quantity")}
        htmlFor="budget-line-quantity"
        hint={t("finance.budgetLines.calculatedHint")}
        error={fieldErrors.quantity}
      >
        {({ describedBy, invalid }) => (
          <MoneyInput
            id="budget-line-quantity"
            value={form.quantity}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => setForm({ quantity: value })}
          />
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.field.unit")}
        htmlFor="budget-line-unit"
        error={fieldErrors.unit}
      >
        {({ describedBy, invalid }) => (
          <input
            id="budget-line-unit"
            type="text"
            style={controlStyle(invalid)}
            aria-describedby={describedBy}
            value={form.unit}
            onChange={(event) => setForm({ unit: event.target.value })}
          />
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.field.unitRate")}
        htmlFor="budget-line-unit-rate"
        error={fieldErrors.unit_rate}
      >
        {({ describedBy, invalid }) => (
          <MoneyInput
            id="budget-line-unit-rate"
            value={form.unit_rate}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => setForm({ unit_rate: value })}
          />
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.field.amount")}
        htmlFor="budget-line-amount"
        hint={t("finance.budgetLines.lumpSumHint")}
        error={fieldErrors.amount}
      >
        {({ describedBy, invalid }) => (
          <MoneyInput
            id="budget-line-amount"
            value={form.amount}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => setForm({ amount: value })}
          />
        )}
      </FinanceField>

      <FinanceField
        label={t("finance.common.term.contingency")}
        htmlFor="budget-line-contingency"
        hint={t("finance.common.term.contingencyHint")}
        error={fieldErrors.contingency}
      >
        {({ describedBy, invalid }) => (
          <MoneyInput
            id="budget-line-contingency"
            value={form.contingency}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => setForm({ contingency: value })}
          />
        )}
      </FinanceField>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.budgetLines.serverTotalHint")}
      </p>
    </FinanceDialog>
  );
}

// --- саҳифа ---------------------------------------------------------------------

export function BudgetLinesView({ projectId }: BudgetLinesViewProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const budgets = useProjectBudgets(projectId);
  const analytics = useProjectAnalytics(projectId);
  const tree = useCostCodeTree();
  const categories = useCostCategoryOptions();

  const [selectedId, setSelectedId] = useState("");
  const all = budgets.data?.results ?? [];
  const active = pickActiveBudget(all);
  const budget = all.find((row) => row.id === selectedId) ?? active;
  const budgetId = budget?.id ?? "";

  const lines = useBudgetLineList(budgetId);

  const [groupByCostCode, setGroupByCostCode] = useState(true);
  const [editing, setEditing] = useState<BudgetLine | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<BudgetLine | null>(null);
  const [form, setFormState] = useState<LineFormState>(EMPTY_LINE);
  const [staleError, setStaleError] = useState<unknown>(null);

  const setForm = useCallback((patch: Partial<LineFormState>) => {
    setFormState((previous) => ({ ...previous, ...patch }));
  }, []);

  const flatCodes = useMemo(() => flattenCostCodes(tree.data ?? []), [tree.data]);
  const labels = useMemo(() => costCodeLabels(tree.data ?? []), [tree.data]);
  const categoryOptions = categories.data?.results ?? [];

  const varianceByCode = useMemo(() => {
    const map = new Map<string, FinanceCostCodeRow>();
    for (const row of analytics.data?.cost_codes ?? []) map.set(row.cost_code_id, row);
    return map;
  }, [analytics.data]);

  const canManage = hasPermission(FINANCE_PERMISSIONS.manageBudget);
  const editable = budget !== null && isBudgetEditable(budget.status);

  const afterWrite = useCallback(() => {
    lines.reload();
    budgets.reload();
    analytics.reload();
  }, [analytics, budgets, lines]);

  // --- mutation-ҳо -------------------------------------------------------------

  const saveLine = useFinanceMutation(
    async (): Promise<BudgetLine> => {
      if (budget === null) throw new Error("budget is not loaded");
      if (editing !== null) {
        const body: BudgetLineUpdateBody = {
          cost_code: form.cost_code,
          category: form.category === "" ? null : form.category,
          description: form.description,
          quantity: optionalDecimal(form.quantity),
          unit: form.unit,
          unit_rate: optionalDecimal(form.unit_rate),
          amount: optionalDecimal(form.amount),
          notes: form.notes,
        };
        const contingency = optionalDecimal(form.contingency);
        if (contingency !== null) body.contingency = contingency;
        return client.finance.budgetLines.update(editing.id, body, editing.row_version);
      }
      const body: BudgetLineCreateBody = {
        budget: budget.id,
        cost_code: form.cost_code,
        category: form.category === "" ? null : form.category,
        description: form.description,
        quantity: optionalDecimal(form.quantity),
        unit: form.unit,
        unit_rate: optionalDecimal(form.unit_rate),
        amount: optionalDecimal(form.amount),
        notes: form.notes,
      };
      const contingency = optionalDecimal(form.contingency);
      if (contingency !== null) body.contingency = contingency;
      return client.finance.budgetLines.create(body);
    },
    { onStale: (error) => setStaleError(error) }
  );

  const deleteLine = useFinanceMutation(
    async (line: BudgetLine): Promise<void> =>
      client.finance.budgetLines.remove(line.id, line.row_version),
    { onStale: (error) => setStaleError(error) }
  );

  const transition = useFinanceMutation(
    async (action: BudgetAction, reason: string): Promise<ProjectBudget> => {
      if (budget === null) throw new Error("budget is not loaded");
      const version = budget.row_version;
      const api = client.finance.budgets;
      switch (action) {
        case "submit":
          return api.submit(budget.id, {}, version);
        case "approve":
          return api.approve(budget.id, {}, version);
        case "reject":
          return api.reject(budget.id, { reason }, version);
        case "cancel":
          return api.cancel(budget.id, { reason }, version);
        case "createRevision":
          return api.createRevision(budget.id, { reason }, version);
      }
    },
    { onStale: (error) => setStaleError(error) }
  );

  const onTransition = useCallback(
    async (action: BudgetAction, reason: string): Promise<boolean> => {
      const outcome = await transition.mutate(action, reason);
      if (outcome.status === "success") {
        // Ревизия ҳуҷҷати НАВ месозад — фавран ба ҳамон версия мегузарем.
        if (action === "createRevision") setSelectedId(outcome.data.id);
        afterWrite();
        return true;
      }
      // 409 `stale_version`: масъулият ба диалоги ихтилофи версия мегузарад,
      // бинобар ин диалоги гузариш пӯшида мешавад — вагарна ду диалог рӯи ҳам
      // меистоданд ва корбар намедонист, ки кадомашро ҷавоб диҳад.
      if (outcome.status === "error" && errors.isStale(outcome.error)) return true;
      return false;
    },
    [afterWrite, errors, transition]
  );

  const closeLineDialog = useCallback(() => {
    setCreating(false);
    setEditing(null);
    setFormState(EMPTY_LINE);
    saveLine.reset();
  }, [saveLine]);

  const confirmLine = useCallback(() => {
    void saveLine.mutate().then((outcome) => {
      if (outcome.status !== "success") return;
      closeLineDialog();
      afterWrite();
    });
  }, [afterWrite, closeLineDialog, saveLine]);

  const confirmDelete = useCallback(() => {
    if (removing === null) return;
    void deleteLine.mutate(removing).then((outcome) => {
      if (outcome.status !== "success") return;
      setRemoving(null);
      afterWrite();
    });
  }, [afterWrite, deleteLine, removing]);

  // --- сутунҳо -------------------------------------------------------------------

  const columns: ReadonlyArray<FinanceColumn<BudgetLine>> = [
    {
      key: "cost_code",
      header: t("finance.common.field.costCode"),
      render: (row) => labels.get(row.cost_code) ?? row.cost_code,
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
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.quantity} fallback={t("finance.budgetLines.lumpSum")} />,
    },
    {
      key: "unit_rate",
      header: t("finance.common.field.unitRate"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.unit_rate} />,
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.amount} />,
    },
    {
      key: "contingency",
      header: t("finance.common.term.contingency"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.contingency} />,
    },
    {
      key: "source",
      header: t("finance.budgetLines.source"),
      hideOnMobile: true,
      render: (row) => (
        <FinanceStatusBadge
          code={row.source}
          namespace={FINANCE_NAMESPACES.budgetLineSource}
          withDot={false}
          tone="muted"
        />
      ),
    },
    {
      key: "actions",
      header: t("finance.common.field.actions"),
      render: (row) =>
        !canManage || !editable ? (
          "—"
        ) : (
          <span className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              onClick={() => {
                setEditing(row);
                setFormState(lineToForm(row));
              }}
            >
              {t("finance.common.action.edit")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              style={{ color: financeColors.danger }}
              onClick={() => setRemoving(row)}
            >
              {t("finance.common.action.delete")}
            </button>
          </span>
        ),
    },
  ];

  // --- ҳолатҳои саросарӣ -----------------------------------------------------------

  if (budgets.error !== null && budgets.error !== undefined) {
    return (
      <FinanceErrorState
        variant={errors.isForbidden(budgets.error) ? "forbidden" : "error"}
        message={errors.message(budgets.error)}
        requestId={errors.requestId(budgets.error)}
        requiredPermission={errors.requiredPermission(budgets.error)}
        onRetry={budgets.reload}
      />
    );
  }

  if (budgets.loading && budgets.data === null) {
    return <FinanceLoadingState rows={5} variant="panel" />;
  }

  const header = (
    <FinancePageHeader
      title={t("finance.budgetLines.title")}
      subtitle={budget === null ? t("finance.budgets.emptyHint") : budget.name}
      backHref={financeRoutes.project(projectId)}
      backLabel={t("finance.common.projects.title")}
      breadcrumbs={[
        { label: t("finance.common.moduleName"), href: financeRoutes.projects },
        { label: t("finance.common.projects.title"), href: financeRoutes.projects },
        { label: t("finance.common.projects.openBudget") },
      ]}
      badges={
        budget === null ? null : (
          <FinanceStatusBadge code={budget.status} namespace={FINANCE_NAMESPACES.budgetStatus} />
        )
      }
      meta={
        budget === null ? null : (
          <>
            <span>{`${t("finance.common.field.number")}: ${documentLabel(budget.number, budget.id)}`}</span>
            <span>{`${t("finance.common.field.version")}: ${budget.version}`}</span>
            <Link
              href={financeRoutes.projectBudgetVersions(projectId)}
              className="bhf-focusable"
            >
              {t("finance.common.projects.openVersions")}
            </Link>
            <Link href={financeRoutes.projectBudgetImport(projectId)} className="bhf-focusable">
              {t("finance.common.projects.openImport")}
            </Link>
          </>
        )
      }
      actions={
        budget === null ? null : (
          <FinanceActionBar
            actions={budgetActionsFor(budget.status, hasPermission)}
            onRun={onTransition}
            pending={transition.loading}
            error={transition.error === null ? null : errors.message(transition.error)}
            requestId={transition.error === null ? null : errors.requestId(transition.error)}
            hintFor={(action) =>
              action === "approve"
                ? t("finance.budgets.approveHint")
                : action === "createRevision"
                  ? t("finance.budgets.revisionHint")
                  : undefined
            }
            extra={
              canManage && editable ? (
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="primary"
                  onClick={() => {
                    setFormState(EMPTY_LINE);
                    setCreating(true);
                  }}
                >
                  <IconAdd size={16} />
                  {t("finance.budgetLines.createTitle")}
                </button>
              ) : null
            }
          />
        )
      }
    />
  );

  if (budget === null) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        {header}
        <FinanceEmptyState
          title={t("finance.budgets.emptyTitle")}
          hint={t("finance.budgets.emptyHint")}
        />
      </div>
    );
  }

  const groups = groupBudgetLines(lines.items, labels);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {header}

      <FinanceMetricGrid footnote={t("finance.budgetLines.serverTotalHint")}>
        <FinanceMetric
          label={t("finance.budgets.totalBudget")}
          value={<MoneyDisplay bold value={budget.total_budget} currency={budget.currency} />}
        />
        <FinanceMetric
          label={t("finance.common.term.contingency")}
          hint={t("finance.common.term.contingencyHint")}
          value={<MoneyDisplay bold value={budget.contingency} />}
        />
        <FinanceMetric
          label={t("finance.budgets.grandTotal")}
          value={<MoneyDisplay bold value={budget.grand_total} />}
        />
        <FinanceMetric
          label={t("finance.budgets.approvedChanges")}
          value={<MoneyDisplay bold signedTone value={budget.approved_changes_total} />}
        />
        <FinanceMetric
          label={t("finance.common.term.currentBudget")}
          hint={t("finance.common.term.currentBudgetHint")}
          value={<MoneyDisplay bold value={budget.current_total} />}
        />
      </FinanceMetricGrid>

      <FinanceFilters
        activeCount={lines.activeFilterCount}
        onClear={lines.clearFilters}
        toolbar={
          <>
            <FinanceField
              label={t("finance.common.search")}
              htmlFor="budget-line-search"
              style={{ flex: "1 1 200px" }}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="budget-line-search"
                  type="search"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={lines.filters.search}
                  onChange={(event) => lines.setFilters({ search: event.target.value })}
                />
              )}
            </FinanceField>
            <FinanceField label={t("finance.common.field.version")} htmlFor="budget-version">
              {({ describedBy, invalid }) => (
                <select
                  id="budget-version"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={budget.id}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {all.map((row) => (
                    <option key={row.id} value={row.id}>
                      {`v${row.version} · ${t(`${FINANCE_NAMESPACES.budgetStatus}.${row.status}`)}`}
                    </option>
                  ))}
                </select>
              )}
            </FinanceField>
            <FinanceField label={t("finance.budgetLines.groupTitle")} htmlFor="budget-line-group">
              {({ describedBy }) => (
                <input
                  id="budget-line-group"
                  type="checkbox"
                  aria-describedby={describedBy}
                  checked={groupByCostCode}
                  onChange={(event) => setGroupByCostCode(event.target.checked)}
                />
              )}
            </FinanceField>
          </>
        }
      >
        <FinanceField label={t("finance.common.field.costCode")} htmlFor="budget-line-filter-code">
          {({ describedBy, invalid }) => (
            <select
              id="budget-line-filter-code"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={lines.filters.cost_code}
              onChange={(event) => lines.setFilters({ cost_code: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {flatCodes.map((code) => (
                <option key={code.id} value={code.id}>
                  {`${code.code} ${code.name}`}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField
          label={t("finance.common.field.costCategory")}
          htmlFor="budget-line-filter-category"
        >
          {({ describedBy, invalid }) => (
            <select
              id="budget-line-filter-category"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={lines.filters.category}
              onChange={(event) => lines.setFilters({ category: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {`${category.code} ${category.name}`}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.budgetLines.source")} htmlFor="budget-line-filter-source">
          {({ describedBy, invalid }) => (
            <select
              id="budget-line-filter-source"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={lines.filters.source}
              onChange={(event) => lines.setFilters({ source: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {BUDGET_LINE_SOURCES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.budgetLineSource}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>
      </FinanceFilters>

      {lines.error !== null && lines.error !== undefined ? (
        <FinanceErrorState
          variant={errors.isBusinessRule(lines.error) ? "businessRule" : "error"}
          message={errors.message(lines.error)}
          requestId={errors.requestId(lines.error)}
          requiredPermission={errors.requiredPermission(lines.error)}
          onRetry={lines.reload}
        />
      ) : !lines.loading && lines.items.length === 0 ? (
        <FinanceEmptyState
          variant={lines.hasActiveFilters ? "noResults" : "empty"}
          title={
            lines.hasActiveFilters
              ? t("finance.common.noResults")
              : t("finance.budgetLines.emptyTitle")
          }
          hint={
            lines.hasActiveFilters
              ? t("finance.common.noResultsHint")
              : t("finance.budgetLines.emptyHint")
          }
        />
      ) : groupByCostCode && lines.items.length > 0 ? (
        // Ҳангоми боркунӣ рӯйхати гурӯҳҳо ҳанӯз холист — дар он лаҳза ҷадвали
        // ҳамвор бо скелет нишон дода мешавад, вагарна саҳифа «холӣ» менамуд.
        <div className="stack" style={{ gap: 16 }}>
          {groups.map((group) => {
            const variance = varianceByCode.get(group.costCodeId) ?? null;
            return (
              <section key={group.costCodeId} className="stack" style={{ ...panelStyle, gap: 8 }}>
                <div
                  className="row"
                  style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}
                >
                  <h2 style={{ margin: 0, fontSize: 15 }}>
                    {group.label === "" ? group.costCodeId : group.label}
                  </h2>
                  <span className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {`${t("finance.budgetLines.groupLines")}: ${group.lines.length}`}
                    </span>
                    {variance === null ? null : (
                      <>
                        <span style={{ fontSize: 12 }}>
                          {`${t("finance.budgetLines.variancePlan")}: `}
                          <MoneyDisplay value={variance.budget} />
                        </span>
                        <span style={{ fontSize: 12 }}>
                          {`${t("finance.budgetLines.varianceActual")}: `}
                          <MoneyDisplay value={variance.actual} />
                        </span>
                        <BudgetVarianceBadge
                          vac={variance.vac}
                          percent={variance.variance_percent}
                        />
                      </>
                    )}
                  </span>
                </div>
                <FinanceTable
                  caption={`${t("finance.budgetLines.title")} · ${group.label}`}
                  columns={columns}
                  rows={group.lines}
                  rowKey={(row) => row.id}
                  loading={lines.loading}
                />
              </section>
            );
          })}
        </div>
      ) : (
        <FinanceTable
          caption={t("finance.budgetLines.title")}
          columns={columns}
          rows={lines.items}
          rowKey={(row) => row.id}
          loading={lines.loading}
        />
      )}

      <FinancePagination
        page={lines.page}
        pageCount={lines.pageCount}
        count={lines.count}
        pageSize={lines.pageSize}
        onPage={lines.setPage}
        disabled={lines.loading}
      />

      {analytics.error !== null && analytics.error !== undefined ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {errors.message(analytics.error)}
        </p>
      ) : null}

      <BudgetLineDialog
        open={creating || editing !== null}
        title={
          editing === null
            ? t("finance.budgetLines.createTitle")
            : t("finance.budgetLines.editTitle")
        }
        form={form}
        setForm={setForm}
        costCodes={flatCodes}
        categories={categoryOptions}
        pending={saveLine.loading}
        error={
          saveLine.error === null || errors.isStale(saveLine.error)
            ? null
            : errors.message(saveLine.error)
        }
        fieldErrors={errors.fieldErrors(saveLine.error)}
        onConfirm={confirmLine}
        onCancel={closeLineDialog}
      />

      <FinanceDialog
        open={removing !== null}
        danger
        title={t("finance.common.action.delete")}
        message={removing === null ? "" : (labels.get(removing.cost_code) ?? removing.cost_code)}
        pending={deleteLine.loading}
        error={
          deleteLine.error === null || errors.isStale(deleteLine.error)
            ? null
            : errors.message(deleteLine.error)
        }
        confirmLabel={t("finance.common.action.delete")}
        onConfirm={confirmDelete}
        onCancel={() => {
          setRemoving(null);
          deleteLine.reset();
        }}
      />

      <FinanceVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          afterWrite();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
