"use client";

// Рӯйхати ФАЪОЛИЯТҲО — саҳифаи асосии кори ҳаррӯзаи агент.
//
// СЕ ҚАРОРИ АСОСӢ:
//
// 1. НАМУДҲО (Ҳама / Вазифаҳои ман / Имрӯз / ...) филтри ПЕШФАРЗ мебошанд, на
//    режими алоҳида. Онҳо дар URL мемонанд, бинобар ин пайванд ба ҳамкор
//    фиристода мешавад ва тугмаи «бозгашт» кор мекунад. Мантиқи «намуд ->
//    филтр» дар `../../../features/crm/activities/constants` аст ва бе render
//    санҷида мешавад.
//
// 2. МИНТАҚАИ ВАҚТ — аз ШИРКАТ. Марзи «имрӯз» ва ҳар сана дар минтақаи ширкат
//    ҳисоб мешавад, вагарна агенти дар сафар «имрӯз»-и дигарро медид. Ҳамон
//    минтақа дар тақвим ва дар намоишҳо истифода мешавад.
//
// 3. ҲЕҶ ГУЗАРИШ ДАР САТРИ ҶАДВАЛ. Тугмаҳои амал танҳо дар саҳифаи тафсилот
//    ҳастанд, зеро онҳо ба `allowed-actions`-и ҳамон сатр такя мекунанд ва
//    дархости алоҳида мехоҳанд. Ҷадвали 25-сатра 25 дархост намефиристад.

import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { CrmActivityListItem } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmFilters,
  CrmLoadingState,
  CrmPageHeader,
  CrmPagination,
  CrmPriorityBadge,
  CrmSearchInput,
  CrmStatusBadge,
  crmColors,
  type CrmColumn,
} from "../../../features/crm/shared/components";
import { checkboxStyle } from "../../../features/crm/shared/components/styles";
import { useCrmError } from "../../../features/crm/shared/errors";
import {
  useCrmDictionaries,
  useCrmList,
  useCrmRealtimeEvent,
} from "../../../features/crm/shared/hooks";
import { CrmPermissionGuard } from "../../../features/crm/shared/stateful";
import { LabeledField } from "../../../components/unit/ui";
import { useCompanyTimeZone } from "../../../features/crm/calendar/useCompanyTimeZone";
import { ZonedDateTime } from "../../../features/crm/calendar/ZonedDateTime";
import {
  ACTIVITY_FILTER_DEFAULTS,
  ACTIVITY_SORT_FIELDS,
  ACTIVITY_VIEWS,
  activityQueryEnabled,
  activityTypeOptions,
  activityViewLabelKey,
  activityViewStatus,
  buildActivityParams,
  isActivityView,
  type ActivityFilterValues,
} from "../../../features/crm/activities/constants";
import { ActivityCreateDialog } from "../../../features/crm/activities/ActivityDialogs";
import { NotesPanel } from "../../../features/crm/activities/NotesPanel";

export default function CrmActivitiesRoute() {
  const { t } = useLocale();
  return (
    <CrmPermissionGuard permission="crm_activity.view">
      {/* `useCrmList` -> `useSearchParams`, бинобар ин сарҳади Suspense ҳатмист. */}
      <Suspense fallback={<CrmLoadingState variant="panel" label={t("crm.common.loading")} />}>
        <ActivitiesPage />
      </Suspense>
    </CrmPermissionGuard>
  );
}

function ActivitiesPage() {
  const { t } = useLocale();
  const { client, me } = useAuth();
  const { message } = useCrmError();
  const dictionaries = useCrmDictionaries();
  const { timeZone } = useCompanyTimeZone();

  const [createOpen, setCreateOpen] = useState(false);

  const currentUserId = me?.user.id ?? null;

  // `enabled` ПЕШ аз `useCrmList` лозим аст, вале филтрҳо аз ҳамон hook меоянд —
  // бинобар ин ду калиди зарурӣ мустақиман аз URL хонда мешаванд. Ҳамон
  // сарчашмаи ҳақиқат (`useSearchParams`), танҳо як қадам барвақттар.
  const searchParams = useSearchParams();
  const enabled = activityQueryEnabled(
    {
      ...ACTIVITY_FILTER_DEFAULTS,
      view: searchParams.get("view") ?? ACTIVITY_FILTER_DEFAULTS.view,
      assigned_to: searchParams.get("assigned_to") ?? "",
    },
    { currentUserId }
  );

  const list = useCrmList<CrmActivityListItem, ActivityFilterValues>({
    defaults: ACTIVITY_FILTER_DEFAULTS,
    enabled,
    fetch: (params, signal) => {
      void signal;
      return client.crm.activities.list(
        buildActivityParams(params, params.page, params.page_size, {
          timeZone,
          currentUserId,
          now: Date.now(),
        })
      );
    },
  });

  const { reload } = list;

  // Realtime — BEST EFFORT: агар socket набошад, саҳифа ба ҳар ҳол кор мекунад.
  useCrmRealtimeEvent("activity.", reload);

  const statuses = dictionaries.options("activity");
  const priorities = dictionaries.options("LeadPriority");
  // Навъи фаъолият бо UUID филтр мешавад, на бо код — ниг. `activityTypeOptions`.
  const activityTypes = useMemo(
    () => activityTypeOptions(dictionaries.data.activityTypes),
    [dictionaries.data.activityTypes]
  );

  // Намуде, ки коди ҳолати он дар мета нест, НИШОН ДОДА НАМЕШАВАД: вагарна
  // корбар танбае мезад, ки ҳамеша рӯйхати холӣ медод.
  const knownStatusCodes = useMemo(
    () => new Set(statuses.map((item) => item.value)),
    [statuses]
  );
  const views = useMemo(
    () =>
      ACTIVITY_VIEWS.filter((view) => {
        const code = activityViewStatus(view);
        if (code === null) return true;
        // То боркунии луғат ҳанӯз чизе намедонем — намудро пинҳон намекунем.
        return !dictionaries.ready || knownStatusCodes.has(code);
      }),
    [dictionaries.ready, knownStatusCodes]
  );

  const currentView = isActivityView(list.filters.view) ? list.filters.view : "all";

  const { setFilters } = list;
  const setView = useCallback((view: string) => setFilters({ view }), [setFilters]);

  const columns: ReadonlyArray<CrmColumn<CrmActivityListItem>> = useMemo(
    () => [
      {
        key: "subject",
        header: t("crm.activities.field.subject"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <Link href={`/crm/activities/${row.id}`} className="crm-focusable">
              {row.subject === "" ? t("crm.activities.untitled") : row.subject}
            </Link>
            <span className="muted" style={{ fontSize: 12 }}>
              {row.activity_type_name === ""
                ? dictionaries.label("activityType", row.activity_type_code)
                : row.activity_type_name}
            </span>
          </span>
        ),
      },
      {
        key: "status",
        header: t("crm.activities.field.status"),
        sortable: true,
        sortField: ACTIVITY_SORT_FIELDS.status,
        render: (row) => (
          <span className="row" style={{ gap: 6 }}>
            <CrmStatusBadge code={row.status} label={dictionaries.label("activity", row.status)} />
            {row.is_overdue ? (
              <CrmStatusBadge label={t("crm.activities.badge.overdue")} tone="danger" />
            ) : null}
            {row.is_private ? (
              <CrmStatusBadge label={t("crm.activities.badge.private")} tone="warning" />
            ) : null}
          </span>
        ),
      },
      {
        key: "priority",
        header: t("crm.activities.field.priority"),
        sortable: true,
        sortField: ACTIVITY_SORT_FIELDS.priority,
        hideOnMobile: true,
        render: (row) => (
          <CrmPriorityBadge
            code={row.priority}
            label={dictionaries.label("LeadPriority", row.priority)}
          />
        ),
      },
      {
        key: "scheduled",
        header: t("crm.activities.field.schedule"),
        sortable: true,
        sortField: ACTIVITY_SORT_FIELDS.scheduledStart,
        render: (row) => (
          <ZonedDateTime
            value={row.scheduled_start}
            to={row.scheduled_end}
            timeZone={timeZone}
            tone={row.is_overdue ? "danger" : "default"}
          />
        ),
      },
      {
        key: "assignee",
        header: t("crm.activities.field.assignedTo"),
        hideOnMobile: true,
        render: (row) =>
          row.assigned_to_name === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            row.assigned_to_name
          ),
      },
      {
        key: "links",
        header: t("crm.activities.field.links"),
        hideOnMobile: true,
        render: (row) => (
          <span className="stack" style={{ gap: 2, fontSize: 12 }}>
            {row.contact !== null ? (
              <Link href={`/crm/contacts/${row.contact}`} className="crm-focusable">
                {row.contact_name === "" ? t("crm.activities.field.contact") : row.contact_name}
              </Link>
            ) : null}
            {row.lead !== null ? (
              <Link href={`/crm/leads/${row.lead}`} className="crm-focusable">
                {row.lead_title === "" ? t("crm.activities.field.lead") : row.lead_title}
              </Link>
            ) : null}
            {row.opportunity !== null ? (
              <Link href={`/crm/opportunities/${row.opportunity}`} className="crm-focusable">
                {row.opportunity_title === ""
                  ? t("crm.activities.field.opportunity")
                  : row.opportunity_title}
              </Link>
            ) : null}
            {row.contact === null && row.lead === null && row.opportunity === null ? (
              <span className="muted">{t("crm.common.none")}</span>
            ) : null}
          </span>
        ),
      },
    ],
    [dictionaries, t, timeZone]
  );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.activities.title")}
        subtitle={t("crm.activities.subtitle")}
        actions={
          <CrmPermissionGuard permission="crm_activity.create" fallback={null}>
            <button type="button" className="bh-btn crm-focusable" data-variant="primary" onClick={() => setCreateOpen(true)}>
              <IconAdd size={16} />
              {t("crm.activities.action.create")}
            </button>
          </CrmPermissionGuard>
        }
      />

      <div className="row" role="group" aria-label={t("crm.activities.view.label")} style={{ gap: 6 }}>
        {views.map((view) => (
          <button
            key={view}
            type="button"
            className="crm-focusable"
            aria-pressed={currentView === view}
            onClick={() => setView(view)}
            style={{
              fontWeight: currentView === view ? 700 : 400,
              background: currentView === view ? crmColors.surfaceMuted : undefined,
            }}
          >
            {t(activityViewLabelKey(view))}
          </button>
        ))}
      </div>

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
        <LabeledField label={t("crm.activities.filter.type")} htmlFor="activity-filter-type">
          <select
            id="activity-filter-type"
            value={list.filters.activity_type}
            onChange={(event) => list.setFilters({ activity_type: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {activityTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </LabeledField>

        <LabeledField label={t("crm.activities.filter.status")} htmlFor="activity-filter-status">
          <select
            id="activity-filter-status"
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

        <LabeledField label={t("crm.activities.filter.priority")} htmlFor="activity-filter-priority">
          <select
            id="activity-filter-priority"
            value={list.filters.priority}
            onChange={(event) => list.setFilters({ priority: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {priorities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </LabeledField>

        <LabeledField label={t("crm.activities.filter.dateFrom")} htmlFor="activity-filter-from">
          <input
            id="activity-filter-from"
            type="date"
            value={list.filters.date_from}
            onChange={(event) => list.setFilters({ date_from: event.target.value })}
          />
        </LabeledField>

        <LabeledField label={t("crm.activities.filter.dateTo")} htmlFor="activity-filter-to">
          <input
            id="activity-filter-to"
            type="date"
            value={list.filters.date_to}
            onChange={(event) => list.setFilters({ date_to: event.target.value })}
          />
        </LabeledField>

        <LabeledField label={t("crm.activities.filter.privateOnly")} htmlFor="activity-filter-private">
          <input
            id="activity-filter-private"
            type="checkbox"
            style={checkboxStyle}
            checked={list.filters.is_private === "true"}
            onChange={(event) => list.setFilters({ is_private: event.target.checked ? "true" : "" })}
          />
        </LabeledField>
      </CrmFilters>

      <CrmDataTable
        columns={columns}
        rows={list.items}
        rowKey={(row) => row.id}
        caption={t("crm.activities.listCaption")}
        loading={list.loading}
        error={list.error === null || list.error === undefined ? null : message(list.error)}
        onRetry={list.reload}
        ordering={list.filters.ordering === "" ? null : list.filters.ordering}
        onOrderingChange={(ordering) => list.setFilters({ ordering })}
        filtered={list.hasActiveFilters || currentView !== "all"}
        emptyTitle={
          list.hasActiveFilters || currentView !== "all"
            ? t("crm.activities.empty.filteredTitle")
            : t("crm.activities.empty.title")
        }
        emptyHint={
          list.hasActiveFilters || currentView !== "all"
            ? t("crm.activities.empty.filteredHint")
            : t("crm.activities.empty.hint")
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

      <NotesPanel
        timeZone={timeZone}
        contact={list.filters.contact === "" ? undefined : list.filters.contact}
        lead={list.filters.lead === "" ? undefined : list.filters.lead}
        opportunity={list.filters.opportunity === "" ? undefined : list.filters.opportunity}
      />

      <ActivityCreateDialog
        open={createOpen}
        timeZone={timeZone}
        onDone={() => {
          setCreateOpen(false);
          list.reload();
        }}
        onStale={() => list.reload()}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}

/** Шумораи филтрҳои ФАЪОЛ (бе `view`, ки худаш танба аст, ва бе тартиб). */
function countActiveFilters(values: ActivityFilterValues): number {
  const ignored = new Set(["view", "ordering", "search"]);
  let count = 0;
  for (const [key, value] of Object.entries(values)) {
    if (ignored.has(key)) continue;
    if (value !== "") count += 1;
  }
  return count;
}
