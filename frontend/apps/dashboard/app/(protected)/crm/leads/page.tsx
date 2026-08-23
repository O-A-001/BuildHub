"use client";

// Рӯйхати lead-ҳо — саҳифабандии СЕРВЕРӢ, филтрҳо ва тартиб дар URL.
//
// Ҳамаи филтрҳои `LeadFilter`-и backend ин ҷоянд: ҳолат, манбаъ, агент, даста,
// афзалият, ҳарорат, лоиҳа, буҷа, пайгирии навбатӣ ва диапазони сана. Ҳеҷ
// филтри маҳаллӣ (дар саҳифаи боршуда) вуҷуд надорад — ҳамааш ба сервер меравад,
// вагарна саҳифабандӣ маънои худро гум мекард.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { LeadListItem } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CrmCurrency,
  CrmDataTable,
  CrmDateTime,
  CrmField,
  CrmFilters,
  CrmPageHeader,
  CrmPagination,
  CrmPermissionGuard,
  CrmPriorityBadge,
  CrmSearchInput,
  CrmSelect,
  CrmStatusBadge,
  controlStyle,
  crmColors,
  useCrmDictionaries,
  useCrmError,
  useFieldIds,
  type CrmColumn,
} from "../../../features/crm/shared";
import { contactRoutes } from "../../../features/crm/contacts/constants";
import {
  LEAD_FILTER_DEFAULTS,
  LEAD_PERMISSIONS,
  leadRoutes,
  type LeadFilterValues,
} from "../../../features/crm/leads/constants";
import { useLeadList } from "../../../features/crm/leads/hooks";

export default function CrmLeadsPage() {
  const { hasPermission } = useAuth();
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const errors = useCrmError();
  const fieldId = useFieldIds();
  const list = useLeadList();

  const canCreate = hasPermission(LEAD_PERMISSIONS.create);

  const activeFilterCount = (Object.keys(LEAD_FILTER_DEFAULTS) as (keyof LeadFilterValues)[])
    .filter((key) => key !== "ordering" && list.filters[key] !== LEAD_FILTER_DEFAULTS[key])
    .length;

  const sourceOptions = dictionaries.data.leadSources
    .filter((row) => row.is_active)
    .map((row) => ({ value: row.id, label: row.name }));
  const teamOptions = dictionaries.data.salesTeams
    .filter((row) => row.is_active)
    .map((row) => ({ value: row.id, label: row.name }));

  const columns: ReadonlyArray<CrmColumn<LeadListItem>> = [
    {
      key: "title",
      header: t("crm.leads.column.title"),
      render: (row) => (
        <Link href={leadRoutes.detail(row.id)} className="crm-focusable">
          {row.title === "" ? t("crm.leads.untitled") : row.title}
        </Link>
      ),
    },
    {
      key: "contact_name",
      header: t("crm.leads.column.contact"),
      render: (row) => (
        <Link href={contactRoutes.detail(row.contact)} className="crm-focusable">
          {row.contact_name === "" ? row.contact : row.contact_name}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("crm.leads.column.status"),
      render: (row) => (
        <CrmStatusBadge code={row.status} label={dictionaries.label("LeadStatus", row.status)} />
      ),
    },
    {
      key: "priority",
      header: t("crm.leads.column.priority"),
      hideOnMobile: true,
      render: (row) => (
        <CrmPriorityBadge code={row.priority} label={dictionaries.label("LeadPriority", row.priority)} />
      ),
    },
    {
      key: "temperature",
      header: t("crm.leads.column.temperature"),
      hideOnMobile: true,
      render: (row) => dictionaries.label("LeadTemperature", row.temperature),
    },
    {
      key: "source_name",
      header: t("crm.leads.column.source"),
      hideOnMobile: true,
      render: (row) => (row.source_name === "" ? t("crm.common.notSet") : row.source_name),
    },
    {
      key: "assigned_to_name",
      header: t("crm.leads.column.assignedTo"),
      render: (row) => (row.assigned_to_name === "" ? t("crm.common.none") : row.assigned_to_name),
    },
    {
      key: "team_name",
      header: t("crm.leads.column.team"),
      hideOnMobile: true,
      render: (row) => (row.team_name === "" ? t("crm.common.none") : row.team_name),
    },
    {
      key: "estimated_budget_max",
      header: t("crm.leads.column.budget"),
      align: "end",
      sortable: true,
      render: (row) => <CrmCurrency value={row.estimated_budget_max} currency={row.currency} />,
    },
    {
      key: "preferred_project_name",
      header: t("crm.leads.column.project"),
      hideOnMobile: true,
      render: (row) =>
        row.preferred_project_name === "" ? t("crm.common.notSet") : row.preferred_project_name,
    },
    {
      key: "next_follow_up_at",
      header: t("crm.leads.column.followUp"),
      sortable: true,
      render: (row) => <CrmDateTime value={row.next_follow_up_at} />,
    },
    {
      key: "score",
      header: t("crm.leads.column.score"),
      align: "end",
      sortable: true,
      hideOnMobile: true,
      render: (row) => row.score,
    },
    {
      key: "created_at",
      header: t("crm.leads.column.created"),
      sortable: true,
      hideOnMobile: true,
      render: (row) => <CrmDateTime value={row.created_at} />,
    },
  ];

  return (
    <CrmPermissionGuard permission={LEAD_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.leads.title")}
          subtitle={t("crm.leads.subtitle")}
          actions={
            canCreate ? (
              <Link href={leadRoutes.create} className="bh-btn crm-focusable" data-variant="primary">
                <IconAdd size={16} />
                {t("crm.leads.new")}
              </Link>
            ) : null
          }
          meta={
            <span style={{ fontSize: 12, color: crmColors.textMuted }}>
              {t("crm.leads.count")}: {list.count}
            </span>
          }
        />

        <CrmFilters
          activeCount={activeFilterCount}
          onClear={list.clearFilters}
          toolbar={
            <CrmSearchInput
              value={list.filters.search}
              onChange={(value) => list.setFilters({ search: value })}
              placeholder={t("crm.leads.searchPlaceholder")}
              disabled={list.loading}
            />
          }
        >
          <CrmField label={t("crm.leads.filter.status")} htmlFor={fieldId("status")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("status")}
                testId="crm-lead-filter-status"
                value={list.filters.status}
                onChange={(value) => list.setFilters({ status: value })}
                options={dictionaries.options("LeadStatus")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.source")} htmlFor={fieldId("source")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("source")}
                testId="crm-lead-filter-source"
                value={list.filters.source}
                onChange={(value) => list.setFilters({ source: value })}
                options={sourceOptions}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.priority")} htmlFor={fieldId("priority")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("priority")}
                testId="crm-lead-filter-priority"
                value={list.filters.priority}
                onChange={(value) => list.setFilters({ priority: value })}
                options={dictionaries.options("LeadPriority")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.temperature")} htmlFor={fieldId("temperature")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("temperature")}
                testId="crm-lead-filter-temperature"
                value={list.filters.temperature}
                onChange={(value) => list.setFilters({ temperature: value })}
                options={dictionaries.options("LeadTemperature")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.team")} htmlFor={fieldId("team")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("team")}
                testId="crm-lead-filter-team"
                value={list.filters.team}
                onChange={(value) => list.setFilters({ team: value })}
                options={teamOptions}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.purchaseTimeline")} htmlFor={fieldId("purchase_timeline")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("purchase_timeline")}
                testId="crm-lead-filter-purchase_timeline"
                value={list.filters.purchase_timeline}
                onChange={(value) => list.setFilters({ purchase_timeline: value })}
                options={dictionaries.options("PurchaseTimeline")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.financingType")} htmlFor={fieldId("financing_type")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("financing_type")}
                testId="crm-lead-filter-financing_type"
                value={list.filters.financing_type}
                onChange={(value) => list.setFilters({ financing_type: value })}
                options={dictionaries.options("FinancingType")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField
            label={t("crm.leads.filter.assignedTo")}
            htmlFor={fieldId("assigned_to")}
            hint={t("crm.leads.filter.idPlaceholder")}
          >
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("assigned_to")}
                data-testid="crm-lead-filter-assigned_to"
                type="text"
                className="crm-focusable"
                value={list.filters.assigned_to}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ assigned_to: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField
            label={t("crm.leads.filter.project")}
            htmlFor={fieldId("preferred_project")}
            hint={t("crm.leads.filter.idPlaceholder")}
          >
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("preferred_project")}
                data-testid="crm-lead-filter-preferred_project"
                type="text"
                className="crm-focusable"
                value={list.filters.preferred_project}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ preferred_project: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField
            label={t("crm.leads.filter.budgetMin")}
            htmlFor={fieldId("budget_min")}
            hint={t("crm.leads.filter.budgetHint")}
          >
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("budget_min")}
                data-testid="crm-lead-filter-budget_min"
                type="text"
                inputMode="decimal"
                className="crm-focusable"
                value={list.filters.budget_min}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ budget_min: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.budgetMax")} htmlFor={fieldId("budget_max")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("budget_max")}
                data-testid="crm-lead-filter-budget_max"
                type="text"
                inputMode="decimal"
                className="crm-focusable"
                value={list.filters.budget_max}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ budget_max: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.followUpAfter")} htmlFor={fieldId("follow_after")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("follow_after")}
                data-testid="crm-lead-filter-next_follow_up_after"
                type="date"
                className="crm-focusable"
                value={list.filters.next_follow_up_after}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ next_follow_up_after: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.followUpBefore")} htmlFor={fieldId("follow_before")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("follow_before")}
                data-testid="crm-lead-filter-next_follow_up_before"
                type="date"
                className="crm-focusable"
                value={list.filters.next_follow_up_before}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ next_follow_up_before: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.createdAfter")} htmlFor={fieldId("created_after")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("created_after")}
                data-testid="crm-lead-filter-created_after"
                type="date"
                className="crm-focusable"
                value={list.filters.created_after}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ created_after: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.leads.filter.createdBefore")} htmlFor={fieldId("created_before")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("created_before")}
                data-testid="crm-lead-filter-created_before"
                type="date"
                className="crm-focusable"
                value={list.filters.created_before}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ created_before: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>
        </CrmFilters>

        {/*
          *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА ФИЛТР ВОБАСТА АСТ ***
          `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад.
          Матни доимии «ҳанӯз lead нест» ҳангоми филтри фаъол дурӯғ мебуд:
          рӯйхат холӣ НЕСТ, танҳо ин филтр чизе намеёбад.
          Бинобар ин ҳамон ифодаи `filtered` матнро низ интихоб мекунад ва
          тугмаи «Lead-и нав» дар ин ҳолат пинҳон мешавад — вагарна он
          холӣ будани пойгоҳро тасдиқ мекард.
        */}
        <CrmDataTable<LeadListItem>
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          caption={t("crm.leads.title")}
          loading={list.loading}
          error={list.error === null ? null : errors.message(list.error)}
          onRetry={list.reload}
          ordering={list.filters.ordering === "" ? null : list.filters.ordering}
          onOrderingChange={(ordering) => list.setFilters({ ordering })}
          filtered={list.hasActiveFilters}
          emptyTitle={
            list.hasActiveFilters
              ? t("crm.leads.empty.filteredTitle")
              : t("crm.leads.empty.title")
          }
          emptyHint={
            list.hasActiveFilters ? t("crm.leads.empty.filteredHint") : t("crm.leads.empty.hint")
          }
          emptyAction={
            list.hasActiveFilters || !canCreate ? null : (
              <Link href={leadRoutes.create} className="bh-btn crm-focusable" data-variant="secondary">
                <IconAdd size={16} />
                {t("crm.leads.new")}
              </Link>
            )
          }
        />

        <CrmPagination
          page={list.page}
          pageSize={list.pageSize}
          count={list.count}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          disabled={list.loading}
        />
      </div>
    </CrmPermissionGuard>
  );
}
