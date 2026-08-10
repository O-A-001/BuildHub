"use client";

// `/finance/projects/[projectId]/budget/import` — воридоти сатрҳо.
//
// Се қадами ҳатмӣ: ФАЙЛ -> ХАРИТАИ СУТУНҲО -> ПЕШНАМОИШ, ва танҳо баъд
// `import-commit/`.
//
// *** ЧАРО ПЕШНАМОИШ ҲАТМИСТ ***
// `import-commit/` атомист: агар ақаллан як сатр хато дошта бошад, ҲЕҶ сатр
// сохта намешавад (422). Бе пешнамоиш корбар инро танҳо баъди клики «воридот»
// мефаҳмид ва намедонист, ки кадом сатр айбдор аст. `import-preview/` ҳамон
// таҳлилро БЕ навишт мегузаронад ва рӯйхати хатоҳоро бо рақами сатр медиҳад.
//
// Ҳеҷ рақам дар браузер таҳлил намешавад: файл ба сатрҳои МАТНӢ шикаста
// мешавад ва ҳамон матн ба сервер меравад.

import Link from "next/link";
import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { BudgetImportError, BudgetImportPreviewRow, BudgetImportReport } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  documentLabel,
  financeRoutes,
  isBudgetEditable,
} from "../constants";
import { useProjectBudgets } from "../hooks";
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
  controlStyle,
  financeColors,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
  type FinanceColumn,
} from "../shared";
import {
  BUDGET_IMPORT_COLUMNS,
  IGNORE_COLUMN,
  buildImportRows,
  hasCostCodeColumn,
  parseCsv,
  suggestMapping,
  type ColumnMapping,
  type ParsedCsv,
} from "./csv";

export interface BudgetImportViewProps {
  projectId: string;
}

export function BudgetImportView({ projectId }: BudgetImportViewProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const budgets = useProjectBudgets(projectId);
  const versions = budgets.data?.results ?? [];
  const [selectedId, setSelectedId] = useState("");
  const editableVersions = versions.filter((row) => isBudgetEditable(row.status));
  const budget = versions.find((row) => row.id === selectedId) ?? editableVersions[0] ?? null;

  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [report, setReport] = useState<BudgetImportReport | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);

  const canManage = hasPermission(FINANCE_PERMISSIONS.manageBudget);

  const onFile = useCallback(
    (file: File | null): void => {
      setReport(null);
      setFileError(null);
      if (file === null) {
        setParsed(null);
        setMapping({});
        return;
      }
      file
        .text()
        .then((text) => {
          const next = parseCsv(text);
          if (next.headers.length === 0 || next.rows.length === 0) {
            setParsed(null);
            setMapping({});
            setFileError(t("finance.budgets.importPreviewEmpty"));
            return;
          }
          setParsed(next);
          setMapping(suggestMapping(next.headers));
        })
        .catch(() => {
          setParsed(null);
          setMapping({});
          setFileError(t("finance.budgets.importParseError"));
        });
    },
    [t]
  );

  const runImport = useFinanceMutation(
    async (commit: boolean): Promise<BudgetImportReport> => {
      if (budget === null) throw new Error("budget is not loaded");
      if (parsed === null) throw new Error("file is not parsed");
      const body = { rows: buildImportRows(parsed, mapping) };
      const api = client.finance.budgets;
      return commit
        ? api.importCommit(budget.id, body, budget.row_version)
        : api.importPreview(budget.id, body, budget.row_version);
    },
    { onStale: (error) => setStaleError(error) }
  );

  const preview = useCallback(() => {
    void runImport.mutate(false).then((outcome) => {
      if (outcome.status === "success") setReport(outcome.data);
    });
  }, [runImport]);

  const commit = useCallback(() => {
    void runImport.mutate(true).then((outcome) => {
      if (outcome.status !== "success") return;
      setReport(outcome.data);
      // Пас аз навишт `row_version`-и сарлавҳа боло меравад — вагарна клики
      // такрорӣ 409 мегирифт.
      budgets.reload();
    });
  }, [budgets, runImport]);

  const previewColumns: ReadonlyArray<FinanceColumn<BudgetImportPreviewRow>> = [
    { key: "row", header: t("finance.budgets.importRow"), numeric: true, render: (row) => String(row.row) },
    { key: "cost_code", header: t("finance.common.field.costCode"), render: (row) => row.cost_code },
    {
      key: "description",
      header: t("finance.common.field.description"),
      hideOnMobile: true,
      render: (row) => (row.description === "" ? "—" : row.description),
    },
    {
      key: "quantity",
      header: t("finance.common.field.quantity"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.quantity} />,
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
  ];

  const errorColumns: ReadonlyArray<FinanceColumn<BudgetImportError>> = [
    { key: "row", header: t("finance.budgets.importRow"), numeric: true, render: (row) => String(row.row) },
    { key: "field", header: t("finance.common.field.name"), render: (row) => row.field },
    { key: "message", header: t("finance.common.field.description"), render: (row) => row.message },
  ];

  const mappingReady = parsed !== null && hasCostCodeColumn(mapping);
  const canCommit =
    mappingReady && report !== null && report.invalid_rows === 0 && report.valid_rows > 0;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.budgets.importTitle")}
        subtitle={t("finance.budgets.importHint")}
        backHref={financeRoutes.projectBudget(projectId)}
        backLabel={t("finance.common.projects.openBudget")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: t("finance.common.projects.title"), href: financeRoutes.projects },
          {
            label: t("finance.common.projects.openBudget"),
            href: financeRoutes.projectBudget(projectId),
          },
          { label: t("finance.budgets.importTitle") },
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
              <Link href={financeRoutes.project(projectId)} className="bhf-focusable">
                {t("finance.common.projects.title")}
              </Link>
            </>
          )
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
      ) : budget === null ? (
        <FinanceEmptyState
          title={t("finance.budgets.emptyTitle")}
          hint={t("finance.budgets.emptyHint")}
        />
      ) : !canManage ? (
        <FinanceErrorState
          variant="forbidden"
          requiredPermission={FINANCE_PERMISSIONS.manageBudget}
          message={t("finance.errors.permission_denied")}
        />
      ) : (
        <>
          <section className="stack" style={{ ...panelStyle, gap: 12 }}>
            <div className="bhf-grid-3">
              <FinanceField label={t("finance.common.field.version")} htmlFor="import-budget">
                {({ describedBy, invalid }) => (
                  <select
                    id="import-budget"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={budget.id}
                    onChange={(event) => setSelectedId(event.target.value)}
                  >
                    {editableVersions.map((row) => (
                      <option key={row.id} value={row.id}>
                        {`v${row.version} · ${t(`${FINANCE_NAMESPACES.budgetStatus}.${row.status}`)}`}
                      </option>
                    ))}
                  </select>
                )}
              </FinanceField>

              <FinanceField
                label={t("finance.budgets.importFile")}
                htmlFor="import-file"
                hint={t("finance.budgets.importFileHint")}
                error={fileError ?? undefined}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="import-file"
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    onChange={(event) => onFile(event.target.files?.[0] ?? null)}
                  />
                )}
              </FinanceField>
            </div>

            {parsed === null ? (
              <p className="muted" style={{ margin: 0 }}>
                {t("finance.budgets.importNoFile")}
              </p>
            ) : (
              <>
                <h2 style={{ margin: 0, fontSize: 15 }}>
                  {t("finance.budgets.importMappingTitle")}
                </h2>
                <p className="muted" style={{ margin: 0 }}>
                  {t("finance.budgets.importMappingHint")}
                </p>
                <div className="bhf-grid-3">
                  {parsed.headers.map((header, index) => (
                    <FinanceField
                      key={`${header}-${index}`}
                      label={`${t("finance.budgets.importColumn")}: ${header === "" ? index + 1 : header}`}
                      htmlFor={`import-map-${index}`}
                    >
                      {({ describedBy, invalid }) => (
                        <select
                          id={`import-map-${index}`}
                          style={controlStyle(invalid)}
                          aria-describedby={describedBy}
                          value={mapping[index] ?? IGNORE_COLUMN}
                          onChange={(event) =>
                            setMapping((previous) => ({
                              ...previous,
                              [index]: event.target.value as ColumnMapping[number],
                            }))
                          }
                        >
                          <option value={IGNORE_COLUMN}>
                            {t("finance.budgets.importIgnore")}
                          </option>
                          {BUDGET_IMPORT_COLUMNS.map((column) => (
                            <option key={column} value={column}>
                              {column}
                            </option>
                          ))}
                        </select>
                      )}
                    </FinanceField>
                  ))}
                </div>

                {mappingReady ? null : (
                  <p role="alert" style={{ margin: 0, color: financeColors.danger }}>
                    {`${t("finance.budgets.importTargetField")}: cost_code`}
                  </p>
                )}

                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="bhf-focusable"
                    disabled={!mappingReady || runImport.loading}
                    onClick={preview}
                  >
                    {t("finance.budgets.importPreview")}
                  </button>
                  <button
                    type="button"
                    className="bhf-focusable"
                    disabled={!canCommit || runImport.loading}
                    onClick={commit}
                    style={{
                      background: canCommit ? financeColors.accent : undefined,
                      borderColor: canCommit ? financeColors.accent : undefined,
                      color: canCommit ? "#fff" : undefined,
                      fontWeight: 600,
                    }}
                  >
                    {t("finance.budgets.importCommit")}
                  </button>
                </div>
              </>
            )}

            {runImport.error !== null && !errors.isStale(runImport.error) ? (
              <FinanceErrorState
                compact
                variant={errors.isBusinessRule(runImport.error) ? "businessRule" : "error"}
                message={errors.message(runImport.error)}
                requestId={errors.requestId(runImport.error)}
                requiredPermission={errors.requiredPermission(runImport.error)}
              />
            ) : null}
          </section>

          {report === null ? null : (
            <section className="stack" style={{ ...panelStyle, gap: 12 }}>
              <FinanceMetricGrid
                footnote={
                  report.committed
                    ? t("finance.budgets.importCommitted")
                    : t("finance.budgets.importNotCommitted")
                }
              >
                <FinanceMetric
                  label={t("finance.budgets.importTotalRows")}
                  value={String(report.total_rows)}
                />
                <FinanceMetric
                  label={t("finance.budgets.importValidRows")}
                  value={String(report.valid_rows)}
                />
                <FinanceMetric
                  label={t("finance.budgets.importInvalidRows")}
                  value={String(report.invalid_rows)}
                />
                <FinanceMetric
                  label={t("finance.budgets.importCreated")}
                  value={String(report.created)}
                />
              </FinanceMetricGrid>

              {report.errors.length > 0 ? (
                <>
                  <h2 style={{ margin: 0, fontSize: 15, color: financeColors.danger }}>
                    {t("finance.budgets.importErrorsTitle")}
                  </h2>
                  <FinanceTable
                    caption={t("finance.budgets.importErrorsTitle")}
                    columns={errorColumns}
                    rows={report.errors}
                    rowKey={(row) => `${row.row}-${row.field}`}
                  />
                </>
              ) : null}

              {report.preview.length > 0 ? (
                <FinanceTable
                  caption={t("finance.budgets.importPreview")}
                  columns={previewColumns}
                  rows={report.preview}
                  rowKey={(row) => String(row.row)}
                />
              ) : (
                <FinanceEmptyState
                  compact
                  title={t("finance.budgets.importPreviewEmpty")}
                  hint=""
                />
              )}
            </section>
          )}
        </>
      )}

      <FinanceVersionConflictDialog
        error={staleError}
        hasUnsavedChanges={parsed !== null}
        hint={t("finance.budgets.importHint")}
        onReload={() => {
          setStaleError(null);
          setReport(null);
          budgets.reload();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
