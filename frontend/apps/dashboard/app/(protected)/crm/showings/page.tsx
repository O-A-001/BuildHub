"use client";

// Рӯйхати НАМОИШҲОИ ОБЪЕКТ.
//
// СЕ ҚАРОРИ АСОСӢ:
//
// 1. Филтрҳо ва тартиб дар URL — пайванди рӯйхати филтршуда ба ҳамкор
//    фиристода мешавад ва тугмаи «бозгашт» кор мекунад.
//
// 2. Сана дар минтақаи ШИРКАТ ҳисоб ва нишон дода мешавад — ҳамон минтақае, ки
//    тақвим истифода мебарад. Вагарна намоиши соати 23:30 дар ду экран ду сана
//    мегирифт.
//
// 3. Дар сатри ҷадвал ягон тугмаи амал НЕСТ: ҳар амал ба `allowed-actions`-и
//    ҳамон сатр такя мекунад ва дархости алоҳида мехоҳад. Амалҳо дар саҳифаи
//    тафсилот ҷамъанд.

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { CrmShowingListItem, Project } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmFilters,
  CrmLoadingState,
  CrmPageHeader,
  CrmPagination,
  CrmSearchInput,
  CrmStatusBadge,
  type CrmColumn,
} from "../../../features/crm/shared/components";
import { checkboxStyle } from "../../../features/crm/shared/components/styles";
import { useCrmError } from "../../../features/crm/shared/errors";
import {
  useCrmDictionaries,
  useCrmList,
  useCrmQuery,
  useCrmRealtimeEvent,
} from "../../../features/crm/shared/hooks";
import { CrmPermissionGuard } from "../../../features/crm/shared/stateful";
import { LabeledField } from "../../../components/unit/ui";
import { CrmUserSelect } from "../../../features/crm/activities/pickers";
import { useCompanyTimeZone } from "../../../features/crm/calendar/useCompanyTimeZone";
import { ZonedDateTime } from "../../../features/crm/calendar/ZonedDateTime";
import {
  SHOWING_FILTER_DEFAULTS,
  SHOWING_PERMISSIONS,
  SHOWING_SORT_FIELDS,
  buildShowingParams,
  showingHref,
  type ShowingFilterValues,
} from "../../../features/crm/showings/constants";
import { ShowingCreateDialog } from "../../../features/crm/showings/ShowingDialogs";
import { ShowingWarnings } from "../../../features/crm/showings/ShowingWarnings";
import { useShowingCreateContext } from "../../../features/crm/showings/useShowingCreateContext";
import type { CrmShowingWarning } from "@buildhub/types";

export default function CrmShowingsRoute() {
  const { t } = useLocale();
  return (
    <CrmPermissionGuard permission={SHOWING_PERMISSIONS.view}>
      <Suspense fallback={<CrmLoadingState variant="panel" label={t("crm.common.loading")} />}>
        <ShowingsPage />
      </Suspense>
    </CrmPermissionGuard>
  );
}

function ShowingsPage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const dictionaries = useCrmDictionaries();
  const { timeZone } = useCompanyTimeZone();

  const [createOpen, setCreateOpen] = useState(false);
  const [warnings, setWarnings] = useState<readonly CrmShowingWarning[]>([]);

  // Контексти «намоиши нав» аз query string (масалан аз экрани интихоби объект).
  // Диалог ТАНҲО баъди омадани номҳо кушода мешавад — ниг. шарҳи худи hook.
  const createContext = useShowingCreateContext();
  const contextReady = createContext.requested && createContext.ready;
  useEffect(() => {
    if (contextReady) setCreateOpen(true);
  }, [contextReady]);

  const list = useCrmList<CrmShowingListItem, ShowingFilterValues>({
    defaults: SHOWING_FILTER_DEFAULTS,
    fetch: (params, signal) => {
      void signal;
      return client.crm.showings.list(
        buildShowingParams(params, params.page, params.page_size, timeZone)
      );
    },
  });

  const { reload } = list;
  useCrmRealtimeEvent("showing.", reload);

  // Лоиҳаҳо барои филтр — рӯйхати хурди Phase 2, методи тайёр дорад.
  const projects = useCrmQuery<readonly Project[]>(
    (signal) => {
      void signal;
      return client.projects({ page_size: 200 }).then((page) => page.results);
    },
    { deps: [] }
  );

  const statuses = dictionaries.options("showing");

  const columns: ReadonlyArray<CrmColumn<CrmShowingListItem>> = useMemo(
    () => [
      {
        key: "unit",
        header: t("crm.showings.field.unit"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <Link href={showingHref(row.id)} className="crm-focusable">
              {row.unit_number === "" ? t("crm.showings.untitled") : row.unit_number}
            </Link>
            <span className="muted" style={{ fontSize: 12 }}>
              {row.project_name}
            </span>
          </span>
        ),
      },
      {
        key: "contact",
        header: t("crm.showings.field.contact"),
        render: (row) =>
          row.contact_name === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <Link href={`/crm/contacts/${row.contact}`} className="crm-focusable">
              {row.contact_name}
            </Link>
          ),
      },
      {
        key: "status",
        header: t("crm.showings.field.status"),
        sortable: true,
        sortField: SHOWING_SORT_FIELDS.status,
        render: (row) => (
          <CrmStatusBadge code={row.status} label={dictionaries.label("showing", row.status)} />
        ),
      },
      {
        key: "schedule",
        header: t("crm.showings.field.schedule"),
        sortable: true,
        sortField: SHOWING_SORT_FIELDS.scheduledStart,
        render: (row) => (
          <ZonedDateTime
            value={row.scheduled_start}
            to={row.scheduled_end}
            timeZone={timeZone}
          />
        ),
      },
      {
        key: "agent",
        header: t("crm.showings.field.agent"),
        hideOnMobile: true,
        render: (row) =>
          row.agent_name === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            row.agent_name
          ),
      },
      {
        key: "location",
        header: t("crm.showings.field.location"),
        hideOnMobile: true,
        render: (row) =>
          row.meeting_location === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            row.meeting_location
          ),
      },
      {
        key: "deal",
        header: t("crm.showings.field.opportunity"),
        hideOnMobile: true,
        render: (row) =>
          row.opportunity === null ? (
            <span className="muted">{t("crm.common.none")}</span>
          ) : (
            <Link href={`/crm/opportunities/${row.opportunity}`} className="crm-focusable">
              {row.opportunity_title === ""
                ? t("crm.showings.field.opportunity")
                : row.opportunity_title}
            </Link>
          ),
      },
    ],
    [dictionaries, t, timeZone]
  );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.showings.title")}
        subtitle={t("crm.showings.subtitle")}
        actions={
          <CrmPermissionGuard permission={SHOWING_PERMISSIONS.create} fallback={null}>
            <button type="button" className="bh-btn crm-focusable" data-variant="primary" onClick={() => setCreateOpen(true)}>
              <IconAdd size={16} />
              {t("crm.showings.action.create")}
            </button>
          </CrmPermissionGuard>
        }
      />

      <ShowingWarnings warnings={warnings} onDismiss={() => setWarnings([])} />

      <CrmFilters
        activeCount={countActiveFilters(list.filters)}
        onClear={list.clearFilters}
        toolbar={
          <CrmSearchInput
            value={list.filters.search}
            onChange={(value) => list.setFilters({ search: value })}
          />
        }
      >
        <LabeledField label={t("crm.showings.filter.status")} htmlFor="showing-filter-status">
          <select
            id="showing-filter-status"
            value={list.filters.status}
            onChange={(event) => list.setFilters({ status: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {statuses.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </LabeledField>

        <LabeledField label={t("crm.showings.filter.project")} htmlFor="showing-filter-project">
          <select
            id="showing-filter-project"
            value={list.filters.project}
            onChange={(event) => list.setFilters({ project: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {(projects.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </LabeledField>

        {/*
          Агент интихобкунандаи ХУДРО дорад (`CrmUserSelect`), на `LabeledField`:
          рӯйхат аз `/memberships/` меояд ва ҳангоми набудани иҷозат бо матни
          фаҳмо ғайрифаъол мешавад.
        */}
        <CrmUserSelect
          id="showing-filter-agent"
          label={t("crm.showings.filter.agent")}
          value={list.filters.assigned_agent}
          onChange={(value) => list.setFilters({ assigned_agent: value })}
          emptyLabel={t("crm.common.all")}
        />

        <LabeledField label={t("crm.showings.filter.dateFrom")} htmlFor="showing-filter-from">
          <input
            id="showing-filter-from"
            type="date"
            value={list.filters.date_from}
            onChange={(event) => list.setFilters({ date_from: event.target.value })}
          />
        </LabeledField>

        <LabeledField label={t("crm.showings.filter.dateTo")} htmlFor="showing-filter-to">
          <input
            id="showing-filter-to"
            type="date"
            value={list.filters.date_to}
            onChange={(event) => list.setFilters({ date_to: event.target.value })}
          />
        </LabeledField>

        <LabeledField label={t("crm.showings.filter.upcoming")} htmlFor="showing-filter-upcoming">
          <input
            id="showing-filter-upcoming"
            type="checkbox"
            style={checkboxStyle}
            checked={list.filters.upcoming === "true"}
            onChange={(event) => list.setFilters({ upcoming: event.target.checked ? "true" : "" })}
          />
        </LabeledField>
      </CrmFilters>

      <CrmDataTable
        columns={columns}
        rows={list.items}
        rowKey={(row) => row.id}
        caption={t("crm.showings.listCaption")}
        loading={list.loading}
        error={list.error === null || list.error === undefined ? null : message(list.error)}
        onRetry={list.reload}
        ordering={list.filters.ordering === "" ? null : list.filters.ordering}
        onOrderingChange={(ordering) => list.setFilters({ ordering })}
        filtered={list.hasActiveFilters}
        emptyTitle={
          list.hasActiveFilters
            ? t("crm.showings.empty.filteredTitle")
            : t("crm.showings.empty.title")
        }
        emptyHint={
          list.hasActiveFilters
            ? t("crm.showings.empty.filteredHint")
            : t("crm.showings.empty.hint")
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

      <ShowingCreateDialog
        open={createOpen}
        timeZone={timeZone}
        initialContact={createContext.contact}
        initialUnit={createContext.unit}
        initialLead={createContext.lead}
        initialOpportunity={createContext.opportunity}
        onDone={(result) => {
          setCreateOpen(false);
          setWarnings(result.warnings);
          list.reload();
        }}
        onStale={() => list.reload()}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}

/** Шумораи филтрҳои ФАЪОЛ (бе тартиб ва бе матни ҷустуҷӯ). */
function countActiveFilters(values: ShowingFilterValues): number {
  const ignored = new Set(["ordering", "search"]);
  let count = 0;
  for (const [key, value] of Object.entries(values)) {
    if (ignored.has(key)) continue;
    if (value !== "") count += 1;
  }
  return count;
}
