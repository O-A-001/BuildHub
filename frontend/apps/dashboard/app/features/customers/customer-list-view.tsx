"use client";

// Реестри муштариёни портал (Phase 9.1) — `/customers`.
//
// Ҷустуҷӯи backend ТАНҲО `customer_number` ва номи контактро мебинад: ҷустуҷӯ
// аз рӯи телефон/почта ҚАСДАН нест, вагарна ҳар корманд метавонист
// мавҷудияти рақамро бе иҷозати `customers.view_sensitive` тасдиқ кунад.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  PORTAL_LANGUAGES,
  PORTAL_STATUSES,
  type StaffCustomerListItem,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CUSTOMER_FILTER_DEFAULTS,
  CustomerMaskedField,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersFilters,
  CustomersPageHeader,
  CustomersPagination,
  CustomersStatusBadge,
  CustomersTable,
  controlStyle,
  customersRoutes,
  isForbiddenError,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersText,
  type CustomersColumn,
  type CustomerFilterValues,
} from "./shared";
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../saas/shared/feature-locked";

export function CustomerListView() {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canViewSensitive = hasPermission(CUSTOMERS_PERMISSIONS.viewSensitive);
  const canManageProgress = hasPermission(CUSTOMERS_PERMISSIONS.manageProgressPublication);

  const list = useCustomersList<StaffCustomerListItem, CustomerFilterValues>({
    defaults: CUSTOMER_FILTER_DEFAULTS,
    fetch: (params) => client.customerPortal.staff.customers.list(toQuery(params)),
  });

  const columns: ReadonlyArray<CustomersColumn<StaffCustomerListItem>> = [
    {
      key: "customer_number",
      header: ct("customers.field.customerNumber"),
      render: (row) => (
        <Link href={customersRoutes.customer(row.id)} className="bhcu-focusable">
          {row.customer_number}
        </Link>
      ),
    },
    {
      key: "display_name",
      header: ct("customers.field.name"),
      render: (row) => (row.display_name === "" ? "—" : row.display_name),
    },
    {
      key: "portal_status",
      header: ct("customers.field.portalStatus"),
      render: (row) => (
        <CustomersStatusBadge code={row.portal_status} namespace={CUSTOMERS_NAMESPACES.portalStatus} />
      ),
    },
    {
      key: "properties_count",
      header: ct("customers.field.propertiesCount"),
      numeric: true,
      render: (row) => row.properties_count,
    },
    {
      key: "primary_phone",
      header: ct("customers.field.phone"),
      hideOnMobile: true,
      render: (row) => <CustomerMaskedField value={row.primary_phone} canView={canViewSensitive} />,
    },
    {
      key: "email",
      header: ct("customers.field.email"),
      hideOnMobile: true,
      render: (row) => <CustomerMaskedField value={row.email} canView={canViewSensitive} />,
    },
    {
      key: "actions",
      header: ct("customers.field.actions"),
      render: (row) => (
        <Link href={customersRoutes.customer(row.id)} className="bhcu-focusable">
          {ct("customers.common.action.open")}
        </Link>
      ),
    },
  ];

  // *** ДАРВОЗАИ ПЛАН ҲАТМАН ПЕШ АЗ ДАРВОЗАИ ИҶОЗАТ ***
  // `feature_not_available` низ 403 медиҳад ва `isForbiddenError` онро
  // мегирифт — соҳиби ширкат матни «иҷозати `customers.view` лозим аст»-ро
  // мехонд ва аз маъмури худаш иҷозат мепурсид, ҳол он ки масъала дар ПЛАН
  // буд (`customer_portal`). Тартиби ин ду `if` маҳз ҳамон камбудист.
  if (isFeatureLockedError(list.error)) {
    return <SaasFeatureLockedState requestId={errors.requestId(list.error)} />;
  }

  // 403 аз сервер — гейти UI ва гейти сервер метавонанд фарқ кунанд (нақш дар
  // сессияи дигар иваз шуд), бинобар ин экран ҳолати «дастрасӣ нест»-и худро
  // низ дорад.
  if (isForbiddenError(list.error)) {
    return (
      <CustomersErrorState
        variant="forbidden"
        message={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        requiredPermission={errors.requiredPermission(list.error) || CUSTOMERS_PERMISSIONS.view}
      />
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPageHeader
        title={ct("customers.list.title")}
        subtitle={ct("customers.common.subtitle")}
        actions={
          canManageProgress ? (
            <Link href={customersRoutes.progressPublications} className="bh-btn" data-variant="secondary">
              {ct("customers.list.progressLink")}
            </Link>
          ) : null
        }
      />

      <CustomersFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <CustomersField
            label={ct("customers.common.search")}
            htmlFor="customers-search"
            hint={ct("customers.common.searchHint")}
            style={{ minWidth: 260 }}
          >
            {({ describedBy }) => (
              <input
                id="customers-search"
                type="search"
                value={String(list.filters.search)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </CustomersField>
        }
      >
        <CustomersField label={ct("customers.field.portalStatus")} htmlFor="customers-portal-status">
          {({ describedBy }) => (
            <select
              id="customers-portal-status"
              value={String(list.filters.portal_status)}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => list.setFilters({ portal_status: event.target.value })}
            >
              <option value="">{ct("customers.common.all")}</option>
              {PORTAL_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.portalStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.field.language")} htmlFor="customers-language">
          {({ describedBy }) => (
            <select
              id="customers-language"
              value={String(list.filters.preferred_language)}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => list.setFilters({ preferred_language: event.target.value })}
            >
              <option value="">{ct("customers.common.all")}</option>
              {PORTAL_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.language}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>
      </CustomersFilters>

      {list.error && !isForbiddenError(list.error) ? (
        <CustomersErrorState
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          onRetry={list.reload}
          compact
        />
      ) : null}

      {!list.loading && list.items.length === 0 && list.error === null ? (
        <CustomersEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} />
      ) : (
        <CustomersTable
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          caption={ct("customers.list.caption")}
          loading={list.loading}
        />
      )}

      <CustomersPagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </div>
  );
}
