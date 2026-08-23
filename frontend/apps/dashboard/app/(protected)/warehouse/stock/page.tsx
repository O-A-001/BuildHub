"use client";

// Ҷадвали баланси захира (`StockItem`) бо филтр аз рӯи анбор/мавод/батч.
//
// Сутунҳои «Мавод» ва «Анбор» НОМ нишон медиҳанд, на порчаи UUID:
// `StockItemSerializer` танҳо ID медиҳад, аз ин рӯ ном аз каталоге, ки саҳифа
// аллакай барои филтрҳо бор мекунад, ҳал мешавад. `batch` ҳанӯз ID мемонад —
// барои он рӯйхати каталог нест (ниг. ҳисобот, вобастагӣ ба backend).
//
// *** БАЛАНС ТАНҲО ХОНИШ АСТ ***
// `quantity_available` ва дигар рақамҳо аз СЕРВЕР меоянд (кэши ledger) — ин
// саҳифа ҳеҷ чизро ҳисоб намекунад ва ҳеҷ тугмаи «ислоҳ» надорад; ҳар тағйир
// танҳо тавассути ҳуҷҷати ҳаракат.

import { useLocale } from "../../../locale";
import type { StockItem } from "@buildhub/types";
import {
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
  WarehouseFilters,
  WarehouseGuard,
  WarehouseLevelBar,
  WarehousePageHeader,
  WarehousePagination,
  WarehouseQuantity,
  WarehouseTable,
  controlStyle,
  useWarehouseError,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import {
  useMaterialOptions,
  useStockItemList,
  useWarehouseOptions,
} from "../../../features/warehouse/hooks";
import {
  STOCK_ITEM_ORDERING_OPTIONS,
  formatQuantity,
  materialLabel,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function StockContent() {
  const { t } = useLocale();
  const errors = useWarehouseError();
  const list = useStockItemList();
  const warehouses = useWarehouseOptions();
  const materials = useMaterialOptions();

  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);

  const columns: ReadonlyArray<WarehouseColumn<StockItem>> = [
    {
      key: "material",
      header: t("warehouse.common.material"),
      render: (row) => materialName(row.material),
    },
    {
      key: "warehouse",
      header: t("warehouse.common.warehouse"),
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "batch",
      header: t("warehouse.stock.item.batch"),
      hideOnMobile: true,
      render: (row) => (row.batch === null ? t("warehouse.common.notSet") : <code>{shortId(row.batch)}</code>),
    },
    {
      key: "on_hand",
      header: t("warehouse.stock.item.onHand"),
      numeric: true,
      render: (row) => formatQuantity(row.quantity_on_hand),
    },
    {
      key: "reserved",
      header: t("warehouse.stock.item.reserved"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => formatQuantity(row.quantity_reserved),
    },
    {
      key: "in_transit",
      header: t("warehouse.stock.item.inTransit"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => formatQuantity(row.quantity_in_transit),
    },
    {
      // «Дастрас» аз СЕРВЕР меояд (`on_hand - reserved` дар serializer). Хати
      // борик танҳо ҳиссаи дастрасро аз мавҷуда НИШОН медиҳад — ҳеҷ ҳисоби
      // домен; маъно аз матн ва `aria-valuetext`.
      key: "available",
      header: t("warehouse.stock.item.available"),
      numeric: true,
      render: (row) => {
        const available = Number.parseFloat(row.quantity_available);
        const onHand = Number.parseFloat(row.quantity_on_hand);
        const ratio = onHand > 0 ? available / onHand : 0;
        return (
          <span className="stack" style={{ gap: 0, justifyItems: "end" }}>
            <WarehouseQuantity strong>{formatQuantity(row.quantity_available)}</WarehouseQuantity>
            <WarehouseLevelBar
              ratio={ratio}
              label={t("warehouse.stock.item.available")}
              valueText={`${formatQuantity(row.quantity_available)} / ${formatQuantity(row.quantity_on_hand)}`}
              tone={ratio <= 0 ? "danger" : ratio < 0.25 ? "warning" : undefined}
            />
          </span>
        );
      },
    },
    {
      key: "average_cost",
      header: t("warehouse.stock.item.averageCost"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => formatQuantity(row.average_cost),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.stock.itemsTitle")}
        subtitle={t("warehouse.stock.item.readOnlyHint")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.itemsTitle") },
        ]}
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.common.warehouse")} htmlFor="stock-warehouse">
          {({ describedBy, invalid }) => (
            <select
              id="stock-warehouse"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.warehouse}
              onChange={(event) => list.setFilters({ warehouse: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {(warehouses.data?.results ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {`${warehouse.code} — ${warehouse.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.material")} htmlFor="stock-material">
          {({ describedBy, invalid }) => (
            <input
              id="stock-material"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.material}
              onChange={(event) => list.setFilters({ material: event.target.value })}
            />
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.stock.item.batch")} htmlFor="stock-batch">
          {({ describedBy, invalid }) => (
            <input
              id="stock-batch"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.batch}
              onChange={(event) => list.setFilters({ batch: event.target.value })}
            />
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.sort")} htmlFor="stock-ordering">
          {({ describedBy, invalid }) => (
            <select
              id="stock-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {STOCK_ITEM_ORDERING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseFilters>

      {list.error !== null && list.error !== undefined ? (
        <WarehouseErrorState
          variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <WarehouseEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.stock.itemsEmpty")}
          hint={
            list.hasActiveFilters
              ? t("warehouse.common.noResultsHint")
              : t("warehouse.stock.itemsEmptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.stock.itemsTitle")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WarehousePagination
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

export default function WarehouseStockPage() {
  return (
    <WarehouseGuard>
      <StockContent />
    </WarehouseGuard>
  );
}
