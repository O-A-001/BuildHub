"use client";

// `/finance/projects/[projectId]/cash-flow` — ҷадвали моҳонаи пул (Phase 7.7).
//
// Се рақами ҶУДОи ҳар моҳ:
//   `planned_outgoing`  — аз ҳуҷҷат (марҳилаҳо + мӯҳлати ҳисобномаҳо);
//   `actual_paid`       — аз ledger-и `cash`; метавонад МАНФӢ бошад (сторно);
//   `forecast_outgoing` — аз модели пешбинӣ.
//
// Саҳифа ТАНҲО ХОНИШ аст: навишт ба ин ҷадвал API надорад ва он аз
// `POST …/forecast/` нав мешавад (`services_forecast.refresh_cash_flow`).
//
// Диаграмма ҳамроҳи ҷадвал меистад ва `aria-hidden` аст — маълумоти РАСМӢ
// ҳамеша худи ҷадвал мебошад (ҳамон қарордоди Phase 5).

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  DEFAULT_CASH_FLOW_MONTHS,
  MAX_CASH_FLOW_MONTHS,
} from "@buildhub/types/src/finance";
import type { CashFlowRow } from "@buildhub/types/src/finance";
import { useLocale } from "../../../../../locale";
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceGroupedBars,
  FinanceGuard,
  FinanceLoadingState,
  FinancePageHeader,
  FinanceTable,
  decimalText,
  financeColors,
  financeRoutes,
  isForbiddenError,
  isNotFoundError,
  panelStyle,
  useFinanceError,
  useProjectCashFlow,
  type FinanceColumn,
} from "../../../../../features/finance/insights";

function CashFlowContent({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const errors = useFinanceError();

  const [months, setMonths] = useState(DEFAULT_CASH_FLOW_MONTHS);
  const cashFlow = useProjectCashFlow(projectId, months);

  const columns: ReadonlyArray<FinanceColumn<CashFlowRow>> = useMemo(
    () => [
      {
        key: "period",
        header: t("finance.common.field.period"),
        render: (row) => row.period,
      },
      {
        key: "planned",
        header: t("finance.cashFlow.plannedOutgoing"),
        numeric: true,
        render: (row) => decimalText(row.planned_outgoing),
      },
      {
        key: "actual",
        header: t("finance.cashFlow.actualPaid"),
        numeric: true,
        // Метавонад МАНФӢ бошад — сторнои пардохти моҳи гузашта.
        render: (row) => decimalText(row.actual_paid),
      },
      {
        key: "forecast",
        header: t("finance.cashFlow.forecastOutgoing"),
        numeric: true,
        render: (row) => decimalText(row.forecast_outgoing),
      },
      {
        key: "notes",
        header: t("finance.cashFlow.rowNotes"),
        hideOnMobile: true,
        render: (row) =>
          row.notes === "" ? <span style={{ color: financeColors.textMuted }}>—</span> : row.notes,
      },
    ],
    [t]
  );

  if (cashFlow.error !== null && cashFlow.error !== undefined) {
    const notFound = isNotFoundError(cashFlow.error);
    const forbidden = isForbiddenError(cashFlow.error);
    return (
      <FinanceErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(cashFlow.error)}
        requestId={errors.requestId(cashFlow.error)}
        requiredPermission={errors.requiredPermission(cashFlow.error)}
        onRetry={notFound || forbidden ? undefined : cashFlow.reload}
      />
    );
  }

  const rows = cashFlow.data?.rows ?? [];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.cashFlow.title")}
        subtitle={t("finance.cashFlow.subtitle")}
        backHref={financeRoutes.home}
        backLabel={t("finance.common.moduleName")}
        actions={
          <Link className="bhfi-focusable" href={financeRoutes.projectForecast(projectId)}>
            {t("finance.common.nav.forecast")}
          </Link>
        }
        meta={<span>{t("finance.cashFlow.readOnlyHint")}</span>}
      />

      <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.cashFlow.months")}</span>
          <input
            id="cash-flow-months"
            type="number"
            min={1}
            // Ҳадди САХТ: бештар аз он сервер 400 медиҳад.
            max={MAX_CASH_FLOW_MONTHS}
            value={months}
            onChange={(event) => {
              const next = Number.parseInt(event.target.value, 10);
              if (!Number.isFinite(next)) return;
              setMonths(Math.min(MAX_CASH_FLOW_MONTHS, Math.max(1, next)));
            }}
          />
        </label>
      </div>

      {cashFlow.loading && rows.length === 0 ? (
        <FinanceLoadingState rows={4} variant="panel" />
      ) : rows.length === 0 ? (
        <FinanceEmptyState
          title={t("finance.cashFlow.emptyTitle")}
          hint={t("finance.cashFlow.emptyHint")}
        />
      ) : (
        <>
          <section className="stack" style={{ gap: 10, ...panelStyle }}>
            <FinanceTable
              caption={t("finance.cashFlow.title")}
              columns={columns}
              rows={rows}
              rowKey={(row) => row.period}
              loading={cashFlow.loading}
            />
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("finance.cashFlow.actualPaidHint")}
            </p>
          </section>

          {/* Диаграмма — такрори ВИЗУАЛИИ ҳамон ҷадвал, бе ягон китобхона. */}
          <section className="stack" style={{ gap: 10, ...panelStyle }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.analytics.byMonth")}</h2>
            <FinanceGroupedBars
              groups={rows.map((row) => row.period)}
              series={[
                {
                  key: "planned",
                  label: t("finance.cashFlow.plannedOutgoing"),
                  values: rows.map((row) => row.planned_outgoing),
                },
                {
                  key: "actual",
                  label: t("finance.cashFlow.actualPaid"),
                  values: rows.map((row) => row.actual_paid),
                },
                {
                  key: "forecast",
                  label: t("finance.cashFlow.forecastOutgoing"),
                  values: rows.map((row) => row.forecast_outgoing),
                },
              ]}
              formatValue={(raw) => decimalText(raw)}
            />
          </section>
        </>
      )}
    </div>
  );
}

export default function FinanceCashFlowPage() {
  const params = useParams();
  const raw = params.projectId;
  const projectId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <FinanceGuard>
      <CashFlowContent projectId={projectId} />
    </FinanceGuard>
  );
}
