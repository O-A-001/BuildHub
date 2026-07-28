"use client";

// Панели филтрҳои рӯйхати deal — компоненти ПРЕЗЕНТАТСИОНӢ.
//
// Ҳеҷ дархост ва ҳеҷ ҳолати худ надорад: қиматҳо аз `useCrmList` меоянд ва ҳар
// тағйир фавран ба URL меафтад (саҳифа ҳамеша ба 1 бармегардад — ин қоидаи
// худи hook аст).
//
// ДУ ҶОИ МУҲИМ, ки бесадо хато медиҳанд, агар нодида монанд:
//
// 1. МАРҲИЛА ва ДАСТА бо ID филтр мешаванд, на бо код. `useCrmDictionaries()
//    .options("dealStage")` рӯйхати `{value: code}` медиҳад — он барои намоиш
//    хуб аст, вале ба `?stage=` рафта наметавонад. Барои ҳамин ин ҷо
//    мустақиман `data.dealStages`/`data.salesTeams` гирифта мешавад.
//
// 2. ҲОЛАТ ва АФЗАЛИЯТ баръакс бо КОД филтр мешаванд (`?status=open`), бинобар
//    ин онҳо аз `/crm/meta/enums/` тавассути `options(...)` меоянд. Ҳеҷ enum ин
//    ҷо hardcode намешавад.

import type { CrmEnumItem, DealStage, SalesTeam } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmFilters, CrmSearchInput } from "../shared/components";
import { FieldShell, fieldAria } from "./FormField";
import type { OpportunityListFilterValues } from "./listFilters";

export interface OpportunityFilterPanelProps {
  values: OpportunityListFilterValues;
  onChange: (patch: Partial<OpportunityListFilterValues>) => void;
  onClear: () => void;
  activeCount: number;
  disabled?: boolean;
  /** Марҳилаҳо бо ID — филтри `stage` маҳз ID мехоҳад. */
  stages: readonly DealStage[];
  teams: readonly SalesTeam[];
  statusOptions: readonly CrmEnumItem[];
  priorityOptions: readonly CrmEnumItem[];
  /** Филтри марҳиларо пинҳон мекунад (тахтаи Kanban онро худаш идора мекунад). */
  hideStage?: boolean;
  /** Тугмаҳои иловагӣ дар поёни панел. */
  actions?: React.ReactNode;
}

export function OpportunityFilterPanel({
  values,
  onChange,
  onClear,
  activeCount,
  disabled = false,
  stages,
  teams,
  statusOptions,
  priorityOptions,
  hideStage = false,
  actions,
}: OpportunityFilterPanelProps) {
  const { t } = useLocale();

  const grid: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: 12,
  };

  return (
    <CrmFilters
      activeCount={activeCount}
      onClear={onClear}
      disabled={disabled}
      actions={actions}
      toolbar={
        <CrmSearchInput
          value={values.search}
          onChange={(value) => onChange({ search: value })}
          disabled={disabled}
          id="op-search"
        />
      }
    >
      <div style={grid}>
        {hideStage ? null : (
          <FieldShell id="op-filter-stage" label={t("crm.opportunities.filterStage")}>
            <select
              {...fieldAria("op-filter-stage")}
              value={values.stage}
              disabled={disabled}
              onChange={(event) => onChange({ stage: event.target.value })}
            >
              <option value="">{t("crm.common.all")}</option>
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </FieldShell>
        )}

        <FieldShell id="op-filter-status" label={t("crm.opportunities.filterStatus")}>
          <select
            {...fieldAria("op-filter-status")}
            value={values.status}
            disabled={disabled}
            onChange={(event) => onChange({ status: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {statusOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </FieldShell>

        <FieldShell id="op-filter-priority" label={t("crm.opportunities.filterPriority")}>
          <select
            {...fieldAria("op-filter-priority")}
            value={values.priority}
            disabled={disabled}
            onChange={(event) => onChange({ priority: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {priorityOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </FieldShell>

        <FieldShell id="op-filter-team" label={t("crm.opportunities.filterTeam")}>
          <select
            {...fieldAria("op-filter-team")}
            value={values.sales_team}
            disabled={disabled}
            onChange={(event) => onChange({ sales_team: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </FieldShell>

        <FieldShell id="op-filter-assignee" label={t("crm.opportunities.filterAssignee")}>
          <input
            {...fieldAria("op-filter-assignee")}
            type="text"
            value={values.assigned_to}
            disabled={disabled}
            onChange={(event) => onChange({ assigned_to: event.target.value })}
          />
        </FieldShell>

        <FieldShell id="op-filter-project" label={t("crm.opportunities.filterProject")}>
          <input
            {...fieldAria("op-filter-project")}
            type="text"
            value={values.primary_project}
            disabled={disabled}
            onChange={(event) => onChange({ primary_project: event.target.value })}
          />
        </FieldShell>

        <FieldShell id="op-filter-unit" label={t("crm.opportunities.filterUnit")}>
          <input
            {...fieldAria("op-filter-unit")}
            type="text"
            value={values.primary_unit}
            disabled={disabled}
            onChange={(event) => onChange({ primary_unit: event.target.value })}
          />
        </FieldShell>

        <FieldShell id="op-filter-value-min" label={t("crm.opportunities.filterValueMin")}>
          <input
            {...fieldAria("op-filter-value-min")}
            type="text"
            inputMode="decimal"
            value={values.value_min}
            disabled={disabled}
            onChange={(event) => onChange({ value_min: event.target.value })}
          />
        </FieldShell>

        <FieldShell id="op-filter-value-max" label={t("crm.opportunities.filterValueMax")}>
          <input
            {...fieldAria("op-filter-value-max")}
            type="text"
            inputMode="decimal"
            value={values.value_max}
            disabled={disabled}
            onChange={(event) => onChange({ value_max: event.target.value })}
          />
        </FieldShell>

        <FieldShell id="op-filter-close-from" label={t("crm.opportunities.filterCloseFrom")}>
          <input
            {...fieldAria("op-filter-close-from")}
            type="date"
            value={values.expected_close_after}
            disabled={disabled}
            onChange={(event) => onChange({ expected_close_after: event.target.value })}
          />
        </FieldShell>

        <FieldShell id="op-filter-close-to" label={t("crm.opportunities.filterCloseTo")}>
          <input
            {...fieldAria("op-filter-close-to")}
            type="date"
            value={values.expected_close_before}
            disabled={disabled}
            onChange={(event) => onChange({ expected_close_before: event.target.value })}
          />
        </FieldShell>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <label
            htmlFor="op-filter-stale"
            style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}
          >
            <input
              id="op-filter-stale"
              type="checkbox"
              style={{ width: 16, height: 16, minWidth: 16, margin: 0 }}
              checked={values.stale}
              disabled={disabled}
              aria-describedby="op-filter-stale-help"
              onChange={(event) => onChange({ stale: event.target.checked })}
            />
            {t("crm.opportunities.filterStale")}
          </label>
          <p id="op-filter-stale-help" style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
            {t("crm.opportunities.filterStaleHelp")}
          </p>
        </div>

        <FieldShell
          id="op-filter-stale-days"
          label={t("crm.opportunities.filterStaleDays")}
          help={t("crm.opportunities.filterStaleDaysHelp")}
        >
          <input
            {...fieldAria("op-filter-stale-days", {
              help: t("crm.opportunities.filterStaleDaysHelp"),
            })}
            type="number"
            min={0}
            step={1}
            value={values.stale_days === 0 ? "" : values.stale_days}
            disabled={disabled || !values.stale}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              onChange({ stale_days: Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0 });
            }}
          />
        </FieldShell>
      </div>
    </CrmFilters>
  );
}

export default OpportunityFilterPanel;
