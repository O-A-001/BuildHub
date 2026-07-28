"use client";

// Панели филтрҳои таҳлил — ҳашт майдон, ҳамааш дар URL.
//
// ҲАМОН ПАНЕЛ ДАР ДУ САҲИФА. Саҳифаи асосӣ ва саҳифаи таҳлил АЙНАН ҳамон ҳашт
// параметрро мефиристанд (`AnalyticsQuerySerializer`), бинобар ин панел ЯК аст.
// Ду нусха зуд аз ҳам мемонданд: як саҳифа филтри навро мегирифт, дигаре не.
//
// ҚИМАТҲО АЗ API-и ВОҚЕӢ: лоиҳа ва бино аз `/projects/` ва `/buildings/`, манбаъ
// ва марҳила ва даста аз луғатҳои CRM, агент аз `/crm/analytics/agents/`. Ҳеҷ
// рӯйхати сахткодшуда нест.
//
// БИНО БА ЛОИҲА ВОБАСТА АСТ: интихоби лоиҳа рӯйхати бинҳоро танг мекунад ва
// бинои интихобшударо тоза мекунад (`useAnalyticsFilters.setFilter`), вагарна
// бинои лоиҳаи дигар ба сервер мерафт ва 404 мегирифт.
//
// `<CrmFilters>` аломати `data-hydrated`-ро мегузорад — E2E пеш аз навиштан ба
// майдон маҳз ҳамонро интизор мешавад.

import { useId } from "react";
import type { CrmEnumItem } from "@buildhub/types";
import { LabeledField } from "../../../components/unit/ui";
import { useLocale } from "../../../locale";
import { CrmFilters, crmColors } from "../shared";
import type { AnalyticsFilterState } from "./filters";
import type { AnalyticsFiltersState } from "./useAnalyticsFilters";
import type { AnalyticsOptions } from "./useAnalyticsOptions";

export interface AnalyticsFilterPanelProps {
  state: AnalyticsFiltersState;
  options: AnalyticsOptions;
  /** Панелро ҳангоми боркунии аввал ғайрифаъол мекунад. */
  disabled?: boolean;
}

/** Як интихоби «ҳама + рӯйхат». */
function SelectFilter({
  label,
  param,
  value,
  options,
  hint,
  disabled,
  onChange,
}: {
  label: string;
  /**
   * Номи параметри query (`sales_team`, `deal_stage` ...).
   *
   * Локатор маҳз ба он баста мешавад, на ба матни label: параметр ҳамонест, ки
   * дар URL ва дар дархост пайдо мешавад, ва аз тарҷума комилан мустақил аст.
   */
  param: string;
  value: string;
  options: readonly CrmEnumItem[];
  hint?: string | undefined;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useLocale();
  const id = useId();
  return (
    <LabeledField label={label} htmlFor={id} hint={hint}>
      <select
        id={id}
        data-testid={`crm-analytics-filter-${param}`}
        value={value}
        disabled={disabled}
        className="crm-focusable"
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{t("crm.common.all")}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </LabeledField>
  );
}

export function AnalyticsFilterPanel({
  state,
  options,
  disabled = false,
}: AnalyticsFilterPanelProps) {
  const { t } = useLocale();
  const fromId = useId();
  const toId = useId();

  const { filters, setFilter, clear, activeCount, rangeValid } = state;
  const busy = disabled || options.loading;

  const set = (field: keyof AnalyticsFilterState) => (value: string) => setFilter(field, value);

  return (
    <div className="stack" style={{ gap: 8 }}>
      <CrmFilters
        summary={t("crm.common.filters")}
        activeCount={activeCount}
        onClear={clear}
        disabled={disabled}
        defaultOpen
      >
        <LabeledField label={t("crm.analytics.filters.dateFrom")} htmlFor={fromId}>
          <input
            id={fromId}
            data-testid="crm-analytics-filter-date_from"
            type="date"
            className="crm-focusable"
            value={filters.date_from}
            disabled={disabled}
            aria-invalid={rangeValid ? undefined : true}
            aria-describedby={rangeValid ? undefined : "crm-analytics-range-error"}
            onChange={(event) => setFilter("date_from", event.target.value)}
          />
        </LabeledField>

        <LabeledField label={t("crm.analytics.filters.dateTo")} htmlFor={toId}>
          <input
            id={toId}
            data-testid="crm-analytics-filter-date_to"
            type="date"
            className="crm-focusable"
            value={filters.date_to}
            disabled={disabled}
            aria-invalid={rangeValid ? undefined : true}
            aria-describedby={rangeValid ? undefined : "crm-analytics-range-error"}
            onChange={(event) => setFilter("date_to", event.target.value)}
          />
        </LabeledField>

        <SelectFilter
          label={t("crm.analytics.filters.project")}
          param="project"
          value={filters.project}
          options={options.projects}
          disabled={busy}
          onChange={set("project")}
        />

        <SelectFilter
          label={t("crm.analytics.filters.building")}
          param="building"
          value={filters.building}
          options={options.buildings}
          hint={filters.project === "" ? t("crm.analytics.filters.buildingHint") : undefined}
          disabled={busy}
          onChange={set("building")}
        />

        <SelectFilter
          label={t("crm.analytics.filters.salesTeam")}
          param="sales_team"
          value={filters.sales_team}
          options={options.salesTeams}
          disabled={busy}
          onChange={set("sales_team")}
        />

        <SelectFilter
          label={t("crm.analytics.filters.agent")}
          param="assigned_to"
          value={filters.assigned_to}
          options={options.agents}
          disabled={busy}
          onChange={set("assigned_to")}
        />

        <SelectFilter
          label={t("crm.analytics.filters.source")}
          param="lead_source"
          value={filters.lead_source}
          options={options.leadSources}
          disabled={busy}
          onChange={set("lead_source")}
        />

        <SelectFilter
          label={t("crm.analytics.filters.stage")}
          param="deal_stage"
          value={filters.deal_stage}
          options={options.dealStages}
          disabled={busy}
          onChange={set("deal_stage")}
        />
      </CrmFilters>

      {/*
        Хатои доираи сана: `aria-live` лозим аст, зеро паём БЕ навигатсия пайдо
        мешавад ва корбари screen reader вагарна намедонист, ки чаро рақамҳо
        нав нашуданд.
      */}
      {rangeValid ? null : (
        <p
          id="crm-analytics-range-error"
          role="alert"
          style={{ margin: 0, color: crmColors.danger, fontSize: 13 }}
        >
          {t("crm.analytics.filters.dateRangeInvalid")}
        </p>
      )}

      {options.failed ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }} role="status">
          {t("crm.analytics.filters.optionsFailed")}{" "}
          <button type="button" className="crm-focusable" onClick={options.reload}>
            {t("crm.common.retry")}
          </button>
        </p>
      ) : null}
    </div>
  );
}

export default AnalyticsFilterPanel;
