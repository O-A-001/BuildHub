"use client";

// `/finance/projects/[projectId]` — саҳифаи молиявии ЯК лоиҳа.
//
// Манбаъ: `GET finance/analytics/project/?project=<id>`. Он сатри лоиҳа
// (ҳамаи ченакҳо + `at_risk`) ва буриши кодҳои хароҷотро медиҳад.
//
// *** ЧОР ЧЕНАК, ЯК КОРТ БАРОИ ҲАР КАДОМ ***
// `committed` (ваъда), `accrual` (қарзи эҳтимолӣ), `actual` (ҳисобномаи
// тасдиқшуда) ва `paid` (пули рафта) ҲЕҶ ГОҲ ҷамъ намешаванд — ҳамон хариди
// 10 000 дар ҳар чор дида мешавад. Барои ҳамин дар зери шабака эзоҳи ошкоро
// меистад ва «ҷамъи умумӣ» вуҷуд надорад.

import Link from "next/link";
import type { FinanceCostCodeRow } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { financeRoutes } from "../constants";
import { useProjectAnalytics } from "../hooks";
import {
  BudgetVarianceBadge,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceLoadingState,
  FinanceMetric,
  FinanceMetricGrid,
  FinancePageHeader,
  FinanceTable,
  MoneyDisplay,
  PercentDisplay,
  financeColors,
  panelStyle,
  useFinanceError,
  type FinanceColumn,
} from "../shared";

export interface ProjectOverviewProps {
  projectId: string;
}

function SubsectionLinks({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const links = [
    { href: financeRoutes.projectBudget(projectId), label: t("finance.common.projects.openBudget") },
    {
      href: financeRoutes.projectBudgetVersions(projectId),
      label: t("finance.common.projects.openVersions"),
    },
    {
      href: financeRoutes.projectBudgetImport(projectId),
      label: t("finance.common.projects.openImport"),
    },
  ];

  return (
    <nav aria-label={t("finance.common.nav.budgets")}>
      <ul
        style={{
          margin: 0,
          padding: 0,
          listStyle: "none",
          display: "grid",
          gap: 12,
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        }}
      >
        {links.map((link) => (
          <li key={link.href} style={{ ...panelStyle, padding: 14 }}>
            <Link href={link.href} className="bhf-focusable" style={{ fontWeight: 600 }}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ProjectOverview({ projectId }: ProjectOverviewProps) {
  const { t } = useLocale();
  const errors = useFinanceError();
  const query = useProjectAnalytics(projectId);

  const project = query.data?.project ?? null;
  const costCodes = query.data?.cost_codes ?? [];

  const columns: ReadonlyArray<FinanceColumn<FinanceCostCodeRow>> = [
    { key: "code", header: t("finance.common.field.costCode"), render: (row) => row.code },
    { key: "name", header: t("finance.common.field.name"), hideOnMobile: true, render: (row) => row.name },
    {
      key: "budget",
      header: t("finance.common.term.budget"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.budget} />,
    },
    {
      key: "committed",
      header: t("finance.common.term.committed"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.committed} />,
    },
    {
      key: "actual",
      header: t("finance.common.term.actual"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.actual} />,
    },
    {
      key: "eac",
      header: t("finance.common.term.eac"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.eac} />,
    },
    {
      key: "vac",
      header: t("finance.common.term.vac"),
      numeric: true,
      render: (row) => <MoneyDisplay signedTone value={row.vac} />,
    },
    {
      key: "variance",
      header: t("finance.common.term.variance"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <PercentDisplay signedTone value={row.variance_percent} />,
    },
  ];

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
          <Link href={financeRoutes.projects} className="bhf-focusable">
            {t("finance.common.projects.title")}
          </Link>
        }
      />
    );
  }

  if (query.loading && query.data === null) return <FinanceLoadingState rows={5} variant="panel" />;

  const title = project === null ? t("finance.common.projects.title") : project.project_name;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={title}
        subtitle={t("finance.common.projects.overviewSubtitle")}
        backHref={financeRoutes.projects}
        backLabel={t("finance.common.projects.title")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: t("finance.common.projects.title"), href: financeRoutes.projects },
          { label: title },
        ]}
        badges={
          project === null ? null : (
            <BudgetVarianceBadge
              vac={project.vac}
              percent={project.variance_percent}
              atRisk={project.at_risk}
            />
          )
        }
        meta={
          query.data === null ? null : (
            <span>
              {`${t("finance.common.generatedAt")}: ${query.data.generated_at.slice(0, 19).replace("T", " ")}`}
            </span>
          )
        }
      />

      {project === null ? (
        <FinanceEmptyState
          title={t("finance.common.projects.noFinance")}
          hint={t("finance.common.projects.emptyHint")}
        />
      ) : (
        <FinanceMetricGrid footnote={t("finance.common.term.noGrandTotal")}>
          <FinanceMetric
            label={t("finance.common.term.originalBudget")}
            hint={t("finance.common.term.originalBudgetHint")}
            value={<MoneyDisplay bold value={project.total_budget} currency={project.currency} />}
          />
          <FinanceMetric
            label={t("finance.common.term.currentBudget")}
            hint={t("finance.common.term.currentBudgetHint")}
            value={<MoneyDisplay bold value={project.current_budget} />}
          />
          <FinanceMetric
            label={t("finance.common.term.committed")}
            hint={t("finance.common.term.committedHint")}
            value={<MoneyDisplay bold value={project.committed} />}
          />
          <FinanceMetric
            label={t("finance.common.term.actual")}
            hint={t("finance.common.term.actualHint")}
            value={<MoneyDisplay bold value={project.actual} />}
          />
          <FinanceMetric
            label={t("finance.common.term.paid")}
            hint={t("finance.common.term.paidHint")}
            value={<MoneyDisplay bold value={project.paid} />}
          />
          <FinanceMetric
            label={t("finance.common.term.etc")}
            hint={t("finance.common.term.etcHint")}
            value={<MoneyDisplay bold value={project.etc} />}
          />
          <FinanceMetric
            label={t("finance.common.term.eac")}
            hint={t("finance.common.term.eacHint")}
            value={<MoneyDisplay bold value={project.eac} />}
          />
          <FinanceMetric
            label={t("finance.common.term.vac")}
            hint={t("finance.common.term.vacHint")}
            value={<MoneyDisplay bold signedTone value={project.vac} />}
          />
        </FinanceMetricGrid>
      )}

      <SubsectionLinks projectId={projectId} />

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("finance.common.projects.byCostCode")}</h2>
        {costCodes.length === 0 ? (
          <FinanceEmptyState compact title={t("finance.common.empty")} hint="" />
        ) : (
          <FinanceTable
            caption={t("finance.common.projects.byCostCode")}
            columns={columns}
            rows={costCodes}
            rowKey={(row) => row.cost_code_id}
          />
        )}
        <p className="muted" style={{ margin: 0, fontSize: 12, color: financeColors.textMuted }}>
          {t("finance.common.serverCalculated")}
        </p>
      </section>
    </div>
  );
}
