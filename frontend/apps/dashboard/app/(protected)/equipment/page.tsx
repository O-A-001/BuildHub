"use client";

// Рӯйхати парки таҷҳизот (§21) — филтрҳо дар URL, ҷамъбасти серверӣ дар боло.
//
// ҲОЛАТҲО: боркунӣ (скелет), холӣ, «натиҷа нест» (филтри фаъол), хато
// (request_id + такрор), «дастрасӣ нест». Ҳеҷ кадоме саҳифаи сафед намедиҳад.

import Link from "next/link";
import {
  IconActivity,
  IconAdd,
  IconExecutive,
  IconKey,
  IconLayers,
  numericStyle,
} from "@buildhub/ui";
import { useAuth } from "@buildhub/auth";
import { EQUIPMENT_OWNERSHIPS, EQUIPMENT_STATUSES } from "@buildhub/types";
import { useLocale } from "../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EQUIPMENT_PERMISSIONS,
  EQUIPMENT_STATUS_TONES,
  EquipmentCard,
  EquipmentCardLine,
  EquipmentEmptyState,
  EquipmentErrorState,
  EquipmentField,
  EquipmentFilters,
  EquipmentGuard,
  EquipmentKpi,
  EquipmentLoadingState,
  EquipmentPageHeader,
  EquipmentPagination,
  EquipmentStatusBadge,
  ITEM_ORDERING_OPTIONS,
  controlStyle,
  equipmentColors,
  equipmentRoutes,
  toneFromMap,
  useCategoryOptions,
  useEquipmentError,
  useEquipmentItemList,
  useEquipmentOverview,
  type EquipmentTone,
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

  const tiles: ReadonlyArray<{
    key: string;
    label: string;
    value: string;
    tone?: EquipmentTone;
  }> = [
    {
      key: "total",
      label: t("equipment.common.fleetTotal"),
      value: overview.data === null ? "…" : String(overview.data.fleetTotal),
    },
    {
      key: "available",
      tone: "success",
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
      tone: "warning",
      label: t("equipment.status.maintenance"),
      value: overview.data === null ? "…" : String(overview.data.byStatus.maintenance),
    },
    {
      key: "downtime",
      tone: "danger",
      label: t("equipment.common.openDowntimes"),
      value: overview.data === null ? "…" : String(overview.data.downtimeOpen),
    },
  ];

  return (
    <section aria-label={t("equipment.common.summaryTitle")} className="bhe-kpi-grid">
      {tiles.map((tile) => (
        <EquipmentKpi key={tile.key} label={tile.label} value={tile.value} tone={tile.tone} />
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
            <Link
              href={equipmentRoutes.analytics}
              className="bh-btn bhe-focusable"
              data-variant="secondary"
            >
              <IconExecutive size={16} />
              {t("equipment.common.analyticsTitle")}
            </Link>
            {canCreate ? (
              <Link
                href={equipmentRoutes.new}
                className="bh-btn bhe-focusable"
                data-variant="primary"
              >
                <IconAdd size={16} />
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
        <section aria-label={t("equipment.items.title")} className="stack" style={{ gap: 10 }}>
          {list.loading && list.items.length === 0 ? (
            <EquipmentLoadingState rows={4} />
          ) : (
            <div className="bhe-cards">
              {list.items.map((row) => (
                <EquipmentCard
                  key={row.id}
                  title={
                    <Link href={equipmentRoutes.item(row.id)} className="bhe-focusable">
                      {row.name}
                    </Link>
                  }
                  code={row.code}
                  tone={toneFromMap(EQUIPMENT_STATUS_TONES, row.status)}
                  badge={
                    <EquipmentStatusBadge
                      code={row.status}
                      namespace={EQUIPMENT_NAMESPACES.status}
                      withDot
                    />
                  }
                >
                  <EquipmentCardLine icon={<IconLayers size={14} />}>
                    {categoryName(row.category)}
                  </EquipmentCardLine>
                  <EquipmentCardLine icon={<IconKey size={14} />}>
                    {t(`${EQUIPMENT_NAMESPACES.ownership}.${row.ownership}`)}
                  </EquipmentCardLine>
                  {row.meter_type === "none" ? null : (
                    <EquipmentCardLine icon={<IconActivity size={14} />}>
                      {/* Decimal ҳамчун САТР — ҳеҷ табдил ва ҳеҷ ҳисоб. */}
                      <strong style={numericStyle}>{row.meter_value}</strong>
                    </EquipmentCardLine>
                  )}
                </EquipmentCard>
              ))}
            </div>
          )}
          {list.loading && list.items.length > 0 ? (
            <p role="status" style={{ margin: 0, fontSize: 12, color: equipmentColors.textMuted }}>
              {t("equipment.common.loading")}
            </p>
          ) : null}
        </section>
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
