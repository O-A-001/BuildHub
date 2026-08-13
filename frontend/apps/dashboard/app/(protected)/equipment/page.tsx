"use client";

// Рӯйхати парки таҷҳизот (§21) — филтрҳо дар URL, ҷамъбасти серверӣ дар боло.
//
// ҲОЛАТҲО: боркунӣ (скелет), холӣ, «натиҷа нест» (филтри фаъол), хато
// (request_id + такрор), «дастрасӣ нест». Ҳеҷ кадоме саҳифаи сафед намедиҳад.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  EQUIPMENT_OWNERSHIPS,
  EQUIPMENT_STATUSES,
  type Equipment,
} from "@buildhub/types";
import { useLocale } from "../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EQUIPMENT_PERMISSIONS,
  EquipmentEmptyState,
  EquipmentErrorState,
  EquipmentField,
  EquipmentFilters,
  EquipmentGuard,
  EquipmentPageHeader,
  EquipmentPagination,
  EquipmentStatusBadge,
  EquipmentTable,
  ITEM_ORDERING_OPTIONS,
  controlStyle,
  equipmentColors,
  equipmentRoutes,
  useCategoryOptions,
  useEquipmentError,
  useEquipmentItemList,
  useEquipmentOverview,
  type EquipmentColumn,
} from "../../features/equipment";
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../../features/saas/shared/feature-locked";

function FleetSummary() {
  const { t } = useLocale();
  const overview = useEquipmentOverview();

  // Ҷамъбаст ёрирасон аст: хатои он рӯйхатро намебандад — танҳо пинҳон
  // мешавад, то саҳифа бо сабаби як виҷети иловагӣ нашиканад.
  if (overview.error !== null) return null;

  const tiles: ReadonlyArray<{ key: string; label: string; value: string }> = [
    {
      key: "total",
      label: t("equipment.common.fleetTotal"),
      value: overview.data === null ? "…" : String(overview.data.fleetTotal),
    },
    {
      key: "available",
      label: t("equipment.status.available"),
      value: overview.data === null ? "…" : String(overview.data.byStatus.available),
    },
    {
      key: "utilization",
      label: t("equipment.common.utilizationRate"),
      value:
        overview.data === null
          ? "…"
          : overview.data.utilizationRate === null
            ? "—"
            : `${overview.data.utilizationRate}%`,
    },
    {
      key: "maintenance",
      label: t("equipment.status.maintenance"),
      value: overview.data === null ? "…" : String(overview.data.byStatus.maintenance),
    },
    {
      key: "downtime",
      label: t("equipment.common.openDowntimes"),
      value: overview.data === null ? "…" : String(overview.data.downtimeOpen),
    },
  ];

  return (
    <section aria-label={t("equipment.common.summaryTitle")} className="bhe-grid">
      {tiles.map((tile) => (
        <div
          key={tile.key}
          style={{
            border: `1px solid ${equipmentColors.border}`,
            borderRadius: 10,
            padding: "10px 14px",
            background: equipmentColors.surface,
          }}
        >
          <p style={{ margin: 0, fontSize: 12, color: equipmentColors.textMuted }}>{tile.label}</p>
          <p style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{tile.value}</p>
        </div>
      ))}
    </section>
  );
}

function EquipmentListContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useEquipmentError();
  const list = useEquipmentItemList();
  const categories = useCategoryOptions();

  const canCreate = hasPermission(EQUIPMENT_PERMISSIONS.manage);

  const categoryName = (id: string | null): string => {
    if (id === null) return t("equipment.common.notSet");
    const match = (categories.data?.results ?? []).find((category) => category.id === id);
    return match === undefined ? id.slice(0, 8) : match.name;
  };

  const columns: ReadonlyArray<EquipmentColumn<Equipment>> = [
    {
      key: "code",
      header: t("equipment.items.field.code"),
      render: (row) => (
        <Link href={equipmentRoutes.item(row.id)} className="bhe-focusable">
          {row.code}
        </Link>
      ),
    },
    {
      key: "name",
      header: t("equipment.items.field.name"),
      render: (row) => row.name,
    },
    {
      key: "category",
      header: t("equipment.items.field.category"),
      hideOnMobile: true,
      render: (row) => categoryName(row.category),
    },
    {
      key: "status",
      header: t("equipment.items.field.status"),
      render: (row) => (
        <EquipmentStatusBadge code={row.status} namespace={EQUIPMENT_NAMESPACES.status} withDot />
      ),
    },
    {
      key: "ownership",
      header: t("equipment.items.field.ownership"),
      hideOnMobile: true,
      render: (row) => t(`${EQUIPMENT_NAMESPACES.ownership}.${row.ownership}`),
    },
    {
      key: "meter",
      header: t("equipment.items.field.meterValue"),
      hideOnMobile: true,
      numeric: true,
      // Decimal ҳамчун САТР — ҳеҷ табдил ва ҳеҷ ҳисоб.
      render: (row) => (row.meter_type === "none" ? "—" : row.meter_value),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.items.title")}
        subtitle={t("equipment.items.subtitle")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title") },
        ]}
        actions={
          <>
            <Link href={equipmentRoutes.analytics} className="bhe-focusable">
              {t("equipment.common.analyticsTitle")}
            </Link>
            {canCreate ? (
              <Link
                href={equipmentRoutes.new}
                className="bhe-focusable"
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  background: equipmentColors.accent,
                  color: "#fff",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {t("equipment.items.createTitle")}
              </Link>
            ) : null}
          </>
        }
      />

      <FleetSummary />

      <EquipmentFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <EquipmentField
            label={t("equipment.common.search")}
            htmlFor="equipment-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="equipment-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </EquipmentField>
        }
      >
        <EquipmentField
          label={t("equipment.items.field.status")}
          htmlFor="equipment-status"
          style={{ flex: "1 1 180px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="equipment-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {EQUIPMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.status}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.items.field.category")}
          htmlFor="equipment-category"
          style={{ flex: "1 1 180px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="equipment-category"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.category}
              onChange={(event) => list.setFilters({ category: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {(categories.data?.results ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.items.field.ownership")}
          htmlFor="equipment-ownership"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="equipment-ownership"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ownership}
              onChange={(event) => list.setFilters({ ownership: event.target.value })}
            >
              <option value="">{t("equipment.common.all")}</option>
              {EQUIPMENT_OWNERSHIPS.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.ownership}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.common.sort")}
          htmlFor="equipment-ordering"
          style={{ flex: "1 1 160px" }}
        >
          {({ describedBy, invalid }) => (
            <select
              id="equipment-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {ITEM_ORDERING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>
      </EquipmentFilters>

      {/* Дарвозаи ПЛАН пеш аз хатои оддӣ: `feature_not_available` 403 аст,
          вале «иҷозат надоред» нест — роҳи ҳал такмили план мебошад ва
          тугмаи «Такрор» дар ин ҳолат ҳамеша ҳамон 403-ро медод. */}
      {isFeatureLockedError(list.error) ? (
        <SaasFeatureLockedState requestId={errors.requestId(list.error)} />
      ) : list.error !== null && list.error !== undefined ? (
        <EquipmentErrorState
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <EquipmentEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters
              ? t("equipment.common.noResults")
              : t("equipment.items.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("equipment.common.noResultsHint")
              : t("equipment.items.emptyHint")
          }
        />
      ) : (
        <EquipmentTable
          caption={t("equipment.items.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <EquipmentPagination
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

export default function EquipmentListPage() {
  return (
    <EquipmentGuard>
      <EquipmentListContent />
    </EquipmentGuard>
  );
}
