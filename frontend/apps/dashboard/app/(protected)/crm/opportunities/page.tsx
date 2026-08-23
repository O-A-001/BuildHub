"use client";

// Рӯйхати deal-ҳо — `/crm/opportunities`.
//
// Ҳамаи филтрҳо дар URL зиндагӣ мекунанд (`useCrmList`): рӯйхати филтршуда ба
// ҳамкор фиристода мешавад, тугмаи «бозгашт»-и браузер кор мекунад ва навсозии
// саҳифа интихоби корбарро несту нобуд намекунад.
//
// ИҶОЗАТ ду сатҳ дорад ва ҳарду лозиманд:
//   * `CrmPermissionGuard` тамоми саҳифаро мебандад — бе `crm_opportunity.view`
//     он умуман render намешавад ва ҳеҷ дархост намеравад;
//   * тугмаи «Deal-и нав» алоҳида санҷида мешавад — дидан ва сохтан ду ҳуқуқи
//     гуногунанд.
// Ҳарду танҳо ба НАМОИШ дахл доранд; ҳимояи воқеӣ дар худи endpoint аст.
//
// Роҳи ноншикаста ин ҷо НЕСТ: онро қабати `/crm` як маротиба барои тамоми
// бахш render мекунад ва такрори он ду навори якхела медод.

import { useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { OpportunityListItem, Paginated } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmPageHeader,
  CrmPagination,
  CrmPermissionGuard,
  countActiveFilters,
  useCrmDictionaries,
  useCrmError,
  useCrmList,
} from "../../../features/crm/shared";
import {
  OPPORTUNITY_ENUMS,
  OPPORTUNITY_LIST_DEFAULTS,
  OPPORTUNITY_PERMISSIONS,
  OpportunityFilterPanel,
  OpportunityTable,
  opportunityNewHref,
  toOpportunityFilters,
  type OpportunityListFilterValues,
} from "../../../features/crm/opportunities";

export default function OpportunitiesPage() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const crmError = useCrmError();
  const dictionaries = useCrmDictionaries();

  // Hook-ҳо ҲАМЕША иҷро мешаванд — `CrmPermissionGuard` танҳо ба render дахл
  // дорад. Бе ин `enabled` саҳифа ба корбари бе иҷозат ҳам дархост мефиристод
  // ва сервер 403 бармегардонд: трафики бефоида ва сатри нолозим дар log.
  const canView = hasPermission(OPPORTUNITY_PERMISSIONS.view);

  const list = useCrmList<OpportunityListItem, OpportunityListFilterValues>({
    defaults: OPPORTUNITY_LIST_DEFAULTS,
    enabled: canView,
    fetch: (params): Promise<Paginated<OpportunityListItem>> =>
      client.crm.opportunities.list(toOpportunityFilters(params)),
  });

  const statusOptions = useMemo(
    () => dictionaries.options(OPPORTUNITY_ENUMS.status),
    [dictionaries]
  );
  const priorityOptions = useMemo(
    () => dictionaries.options(OPPORTUNITY_ENUMS.priority),
    [dictionaries]
  );
  const activeStages = useMemo(
    () => dictionaries.data.dealStages.filter((stage) => stage.is_active),
    [dictionaries.data.dealStages]
  );
  const activeTeams = useMemo(
    () => dictionaries.data.salesTeams.filter((team) => team.is_active),
    [dictionaries.data.salesTeams]
  );

  // Шумораи филтрҳои ФАЪОЛ — ҳамон қоида, ки `useCrmList.hasActiveFilters`
  // истифода мебарад, вале бо рақам: `<summary>`-и панел онро нишон медиҳад.
  // Қиёс аз худи hook гирифта мешавад, вагарна ин ҷо нусхаи дуюми қоида
  // мемонд ва `ordering` боз ҳамчун «филтр» шумурда мешуд.
  const activeFilterCount = useMemo(
    () => countActiveFilters(list.filters, OPPORTUNITY_LIST_DEFAULTS),
    [list.filters]
  );

  const createButton = (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.create} fallback={null}>
      <Link href={opportunityNewHref()} className="bh-btn crm-focusable" data-variant="primary">
        {t("crm.opportunities.new")}
      </Link>
    </CrmPermissionGuard>
  );

  return (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.opportunities.title")}
          subtitle={t("crm.opportunities.subtitle")}
          actions={createButton}
        />

        <OpportunityFilterPanel
          values={list.filters}
          onChange={list.setFilters}
          onClear={list.clearFilters}
          activeCount={activeFilterCount}
          disabled={list.loading}
          stages={activeStages}
          teams={activeTeams}
          statusOptions={statusOptions}
          priorityOptions={priorityOptions}
        />

        <OpportunityTable
          rows={list.items}
          loading={list.loading}
          error={list.error === null ? null : crmError.message(list.error)}
          onRetry={list.reload}
          ordering={list.filters.ordering}
          onOrderingChange={(ordering) => list.setFilters({ ordering })}
          filtered={list.hasActiveFilters}
          staleFilterActive={list.filters.stale}
          staleDays={list.filters.stale_days}
          emptyAction={createButton}
        />

        <CrmPagination
          page={list.page}
          pageSize={list.pageSize}
          count={list.count}
          disabled={list.loading}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
        />
      </div>
    </CrmPermissionGuard>
  );
}
