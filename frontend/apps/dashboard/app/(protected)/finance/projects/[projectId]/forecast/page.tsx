"use client";

// `/finance/projects/[projectId]/forecast` — пешбинии хароҷот (Phase 7.7).
//
// *** СЕ ИСТИЛОҲ, КИ ҲЕҶ ГОҲ ОМЕХТА НАМЕШАВАНД ***
//   ETC — «то анҷом боз чанд лозим аст»;
//   EAC — `actual + ETC`;
//   VAC — `current_budget − EAC`; МАНФӢ = аз буҷет мегузарем.
//
// Ҳамаи ин рақамҳоро СЕРВЕР медиҳад (`ForecastCalculation`). Саҳифа ҳеҷ
// кадомро аз нав ҳисоб намекунад ва ҳеҷ дуеро ҷамъ намекунад: `committed`,
// `accrual`, `actual` ва `paid` чор ченаки ҶУДОянд ва `accrual` ба `eac`
// умуман дохил намешавад.
//
// *** ЧАРО `expectedVersion` МЕТАВОНАД `null` БОШАД ***
// Аввалин `POST` сатри танзим насохта version надорад. Параметр ҲАТМист, вале
// навъаш `number | null` — «ҳанӯз нест» бояд ОШКОРО навишта шавад.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  FORECAST_ETC_METHODS,
  MAX_FORECAST_SNAPSHOT_LIMIT,
} from "@buildhub/types/src/finance";
import type {
  ForecastEtcMethod,
  ProjectForecastSnapshot,
  ProjectForecastWriteBody,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../../../locale";
import {
  FINANCE_NAMESPACES,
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
  controlStyle,
  dateText,
  decimalText,
  financeColors,
  financeRoutes,
  isForbiddenError,
  isNegativeDecimal,
  isNotFoundError,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
  useForecastSnapshots,
  useProjectForecast,
  type FinanceColumn,
} from "../../../../../features/finance/insights";

const SNAPSHOT_LIMIT = 12;

/**
 * Ҳиссаи серверии `0…1` (сатри Decimal) -> фоиз барои НАМОИШ.
 *
 * Ин ҳисоби домен нест: таносубро сервер аз `apps/construction` гирифтааст ва
 * мо танҳо воҳиди намоишро иваз мекунем. `null` ва `"0.0000"` ду ҳолати
 * ГУНОГУНанд — ҳамин ҷо ошкоро ҷудо мешаванд.
 */
function progressText(progress: string | null): string | null {
  if (progress === null) return null;
  const parsed = Number.parseFloat(progress);
  if (!Number.isFinite(parsed)) return progress;
  return `${(parsed * 100).toFixed(1)}%`;
}

function ForecastContent({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const forecast = useProjectForecast(projectId);
  const snapshots = useForecastSnapshots(projectId, SNAPSHOT_LIMIT);

  const [method, setMethod] = useState<ForecastEtcMethod | "">("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualReason, setManualReason] = useState("");
  const [staleError, setStaleError] = useState<unknown>(null);
  const [dirty, setDirty] = useState(false);

  const canManage = hasPermission("finance.manage_forecast");

  const save = useFinanceMutation(
    (body: ProjectForecastWriteBody, expectedVersion: number | null) =>
      client.finance.forecast.set(projectId, body, expectedVersion),
    {
      onSuccess: (next) => {
        forecast.setData(next);
        setDirty(false);
        // Нигоҳдорӣ ҷадвали пулро низ нав мекунад — таърих метавонад тағйир ёбад.
        snapshots.reload();
      },
      onStale: (error) => setStaleError(error),
    }
  );

  const snapshot = useFinanceMutation(() => client.finance.forecast.takeSnapshot(projectId, {}), {
    onSuccess: () => snapshots.reload(),
  });

  const snapshotColumns: ReadonlyArray<FinanceColumn<ProjectForecastSnapshot>> = useMemo(
    () => [
      {
        key: "period",
        header: t("finance.common.field.period"),
        render: (row) => row.period,
      },
      {
        key: "current_budget",
        header: t("finance.common.term.currentBudget"),
        numeric: true,
        render: (row) => decimalText(row.current_budget),
      },
      {
        key: "actual",
        header: t("finance.common.term.actual"),
        numeric: true,
        render: (row) => decimalText(row.actual),
      },
      {
        key: "etc",
        header: t("finance.common.term.etc"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => decimalText(row.etc),
      },
      {
        key: "eac",
        header: t("finance.common.term.eac"),
        numeric: true,
        render: (row) => decimalText(row.eac),
      },
      {
        key: "vac",
        header: t("finance.common.term.vac"),
        numeric: true,
        render: (row) => (
          <span
            style={{ color: isNegativeDecimal(row.vac) ? financeColors.danger : financeColors.text }}
          >
            {decimalText(row.vac)}
          </span>
        ),
      },
      {
        key: "taken_at",
        header: t("finance.common.field.createdAt"),
        hideOnMobile: true,
        render: (row) => dateText(row.taken_at),
      },
    ],
    [t]
  );

  const submit = useCallback(() => {
    const data = forecast.data;
    if (data === null) return;
    const chosen = method === "" ? data.calculation.etc_method : method;

    const body: ProjectForecastWriteBody = { etc_method: chosen };
    if (chosen === "manual") {
      body.etc_amount = manualAmount;
      body.manual_reason = manualReason;
    }
    // `null` ТАНҲО барои аввалин танзим — вагарна сервер онро талаб мекунад.
    void save.mutate(body, data.forecast === null ? null : data.forecast.row_version);
  }, [forecast.data, manualAmount, manualReason, method, save]);

  if (forecast.error !== null && forecast.error !== undefined) {
    const notFound = isNotFoundError(forecast.error);
    const forbidden = isForbiddenError(forecast.error);
    return (
      <FinanceErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(forecast.error)}
        requestId={errors.requestId(forecast.error)}
        requiredPermission={errors.requiredPermission(forecast.error)}
        onRetry={notFound || forbidden ? undefined : forecast.reload}
      />
    );
  }

  if (forecast.loading || forecast.data === null) {
    return <FinanceLoadingState rows={4} variant="panel" />;
  }

  const { calculation, forecast: setting } = forecast.data;
  const selectedMethod = method === "" ? calculation.etc_method : method;
  const manualIncomplete = selectedMethod === "manual" && manualReason.trim() === "";
  const progress = progressText(calculation.progress);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.forecast.title")}
        subtitle={t("finance.forecast.subtitle")}
        backHref={financeRoutes.home}
        backLabel={t("finance.common.moduleName")}
        badges={
          isNegativeDecimal(calculation.vac) ? (
            <FinanceStatusBadge tone="danger" label={t("finance.insights.vacNegative")} />
          ) : null
        }
        actions={
          <Link className="bhfi-focusable" href={financeRoutes.projectCashFlow(projectId)}>
            {t("finance.common.nav.cashFlow")}
          </Link>
        }
        meta={
          <>
            <span>
              {t("finance.forecast.lastCalculatedAt")}: {calculation.calculated_at}
            </span>
            <span>
              {t("finance.forecast.effectiveMethod")}:{" "}
              {t(`${FINANCE_NAMESPACES.etcMethod}.${calculation.effective_etc_method}`)}
            </span>
          </>
        }
      />

      {/* Рақамҳо ҲАМЕША ҳастанд, ҳатто вақте танзим нест. */}
      {setting === null ? (
        <FinanceEmptyState
          compact
          title={t("finance.forecast.emptyTitle")}
          hint={t("finance.forecast.emptyHint")}
        />
      ) : null}

      <section className="stack" style={{ gap: 10 }}>
        <div className="bhfi-grid-4">
          <FinanceStatCard
            label={t("finance.common.term.originalBudget")}
            hint={t("finance.common.term.originalBudgetHint")}
            value={decimalText(calculation.original_budget)}
          />
          <FinanceStatCard
            label={t("finance.common.term.currentBudget")}
            hint={t("finance.common.term.currentBudgetHint")}
            value={decimalText(calculation.current_budget)}
          />
          <FinanceStatCard
            label={t("finance.common.term.committed")}
            hint={t("finance.common.term.committedHint")}
            value={decimalText(calculation.committed)}
          />
          <FinanceStatCard
            label={t("finance.common.term.accrual")}
            hint={t("finance.forecast.accrualNotInEac")}
            value={decimalText(calculation.accrual)}
          />
          <FinanceStatCard
            label={t("finance.common.term.actual")}
            hint={t("finance.common.term.actualHint")}
            value={decimalText(calculation.actual)}
          />
          <FinanceStatCard
            label={t("finance.common.term.cash")}
            hint={t("finance.common.term.cashHint")}
            value={decimalText(calculation.paid)}
          />
          <FinanceStatCard
            label={t("finance.forecast.remainingCommitment")}
            value={decimalText(calculation.remaining_commitment)}
          />
          <FinanceStatCard
            label={t("finance.forecast.progress")}
            // `null` ва `"0.0000"` ду ҳолати ГУНОГУНанд.
            value={progress ?? t("finance.forecast.progressUnknown")}
          />
        </div>

        <div className="bhfi-grid-3">
          <FinanceStatCard
            label={t("finance.common.term.etc")}
            hint={t("finance.common.term.etcHint")}
            value={decimalText(calculation.etc)}
          />
          <FinanceStatCard
            label={t("finance.common.term.eac")}
            hint={t("finance.common.term.eacHint")}
            value={decimalText(calculation.eac)}
          />
          <FinanceStatCard
            label={t("finance.common.term.vac")}
            hint={t("finance.common.term.vacHint")}
            tone={isNegativeDecimal(calculation.vac) ? "danger" : "success"}
            value={decimalText(calculation.vac)}
          />
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.common.term.noGrandTotal")}
        </p>
      </section>

      {/* --- танзими усули ETC --- */}
      <section className="stack" style={{ gap: 12, ...panelStyle }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.forecast.method")}</h2>

        <FinanceField
          label={t("finance.forecast.method")}
          htmlFor="forecast-method"
          hint={t("finance.forecast.effectiveMethodHint")}
        >
          {({ describedBy }) => (
            <select
              id="forecast-method"
              value={selectedMethod}
              disabled={!canManage || save.loading}
              aria-describedby={describedBy}
              onChange={(event) => {
                setMethod(event.target.value as ForecastEtcMethod);
                setDirty(true);
              }}
            >
              {FORECAST_ETC_METHODS.map((item) => (
                <option key={item} value={item}>
                  {t(`${FINANCE_NAMESPACES.etcMethod}.${item}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        {/* Барои усули «дастӣ» сабаб ҲАТМист — дар БАЗА низ. */}
        {selectedMethod === "manual" ? (
          <>
            <FinanceField
              label={t("finance.forecast.manualAmount")}
              htmlFor="forecast-manual-amount"
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id="forecast-manual-amount"
                  type="text"
                  inputMode="decimal"
                  value={manualAmount}
                  disabled={!canManage || save.loading}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => {
                    setManualAmount(event.target.value);
                    setDirty(true);
                  }}
                />
              )}
            </FinanceField>

            <FinanceField
              label={t("finance.forecast.manualReason")}
              htmlFor="forecast-manual-reason"
              hint={t("finance.forecast.manualReasonHint")}
              required
              error={manualIncomplete ? t("finance.common.reasonRequired") : undefined}
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="forecast-manual-reason"
                  rows={3}
                  value={manualReason}
                  disabled={!canManage || save.loading}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => {
                    setManualReason(event.target.value);
                    setDirty(true);
                  }}
                />
              )}
            </FinanceField>
          </>
        ) : null}

        {save.error !== null && save.error !== undefined && !errors.isStale(save.error) ? (
          <FinanceErrorState
            compact
            variant={errors.isBusinessRule(save.error) ? "businessRule" : "error"}
            message={errors.message(save.error)}
            requestId={errors.requestId(save.error)}
            requiredPermission={errors.requiredPermission(save.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="bhfi-focusable"
            disabled={!canManage || save.loading || manualIncomplete}
            onClick={submit}
          >
            {save.loading ? t("finance.common.saving") : t("finance.common.action.save")}
          </button>
          <span className="muted" style={{ fontSize: 12 }}>
            {t("finance.forecast.saveHint")}
          </span>
        </div>
      </section>

      {/* --- таърихи snapshot --- */}
      <section className="stack" style={{ gap: 10 }}>
        <div
          className="row"
          style={{ justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}
        >
          <div className="stack" style={{ gap: 2 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.forecast.snapshotsTitle")}</h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("finance.forecast.snapshotsHint")}
            </p>
          </div>
          {canManage ? (
            <button
              type="button"
              className="bhfi-focusable"
              disabled={snapshot.loading}
              onClick={() => void snapshot.mutate()}
            >
              {t("finance.forecast.takeSnapshot")}
            </button>
          ) : null}
        </div>

        {snapshot.error !== null && snapshot.error !== undefined ? (
          <FinanceErrorState
            compact
            message={errors.message(snapshot.error)}
            requestId={errors.requestId(snapshot.error)}
          />
        ) : null}

        {snapshots.error !== null && snapshots.error !== undefined ? (
          <FinanceErrorState
            compact
            message={errors.message(snapshots.error)}
            requestId={errors.requestId(snapshots.error)}
            onRetry={snapshots.reload}
          />
        ) : (snapshots.data ?? []).length === 0 && !snapshots.loading ? (
          <FinanceEmptyState compact title={t("finance.forecast.snapshotsTitle")} />
        ) : (
          <FinanceTable
            caption={t("finance.forecast.snapshotsTitle")}
            columns={snapshotColumns}
            rows={snapshots.data ?? []}
            rowKey={(row) => row.id}
            loading={snapshots.loading}
            skeletonRows={3}
          />
        )}

        <p className="muted" style={{ margin: 0, fontSize: 11 }}>
          {`${t("common.showing")}: ${Math.min(SNAPSHOT_LIMIT, MAX_FORECAST_SNAPSHOT_LIMIT)}`}
        </p>
      </section>

      <FinanceVersionConflictDialog
        error={staleError}
        hasUnsavedChanges={dirty}
        onReload={() => {
          setStaleError(null);
          setDirty(false);
          forecast.reload();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

export default function FinanceForecastPage() {
  const params = useParams();
  const raw = params.projectId;
  const projectId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <FinanceGuard>
      <ForecastContent projectId={projectId} />
    </FinanceGuard>
  );
}
