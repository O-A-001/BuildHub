"use client";

// `/executive/risks` — феҳристи хавф (Phase 10.5, §48, §53, §58).
//
// *** ХОНИШ `executive.view`, НАВИШТАН `executive.manage_risks` ***
// Феҳрист ба ҳар соҳиби `executive.view` кушода аст (сатрҳои `restricted`-ро
// худи backend аз queryset мебарорад — §108). Тугмаҳои «Хавфи нав» ва
// «Пешниҳоди системавӣ» бе коди дуюм УМУМАН render намешаванд.
//
// *** ФИЛТРҲО ДАР URL ***
// `useExecutiveList` ҳолатро дар query string нигоҳ медорад: роҳбар суроғаро
// ба ҳамкор мефиристад ва он ҲАМОН рӯйхатро мебинад. Ҳар филтр АЙНАН ба
// `ExecutiveRiskViewSet.filterset_fields` мувофиқ аст — филтри ихтироъшуда
// хомӯшона сарфи назар мешуд ва корбар «филтри кор накарда»-ро медид.
//
// *** ЧАРО СУТУНИ `exposure` МАТН ДОРАД, НА ТАНҲО РАНГ ***
// §28: ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Сатҳ ҳамчун нишонаи МАТНӢ
// (`ExecutiveStatusBadge`) меояд ва `exposure` рақами ҷудо аст.

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveRisk,
  ExecutiveRiskCategory,
  Paginated,
} from "@buildhub/types";
import { RISK_LEVELS, RISK_SOURCES, RISK_STATUSES } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_PERMISSIONS,
  ExecutiveFilterBar,
  ExecutiveFilterField,
  ExecutivePageHeader,
  ExecutivePagination,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  RISK_STATUS_TONES,
  RISK_TONES,
  RISK_FILTER_DEFAULTS,
  controlStyle,
  countText,
  dateText,
  executiveRoutes,
  panelStyle,
  toQuery,
  useExecutiveError,
  useExecutiveList,
  useExecutiveMutation,
  useExecutiveQuery,
  withSignal,
  type ExecutiveColumn,
  type RiskFilterValues,
} from "../shared";
import { ExecutiveSubnav } from "../overview";

export function ExecutiveRisksView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.manageRisks);
  const [suggested, setSuggested] = useState<number | null>(null);

  /**
   * Луғати категория. `list` -и backend онро LAZILY seed мекунад, бинобар ин
   * ҳатто ширкати нав рӯйхати холии филтрро намебинад.
   */
  const categories = useExecutiveQuery<Paginated<ExecutiveRiskCategory>>(
    (signal) => withSignal(signal, () => client.executive.riskCategories.list()),
    { deps: [], keepPreviousData: true }
  );

  const list = useExecutiveList<ExecutiveRisk, RiskFilterValues>({
    defaults: RISK_FILTER_DEFAULTS,
    fetch: (params, signal) =>
      withSignal(signal, () => client.executive.risks.list(toQuery(params))),
  });

  const suggest = useExecutiveMutation(() => client.executive.risks.suggest(), {
    onSuccess: (created: ExecutiveRisk[]) => {
      setSuggested(created.length);
      list.reload();
    },
  });

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of categories.data?.results ?? []) map.set(row.id, row.name);
    return map;
  }, [categories.data]);

  const columns: ExecutiveColumn<ExecutiveRisk>[] = [
    {
      key: "title",
      header: t("executive.risks.name"),
      render: (row) => (
        <Link href={executiveRoutes.risk(row.id)} className="bhx-focusable">
          {row.title}
        </Link>
      ),
    },
    {
      key: "category",
      header: t("executive.risks.category"),
      hideOnMobile: true,
      // Номи сатри луғат афзалият дорад (ширкат метавонад онро тағйир диҳад);
      // танҳо агар луғат ҳанӯз наомада бошад, тарҷумаи коди системавӣ меояд.
      render: (row) =>
        categoryName.get(row.category) ??
        t(`${EXECUTIVE_NAMESPACES.riskCategory}.${row.category_code}`),
    },
    {
      key: "level",
      header: t("executive.risks.level"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.level}
          namespace={EXECUTIVE_NAMESPACES.riskLevel}
          toneMap={RISK_TONES}
        />
      ),
    },
    {
      key: "exposure",
      header: t("executive.risks.exposure"),
      numeric: true,
      render: (row) => countText(locale, row.exposure),
    },
    {
      key: "status",
      header: t("executive.risks.status"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.status}
          namespace={EXECUTIVE_NAMESPACES.riskStatus}
          toneMap={RISK_STATUS_TONES}
        />
      ),
    },
    {
      key: "source",
      header: t("executive.risks.source"),
      hideOnMobile: true,
      render: (row) => t(`${EXECUTIVE_NAMESPACES.riskSource}.${row.source}`),
    },
    {
      key: "due_date",
      header: t("executive.risks.dueDate"),
      hideOnMobile: true,
      render: (row) => dateText(locale, row.due_date),
    },
    {
      key: "open_mitigations",
      header: t("executive.risks.openMitigations"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(locale, row.open_mitigations),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.risks.title")}
        subtitle={t("executive.risks.subtitle")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.risks.title") },
        ]}
        actions={
          <>
            <Link href={executiveRoutes.riskMatrix} className="bhx-focusable">
              {t("executive.risks.openMatrix")}
            </Link>
            {canManage ? (
              <>
                <Link href={executiveRoutes.riskNew} className="bhx-focusable">
                  {t("executive.risks.create")}
                </Link>
                <button
                  type="button"
                  className="bhx-focusable"
                  disabled={suggest.loading}
                  onClick={() => void suggest.mutate()}
                >
                  {t("executive.risks.suggest")}
                </button>
              </>
            ) : null}
          </>
        }
      />

      <ExecutiveSubnav />

      {canManage ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("executive.risks.suggestHint")}
        </p>
      ) : null}

      {suggested === null ? null : (
        <p role="status" style={{ margin: 0 }}>
          {suggested === 0
            ? t("executive.risks.suggestEmpty")
            : `${t("executive.risks.suggestCreated")}: ${countText(locale, suggested)}`}
        </p>
      )}

      {suggest.error === null ? null : (
        <p role="alert" style={{ margin: 0 }}>
          {errors.message(suggest.error)}
        </p>
      )}

      <ExecutiveFilterBar
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ExecutiveFilterField
            label={t("executive.common.field.search")}
            htmlFor="executive-risk-search"
          >
            {() => (
              <input
                id="executive-risk-search"
                type="search"
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
                style={controlStyle(false)}
              />
            )}
          </ExecutiveFilterField>
        }
      >
        <ExecutiveFilterField
          label={t("executive.risks.status")}
          htmlFor="executive-risk-status"
        >
          {() => (
            <select
              id="executive-risk-status"
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.risks.allStatuses")}</option>
              {RISK_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.riskStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField label={t("executive.risks.level")} htmlFor="executive-risk-level">
          {() => (
            <select
              id="executive-risk-level"
              value={list.filters.level}
              onChange={(event) => list.setFilters({ level: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.risks.allLevels")}</option>
              {RISK_LEVELS.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.riskLevel}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField
          label={t("executive.risks.category")}
          htmlFor="executive-risk-category"
        >
          {() => (
            <select
              id="executive-risk-category"
              value={list.filters.category}
              onChange={(event) => list.setFilters({ category: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.risks.allCategories")}</option>
              {(categories.data?.results ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField label={t("executive.risks.source")} htmlFor="executive-risk-source">
          {() => (
            <select
              id="executive-risk-source"
              value={list.filters.source}
              onChange={(event) => list.setFilters({ source: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.risks.allSources")}</option>
              {RISK_SOURCES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.riskSource}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        {/* Лоиҳа ҳамчун ID дода мешавад — рӯйхати лоиҳаҳо дар ин экран бор
            карда намешавад (§95: ҳеҷ дархости зиёдатӣ), бинобар ин майдони
            матнӣ бо шарҳи ошкор. */}
        <ExecutiveFilterField
          label={t("executive.risks.project")}
          htmlFor="executive-risk-project"
          hint={t("executive.risks.allProjects")}
        >
          {({ describedBy }) => (
            <input
              id="executive-risk-project"
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
              style={controlStyle(false)}
            />
          )}
        </ExecutiveFilterField>
      </ExecutiveFilterBar>

      <div className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ExecutiveSectionState
          loading={list.loading}
          error={list.error}
          errorMessage={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          forbidden={errors.isForbidden(list.error)}
          onRetry={list.reload}
          empty={!list.loading && list.items.length === 0}
          emptyVariant={list.hasActiveFilters ? "noResults" : "empty"}
          emptyTitle={list.hasActiveFilters ? undefined : t("executive.risks.empty")}
        >
          <ExecutiveTable
            caption={t("executive.risks.title")}
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            loading={list.loading}
          />
          <ExecutivePagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </ExecutiveSectionState>
      </div>
    </div>
  );
}
