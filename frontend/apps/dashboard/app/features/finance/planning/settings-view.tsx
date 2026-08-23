"use client";

// `/finance/settings` — танзимоти ширкат + давраҳои молиявӣ.
//
// Ду блоки мустақил дар як саҳифа, зеро ҳарду «қоидаҳои умумии молия»-анд ва
// ҳарду ҳамон иҷозатро мехоҳанд (`views_foundation.MANAGE_PERMISSION` =
// `finance.manage_budget`).
//
// `lock` бозгашт НАДОРАД — диалоги он сурх аст ва матни огоҳиро ошкоро
// мегӯяд; ин ягона амали ин саҳифа аст, ки маълумоти таърихиро ҳамеша мебандад.

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  FINANCIAL_PERIOD_STATUSES,
  type FinancialPeriod,
  type FinanceSettings,
  type FinanceSettingsUpdateBody,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  MANAGE_FOUNDATION,
  dateText,
  financeRoutes,
  periodActionsFor,
  periodLabel,
  type PeriodAction,
} from "../constants";
import { useFinanceSettings, usePeriodList } from "../hooks";
import {
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceLoadingState,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  MoneyInput,
  checkboxStyle,
  controlStyle,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
  type FinanceColumn,
} from "../shared";
import { FinanceActionBar } from "./action-bar";

// --- блоки танзимот -------------------------------------------------------------

interface SettingsFormState {
  default_currency: string;
  invoice_tolerance_percent: string;
  self_approval_allowed: boolean;
  require_po_for_invoice: boolean;
  budget_overrun_block: boolean;
}

function toForm(settings: FinanceSettings): SettingsFormState {
  return {
    default_currency: settings.default_currency,
    invoice_tolerance_percent: settings.invoice_tolerance_percent,
    self_approval_allowed: settings.self_approval_allowed,
    require_po_for_invoice: settings.require_po_for_invoice,
    budget_overrun_block: settings.budget_overrun_block,
  };
}

function SettingsPanel({ onStale }: { onStale: (error: unknown) => void }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const query = useFinanceSettings();
  const settings = query.data;
  const canManage = hasPermission(MANAGE_FOUNDATION);

  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [saved, setSaved] = useState(false);

  // Форма аз ҷавоби сервер ПУР мешавад ва ҳангоми ҳар боркунии нав аз нав
  // синхрон мегардад — вагарна баъди 409 корбар қимати кӯҳнаро мефиристод.
  useEffect(() => {
    if (settings !== null) setForm(toForm(settings));
  }, [settings]);

  const save = useFinanceMutation(
    async (): Promise<FinanceSettings> => {
      if (settings === null || form === null) throw new Error("settings are not loaded");
      const body: FinanceSettingsUpdateBody = {
        default_currency: form.default_currency.trim().toUpperCase(),
        invoice_tolerance_percent: form.invoice_tolerance_percent.trim(),
        self_approval_allowed: form.self_approval_allowed,
        require_po_for_invoice: form.require_po_for_invoice,
        budget_overrun_block: form.budget_overrun_block,
      };
      return client.finance.settings.update(settings.id, body, settings.row_version);
    },
    { onStale }
  );

  const submit = useCallback(() => {
    setSaved(false);
    void save.mutate().then((outcome) => {
      if (outcome.status !== "success") return;
      setSaved(true);
      query.reload();
    });
  }, [query, save]);

  if (query.error !== null && query.error !== undefined) {
    return (
      <FinanceErrorState
        variant={errors.isForbidden(query.error) ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={query.reload}
      />
    );
  }

  if (query.loading && settings === null) return <FinanceLoadingState rows={4} variant="panel" />;
  if (settings === null || form === null) return null;

  const fieldErrors = errors.fieldErrors(save.error);

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <h2 style={{ margin: 0 }}>{t("finance.settings.title")}</h2>
      <p className="muted" style={{ margin: 0 }}>
        {t("finance.settings.saveHint")}
      </p>

      <div className="bhf-grid-3">
        <FinanceField
          label={t("finance.settings.defaultCurrency")}
          htmlFor="finance-settings-currency"
          error={fieldErrors.default_currency}
        >
          {({ describedBy, invalid }) => (
            <input
              id="finance-settings-currency"
              type="text"
              maxLength={3}
              disabled={!canManage}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.default_currency}
              onChange={(event) =>
                setForm({ ...form, default_currency: event.target.value.toUpperCase() })
              }
            />
          )}
        </FinanceField>

        <FinanceField
          label={t("finance.settings.invoiceTolerance")}
          htmlFor="finance-settings-tolerance"
          hint={t("finance.settings.invoiceToleranceHint")}
          error={fieldErrors.invoice_tolerance_percent}
        >
          {({ describedBy, invalid }) => (
            <MoneyInput
              id="finance-settings-tolerance"
              value={form.invoice_tolerance_percent}
              describedBy={describedBy}
              invalid={invalid}
              disabled={!canManage}
              onChange={(value) => setForm({ ...form, invoice_tolerance_percent: value })}
            />
          )}
        </FinanceField>
      </div>

      <div className="bhf-grid-3">
        <FinanceField label={t("finance.settings.selfApproval")} htmlFor="finance-settings-self">
          {({ describedBy }) => (
            <input
              id="finance-settings-self"
              type="checkbox"
              style={checkboxStyle}
              disabled={!canManage}
              aria-describedby={describedBy}
              checked={form.self_approval_allowed}
              onChange={(event) =>
                setForm({ ...form, self_approval_allowed: event.target.checked })
              }
            />
          )}
        </FinanceField>

        <FinanceField
          label={t("finance.settings.requirePoForInvoice")}
          htmlFor="finance-settings-po"
        >
          {({ describedBy }) => (
            <input
              id="finance-settings-po"
              type="checkbox"
              style={checkboxStyle}
              disabled={!canManage}
              aria-describedby={describedBy}
              checked={form.require_po_for_invoice}
              onChange={(event) =>
                setForm({ ...form, require_po_for_invoice: event.target.checked })
              }
            />
          )}
        </FinanceField>

        <FinanceField
          label={t("finance.settings.budgetOverrunBlock")}
          htmlFor="finance-settings-overrun"
          hint={t("finance.settings.budgetOverrunBlockHint")}
        >
          {({ describedBy }) => (
            <input
              id="finance-settings-overrun"
              type="checkbox"
              style={checkboxStyle}
              disabled={!canManage}
              aria-describedby={describedBy}
              checked={form.budget_overrun_block}
              onChange={(event) => setForm({ ...form, budget_overrun_block: event.target.checked })}
            />
          )}
        </FinanceField>
      </div>

      {save.error !== null && !errors.isStale(save.error) ? (
        <FinanceErrorState
          compact
          variant={errors.isBusinessRule(save.error) ? "businessRule" : "error"}
          message={errors.message(save.error)}
          requestId={errors.requestId(save.error)}
          requiredPermission={errors.requiredPermission(save.error)}
        />
      ) : null}

      {saved ? (
        <p role="status" style={{ margin: 0 }}>
          {t("finance.common.saved")}
        </p>
      ) : null}

      {canManage ? (
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="bh-btn"
            data-variant="primary"
            disabled={save.loading}
            aria-busy={save.loading || undefined}
            onClick={submit}
          >
            {save.loading ? t("finance.common.saving") : t("finance.common.action.save")}
          </button>
        </div>
      ) : null}
    </section>
  );
}

// --- блоки давраҳо ----------------------------------------------------------------

function PeriodsPanel({ onStale }: { onStale: (error: unknown) => void }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const list = usePeriodList();
  const canManage = hasPermission(MANAGE_FOUNDATION);

  const [creating, setCreating] = useState(false);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");

  const create = useFinanceMutation(
    async (): Promise<FinancialPeriod> =>
      client.finance.periods.create({
        year: Number.parseInt(year, 10),
        month: Number.parseInt(month, 10),
      }),
    { onStale }
  );

  const transition = useFinanceMutation(
    async (
      period: FinancialPeriod,
      action: PeriodAction,
      reason: string
    ): Promise<FinancialPeriod> => {
      const api = client.finance.periods;
      const version = period.row_version;
      if (action === "close") return api.close(period.id, { reason }, version);
      if (action === "reopen") return api.reopen(period.id, { reason }, version);
      return api.lock(period.id, { reason }, version);
    },
    { onStale }
  );

  const validNew = /^\d{4}$/.test(year) && /^\d{1,2}$/.test(month);

  const columns: ReadonlyArray<FinanceColumn<FinancialPeriod>> = [
    {
      key: "period",
      header: t("finance.common.field.period"),
      render: (row) => periodLabel(row.year, row.month),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.periodStatus} />
      ),
    },
    {
      key: "closed_at",
      header: t("finance.periods.closedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.closed_at),
    },
    {
      key: "locked_at",
      header: t("finance.periods.lockedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.locked_at),
    },
    {
      key: "actions",
      header: t("finance.common.field.actions"),
      render: (row) => (
        <FinanceActionBar
          actions={periodActionsFor(row.status, hasPermission)}
          pending={transition.loading}
          error={transition.error === null ? null : errors.message(transition.error)}
          requestId={transition.error === null ? null : errors.requestId(transition.error)}
          hintFor={(action) =>
            action === "lock"
              ? t("finance.periods.lockHint")
              : action === "close"
                ? t("finance.periods.closeHint")
                : t("finance.periods.reopenHint")
          }
          onRun={async (action, reason) => {
            const outcome = await transition.mutate(row, action, reason);
            if (outcome.status !== "success") return false;
            list.reload();
            return true;
          }}
        />
      ),
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{t("finance.periods.title")}</h2>
        {canManage ? (
          <button type="button" className="bhf-focusable" onClick={() => setCreating(true)}>
            {t("finance.periods.createTitle")}
          </button>
        ) : null}
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {t("finance.periods.subtitle")}
      </p>

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
      >
        <FinanceField label={t("finance.periods.year")} htmlFor="finance-period-year">
          {({ describedBy, invalid }) => (
            <input
              id="finance-period-year"
              type="text"
              inputMode="numeric"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.year}
              onChange={(event) => list.setFilters({ year: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.status")} htmlFor="finance-period-status">
          {({ describedBy, invalid }) => (
            <select
              id="finance-period-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {FINANCIAL_PERIOD_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.periodStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>
      </FinanceFilters>

      {list.error !== null && list.error !== undefined ? (
        <FinanceErrorState
          compact
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <FinanceEmptyState
          compact
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters ? t("finance.common.noResults") : t("finance.periods.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("finance.common.noResultsHint")
              : t("finance.periods.emptyHint")
          }
        />
      ) : (
        <FinanceTable
          caption={t("finance.periods.title")}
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
        open={creating}
        title={t("finance.periods.createTitle")}
        message={t("finance.periods.noEditHint")}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmDisabled={!validNew}
        confirmLabel={t("finance.common.action.create")}
        onConfirm={() => {
          void create.mutate().then((outcome) => {
            if (outcome.status !== "success") return;
            setCreating(false);
            setYear("");
            setMonth("");
            list.reload();
          });
        }}
        onCancel={() => {
          setCreating(false);
          create.reset();
        }}
      >
        <FinanceField label={t("finance.periods.year")} htmlFor="finance-new-period-year" required>
          {({ describedBy, invalid }) => (
            <input
              id="finance-new-period-year"
              type="text"
              inputMode="numeric"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={year}
              onChange={(event) => setYear(event.target.value.replace(/\D/g, ""))}
            />
          )}
        </FinanceField>
        <FinanceField
          label={t("finance.periods.month")}
          htmlFor="finance-new-period-month"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="finance-new-period-month"
              type="text"
              inputMode="numeric"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={month}
              onChange={(event) => setMonth(event.target.value.replace(/\D/g, ""))}
            />
          )}
        </FinanceField>
      </FinanceDialog>
    </section>
  );
}

// --- саҳифа --------------------------------------------------------------------

export function FinanceSettingsView() {
  const { t } = useLocale();
  const [staleError, setStaleError] = useState<unknown>(null);
  const [reloadToken, setReloadToken] = useState(0);

  return (
    <div style={{ display: "grid", gap: 16 }} key={reloadToken}>
      <FinancePageHeader
        title={t("finance.settings.title")}
        subtitle={t("finance.settings.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: t("finance.common.nav.settings") },
        ]}
      />

      <SettingsPanel onStale={setStaleError} />
      <PeriodsPanel onStale={setStaleError} />

      <FinanceVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          // Ҳарду блок аз нав месозанд ва маълумоти ТОЗАи серверро мегиранд.
          setReloadToken((token) => token + 1);
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
