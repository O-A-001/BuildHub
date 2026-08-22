"use client";

// Рӯйхати бандҳои объект.
//
// Ҳамаи филтрҳо дар URL мемонанд (`useCrmList`), бинобар ин рӯйхати филтршуда
// ба ҳамкор фиристода мешавад ва тугмаи «бозгашт»-и браузер кор мекунад.
//
// *** ЧАРО ДАР СУТУНҲО ДАРХОСТИ ИЛОВАГӢ НЕСТ ***
// `ReservationListSerializer` матни намоишро ҳамроҳи сатр медиҳад
// (`contact_name`, `unit_number`, `project_name`, `agent_name`) ва view
// ҳамаашро `select_related` мекунад. Гирифтани номи контакт барои ҳар сатр
// N+1-и классикӣ мешуд — ин ҷо ҳатто як дархости иловагӣ нест.
//
// *** ФИЛТРИ АГЕНТ ***
// Рӯйхати ҳамкорон аз `/memberships/` меояд ва он иҷозати худро дорад. Агар
// корбар онро надошта бошад, дархост 403 медиҳад ва филтр НИШОН ДОДА
// НАМЕШАВАД: барои чунин корбар он воқеан вуҷуд надорад, ва нишон додани
// майдони кориношоям бадтар аз набудани он аст.

import { useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type {
  Membership,
  Paginated,
  Project,
  ReservationListItem,
} from "@buildhub/types";
import {
  RESERVATION_DEPOSIT_STATUS_ENUM,
  RESERVATION_STATUS_ENUM,
  RESERVATION_TYPE_ENUM,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmCurrency,
  CrmDataTable,
  CrmDateTime,
  CrmFilters,
  CrmPageHeader,
  CrmPagination,
  CrmSearchInput,
  CrmStatusBadge,
  crmColors,
  type CrmColumn,
} from "../../../features/crm/shared/components";
import { CrmPermissionGuard } from "../../../features/crm/shared/stateful";
import { useCrmError } from "../../../features/crm/shared/errors";
import {
  useCrmDictionaries,
  useCrmList,
  useCrmQuery,
  useCrmRealtimeEvent,
} from "../../../features/crm/shared/hooks";
import {
  NEW_RESERVATION_HREF,
  RESERVATION_CREATE_HOLD,
  RESERVATION_VIEW,
  RESERVATION_FILTER_DEFAULTS,
  contactHref,
  fetchReservations,
  reservationHref,
  unitHref,
  type ReservationFilterState,
} from "../../../features/crm/reservations";

/** Рӯйхати лоиҳаҳо ва ҳамкорон кӯтоҳ аст — як саҳифаи калон кофист. */
const LOOKUP_PAGE_SIZE = 200;

export default function ReservationsPage() {
  return (
    <CrmPermissionGuard permission={RESERVATION_VIEW}>
      <ReservationsList />
    </CrmPermissionGuard>
  );
}

function ReservationsList() {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const { label, options } = useCrmDictionaries();

  const list = useCrmList<ReservationListItem, ReservationFilterState>({
    defaults: RESERVATION_FILTER_DEFAULTS,
    fetch: (params) => fetchReservations(client, params),
  });

  // Банди нав ё тағйири ҳолати объект рӯйхатро кӯҳна мекунад.
  useCrmRealtimeEvent("reservation.", () => list.reload());

  const projectsQuery = useCrmQuery<Paginated<Project>>(
    () => client.projects({ page_size: LOOKUP_PAGE_SIZE, is_active: true }),
    { deps: [] }
  );

  const membersQuery = useCrmQuery<Paginated<Membership>>(
    () => client.memberships({ page_size: LOOKUP_PAGE_SIZE }),
    { deps: [] }
  );

  const statusOptions = options(RESERVATION_STATUS_ENUM);
  const typeOptions = options(RESERVATION_TYPE_ENUM);
  const depositOptions = options(RESERVATION_DEPOSIT_STATUS_ENUM);

  const activeFilterCount = useMemo(() => {
    const keys = Object.keys(RESERVATION_FILTER_DEFAULTS) as Array<keyof ReservationFilterState>;
    // `search` ва `ordering` дар панели филтр нестанд — онҳо ҷои худро доранд.
    return keys.filter(
      (key) =>
        key !== "search" &&
        key !== "ordering" &&
        list.filters[key] !== RESERVATION_FILTER_DEFAULTS[key]
    ).length;
  }, [list.filters]);

  const columns: ReadonlyArray<CrmColumn<ReservationListItem>> = [
    {
      key: "reservation_number",
      header: t("crm.reservations.column.number"),
      sortable: true,
      render: (row) => (
        <Link href={reservationHref(row.id)} className="crm-focusable">
          {row.reservation_number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("crm.reservations.column.status"),
      render: (row) => (
        <CrmStatusBadge code={row.status} label={label(RESERVATION_STATUS_ENUM, row.status)} />
      ),
    },
    {
      key: "reservation_type",
      header: t("crm.reservations.column.type"),
      hideOnMobile: true,
      render: (row) => (
        <span className="muted">{label(RESERVATION_TYPE_ENUM, row.reservation_type)}</span>
      ),
    },
    {
      key: "contact",
      header: t("crm.reservations.column.contact"),
      render: (row) =>
        row.contact_name === "" ? (
          <span className="muted">{t("crm.common.notSet")}</span>
        ) : (
          <Link href={contactHref(row.contact)} className="crm-focusable">
            {row.contact_name}
          </Link>
        ),
    },
    {
      key: "unit",
      header: t("crm.reservations.column.unit"),
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          <Link href={unitHref(row.unit)} className="crm-focusable">
            {row.unit_number === "" ? t("crm.common.notSet") : row.unit_number}
          </Link>
          {row.project_name === "" ? null : (
            <span className="muted" style={{ fontSize: 12 }}>
              {row.project_name}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "agent",
      header: t("crm.reservations.column.agent"),
      hideOnMobile: true,
      render: (row) =>
        row.agent_name === "" ? (
          <span className="muted">{t("crm.common.notSet")}</span>
        ) : (
          <span>{row.agent_name}</span>
        ),
    },
    {
      key: "hold_expires_at",
      header: t("crm.reservations.column.expiresAt"),
      sortable: true,
      render: (row) =>
        row.hold_expires_at === null ? (
          <span className="muted">{t("crm.reservations.countdown.none")}</span>
        ) : (
          <CrmDateTime value={row.hold_expires_at} mode="auto" />
        ),
    },
    {
      key: "final_price_snapshot",
      header: t("crm.reservations.column.price"),
      align: "end",
      render: (row) => <CrmCurrency value={row.final_price_snapshot} currency={row.currency} />,
    },
    {
      key: "created_at",
      header: t("crm.reservations.column.createdAt"),
      sortable: true,
      hideOnMobile: true,
      render: (row) => <CrmDateTime value={row.created_at} mode="auto" />,
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.reservations.title")}
        subtitle={t("crm.reservations.subtitle")}
        actions={
          <CrmPermissionGuard permission={RESERVATION_CREATE_HOLD} fallback={null}>
            <Link
              href={NEW_RESERVATION_HREF}
              className="crm-focusable"
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: `1px solid ${crmColors.accent}`,
                color: crmColors.accent,
                fontWeight: 600,
              }}
            >
              {t("crm.reservations.newHold")}
            </Link>
          </CrmPermissionGuard>
        }
      />

      <CrmFilters
        activeCount={activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <CrmSearchInput
            value={list.filters.search}
            onChange={(value) => list.setFilters({ search: value })}
            placeholder={t("crm.reservations.searchPlaceholder")}
          />
        }
      >
        <div
          style={{
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          }}
        >
          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.status")}</span>
            <select
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("crm.common.all")}</option>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.type")}</span>
            <select
              value={list.filters.reservation_type}
              onChange={(event) => list.setFilters({ reservation_type: event.target.value })}
            >
              <option value="">{t("crm.common.all")}</option>
              {typeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.depositStatus")}</span>
            <select
              value={list.filters.deposit_status}
              onChange={(event) => list.setFilters({ deposit_status: event.target.value })}
            >
              <option value="">{t("crm.common.all")}</option>
              {depositOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.lifecycle")}</span>
            <select
              value={list.filters.active}
              onChange={(event) => list.setFilters({ active: event.target.value })}
            >
              <option value="">{t("crm.common.all")}</option>
              <option value="true">{t("crm.reservations.filter.lifecycleActive")}</option>
              <option value="false">{t("crm.reservations.filter.lifecycleFinished")}</option>
            </select>
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.project")}</span>
            <select
              value={list.filters.project}
              disabled={projectsQuery.loading}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            >
              <option value="">{t("crm.common.all")}</option>
              {(projectsQuery.data?.results ?? []).map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>

          {/* Филтри агент танҳо барои корбаре, ки рӯйхати ҳамкоронро дида
              метавонад — ниг. шарҳи болои файл. */}
          {membersQuery.error === null ? (
            <label className="stack" style={{ gap: 4 }}>
              <span>{t("crm.reservations.filter.agent")}</span>
              <select
                value={list.filters.assigned_to}
                disabled={membersQuery.loading}
                onChange={(event) => list.setFilters({ assigned_to: event.target.value })}
              >
                <option value="">{t("crm.common.all")}</option>
                {(membersQuery.data?.results ?? []).map((membership) => (
                  <option key={membership.id} value={membership.user.id}>
                    {membership.user.full_name === ""
                      ? membership.user.email
                      : membership.user.full_name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.expiresFrom")}</span>
            <input
              type="datetime-local"
              value={list.filters.expires_after}
              onChange={(event) => list.setFilters({ expires_after: event.target.value })}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.expiresTo")}</span>
            <input
              type="datetime-local"
              value={list.filters.expires_before}
              onChange={(event) => list.setFilters({ expires_before: event.target.value })}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.unit")}</span>
            <input
              type="text"
              value={list.filters.unit}
              aria-describedby="reservations-id-help"
              onChange={(event) => list.setFilters({ unit: event.target.value })}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span>{t("crm.reservations.filter.contact")}</span>
            <input
              type="text"
              value={list.filters.contact}
              aria-describedby="reservations-id-help"
              onChange={(event) => list.setFilters({ contact: event.target.value })}
            />
          </label>
        </div>

        <p id="reservations-id-help" className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.reservations.filter.idHelp")}
        </p>
      </CrmFilters>

      <CrmDataTable<ReservationListItem>
        columns={columns}
        rows={list.items}
        rowKey={(row) => row.id}
        caption={t("crm.reservations.listCaption")}
        loading={list.loading}
        error={list.error === null ? null : message(list.error)}
        onRetry={list.reload}
        ordering={list.filters.ordering}
        onOrderingChange={(ordering) => list.setFilters({ ordering })}
        filtered={list.hasActiveFilters}
        // *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА ФИЛТР ВОБАСТА АСТ ***
        // `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад.
        // Матни доимии «банди аввалро гузоред» ҳангоми филтри фаъол дурӯғ
        // мебуд: бандҳо ҳастанд, танҳо ин филтр онҳоро намебинад.
        emptyTitle={
          list.hasActiveFilters
            ? t("crm.reservations.emptyFilteredTitle")
            : t("crm.reservations.emptyTitle")
        }
        emptyHint={
          list.hasActiveFilters
            ? t("crm.reservations.emptyFilteredHint")
            : t("crm.reservations.emptyHint")
        }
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
  );
}
