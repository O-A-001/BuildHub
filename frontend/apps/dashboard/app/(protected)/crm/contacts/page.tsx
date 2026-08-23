"use client";

// Рӯйхати контактҳо — саҳифабандии СЕРВЕРӢ, филтрҳо ва тартиб дар URL.
//
// Ҳамаи ҳолатҳо ошкоро коркард мешаванд: боркунӣ (скелет), холӣ, «натиҷа нест»
// (филтр гузошта шудааст), хато ва «дастрасӣ нест». Ҳеҷ кадоме аз онҳо саҳифаи
// сафед намедиҳад.
//
// Сутунҳои сортировкашаванда МАҲЗ ҳамонҳоянд, ки backend қабул мекунад
// (`CONTACT_ORDERING_FIELDS`): майдони дигар аз ҷониби DRF хомӯшона нодида
// гирифта мешавад ва корбар «сортировкаи корнакарда» медид.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { ContactListItem } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmDateTime,
  CrmField,
  CrmFilters,
  CrmPageHeader,
  CrmPagination,
  CrmPermissionGuard,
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
import {
  CONTACT_FILTER_DEFAULTS,
  CONTACT_PERMISSIONS,
  contactRoutes,
  type ContactFilterValues,
} from "../../../features/crm/contacts/constants";
import { useContactList } from "../../../features/crm/contacts/hooks";

/** Се ҳолати филтри мантиқӣ: «фарқ надорад» / «ҳа» / «не». */
function TriStateFilter({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  return (
    <CrmField label={label} htmlFor={id}>
      {({ describedBy, invalid }) => (
        <CrmSelect
          id={id}
          value={value}
          onChange={onChange}
          disabled={disabled}
          describedBy={describedBy}
          invalid={invalid}
          placeholder={t("crm.common.all")}
          options={[
            { value: "true", label: t("crm.common.yes") },
            { value: "false", label: t("crm.common.no") },
          ]}
        />
      )}
    </CrmField>
  );
}

export default function CrmContactsPage() {
  const { hasPermission } = useAuth();
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const errors = useCrmError();
  const fieldId = useFieldIds();
  const list = useContactList();

  const canCreate = hasPermission(CONTACT_PERMISSIONS.create);

  // Шумораи ВОҚЕИИ филтрҳои фаъол — `CrmFilters` онро дар нишонаи худ нишон
  // медиҳад, ва «1/0» ба корбар ҳеҷ чиз намегуфт.
  const activeFilterCount = (Object.keys(CONTACT_FILTER_DEFAULTS) as (keyof ContactFilterValues)[])
    .filter((key) => key !== "ordering" && list.filters[key] !== CONTACT_FILTER_DEFAULTS[key])
    .length;

  const columns: ReadonlyArray<CrmColumn<ContactListItem>> = [
    {
      key: "display_name",
      header: t("crm.contacts.column.name"),
      sortable: true,
      render: (row) => (
        <Link href={contactRoutes.detail(row.id)} className="crm-focusable">
          {row.display_name === "" ? row.id : row.display_name}
        </Link>
      ),
    },
    {
      key: "contact_type",
      header: t("crm.contacts.column.type"),
      render: (row) => dictionaries.label("ContactType", row.contact_type),
    },
    {
      key: "primary_phone",
      header: t("crm.contacts.column.phone"),
      render: (row) => (row.primary_phone === "" ? t("crm.common.notSet") : row.primary_phone),
    },
    {
      key: "email",
      header: t("crm.contacts.column.email"),
      hideOnMobile: true,
      render: (row) => (row.email === "" ? t("crm.common.notSet") : row.email),
    },
    {
      key: "assigned_to_name",
      header: t("crm.contacts.column.assignedTo"),
      render: (row) => (row.assigned_to_name === "" ? t("crm.common.none") : row.assigned_to_name),
    },
    {
      key: "city",
      header: t("crm.contacts.column.city"),
      sortable: true,
      hideOnMobile: true,
      render: (row) => (row.city === "" ? t("crm.common.notSet") : row.city),
    },
    {
      key: "flags",
      header: t("crm.contacts.column.flags"),
      render: (row) => (
        <span className="row" style={{ gap: 4, flexWrap: "wrap" }}>
          {row.is_vip ? <CrmStatusBadge tone="accent" label={t("crm.contacts.flag.vip")} /> : null}
          {row.is_blacklisted ? (
            <CrmStatusBadge tone="danger" label={t("crm.contacts.flag.blacklisted")} />
          ) : null}
        </span>
      ),
    },
    {
      key: "state",
      header: t("crm.contacts.column.state"),
      render: (row) =>
        row.archived_at !== null ? (
          <CrmStatusBadge tone="muted" label={t("crm.contacts.state.archived")} />
        ) : row.is_active ? (
          <CrmStatusBadge tone="success" label={t("crm.contacts.state.active")} />
        ) : (
          <CrmStatusBadge tone="neutral" label={t("crm.contacts.state.inactive")} />
        ),
    },
    {
      key: "updated_at",
      header: t("crm.contacts.column.updated"),
      sortable: true,
      hideOnMobile: true,
      render: (row) => <CrmDateTime value={row.updated_at} />,
    },
    {
      key: "actions",
      header: t("crm.common.actions"),
      align: "end",
      render: (row) => (
        <span className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
          <Link href={contactRoutes.detail(row.id)} className="crm-focusable">
            {t("crm.common.open")}
          </Link>
          {hasPermission(CONTACT_PERMISSIONS.update) ? (
            <Link href={contactRoutes.edit(row.id)} className="crm-focusable">
              {t("crm.common.edit")}
            </Link>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <CrmPermissionGuard permission={CONTACT_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.contacts.title")}
          subtitle={t("crm.contacts.subtitle")}
          actions={
            canCreate ? (
              <Link href={contactRoutes.create} className="bh-btn crm-focusable" data-variant="primary">
                <IconAdd size={16} />
                {t("crm.contacts.new")}
              </Link>
            ) : null
          }
          meta={
            <span style={{ fontSize: 12, color: crmColors.textMuted }}>
              {t("crm.contacts.count")}: {list.count}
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
              placeholder={t("crm.contacts.searchPlaceholder")}
              disabled={list.loading}
            />
          }
        >
          <CrmField label={t("crm.contacts.filter.type")} htmlFor={fieldId("contact_type")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("contact_type")}
                value={list.filters.contact_type}
                onChange={(value) => list.setFilters({ contact_type: value })}
                options={dictionaries.options("ContactType")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.contacts.filter.language")} htmlFor={fieldId("preferred_language")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("preferred_language")}
                value={list.filters.preferred_language}
                onChange={(value) => list.setFilters({ preferred_language: value })}
                options={dictionaries.options("PreferredLanguage")}
                placeholder={t("crm.common.all")}
                describedBy={describedBy}
                invalid={invalid}
              />
            )}
          </CrmField>

          <CrmField label={t("crm.contacts.filter.city")} htmlFor={fieldId("city")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("city")}
                type="text"
                className="crm-focusable"
                value={list.filters.city}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ city: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <CrmField
            label={t("crm.contacts.filter.assignedTo")}
            htmlFor={fieldId("assigned_to")}
            hint={t("crm.contacts.filter.assignedToPlaceholder")}
          >
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("assigned_to")}
                type="text"
                className="crm-focusable"
                value={list.filters.assigned_to}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ assigned_to: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>

          <TriStateFilter
            id={fieldId("is_vip")}
            label={t("crm.contacts.filter.vip")}
            value={list.filters.is_vip}
            onChange={(value) => list.setFilters({ is_vip: value })}
            disabled={list.loading}
          />
          <TriStateFilter
            id={fieldId("is_blacklisted")}
            label={t("crm.contacts.filter.blacklisted")}
            value={list.filters.is_blacklisted}
            onChange={(value) => list.setFilters({ is_blacklisted: value })}
            disabled={list.loading}
          />
          <TriStateFilter
            id={fieldId("is_active")}
            label={t("crm.contacts.filter.active")}
            value={list.filters.is_active}
            onChange={(value) => list.setFilters({ is_active: value })}
            disabled={list.loading}
          />
          <TriStateFilter
            id={fieldId("include_archived")}
            label={t("crm.contacts.filter.includeArchived")}
            value={list.filters.include_archived}
            onChange={(value) => list.setFilters({ include_archived: value })}
            disabled={list.loading}
          />

          <CrmField label={t("crm.contacts.filter.createdAfter")} htmlFor={fieldId("created_after")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("created_after")}
                type="date"
                className="crm-focusable"
                value={list.filters.created_after}
                aria-describedby={describedBy}
                onChange={(event) => list.setFilters({ created_after: event.target.value })}
                style={controlStyle(invalid)}
              />
            )}
          </CrmField>
          <CrmField label={t("crm.contacts.filter.createdBefore")} htmlFor={fieldId("created_before")}>
            {({ describedBy, invalid }) => (
              <input
                id={fieldId("created_before")}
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
          Дар `CrmEmptyState` сарлавҳаи ОШКОРО (`title`) ҳамеша аз `variant`
          боло меистад. Яъне додани матни ДОИМӢ «ҳанӯз контакт нест» ҷадвалеро,
          ки ТАНҲО АЗ САБАБИ ФИЛТР холӣ мондааст, ҳамчун пойгоҳи холӣ нишон
          медод — корбар фикр мекард, ки маълумоташ гум шудааст.
          Ҳамон ифодае, ки ба `filtered` меравад, матнро низ интихоб мекунад,
          то ду манбаи ҳақиқат пайдо нашавад.

          Бо ҳамин сабаб ҳангоми филтри фаъол тугмаи «Контакти нав» ҲАМ нишон
          дода намешавад: он бори дигар тасдиқ мекард, ки рӯйхат воқеан холист,
          дар ҳоле ки амали дуруст — сустсозии филтр аст.
        */}
        <CrmDataTable<ContactListItem>
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          caption={t("crm.contacts.title")}
          loading={list.loading}
          error={list.error === null ? null : errors.message(list.error)}
          onRetry={list.reload}
          ordering={list.filters.ordering === "" ? null : list.filters.ordering}
          onOrderingChange={(ordering) => list.setFilters({ ordering })}
          filtered={list.hasActiveFilters}
          emptyTitle={
            list.hasActiveFilters
              ? t("crm.contacts.empty.filteredTitle")
              : t("crm.contacts.empty.title")
          }
          emptyHint={
            list.hasActiveFilters
              ? t("crm.contacts.empty.filteredHint")
              : t("crm.contacts.empty.hint")
          }
          emptyAction={
            list.hasActiveFilters || !canCreate ? null : (
              <Link href={contactRoutes.create} className="bh-btn crm-focusable" data-variant="secondary">
                <IconAdd size={16} />
                {t("crm.contacts.new")}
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
