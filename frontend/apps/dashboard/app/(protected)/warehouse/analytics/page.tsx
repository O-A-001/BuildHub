"use client";

// Таҳлили анбор: захира + истеъмол + ҳаракатҳо — аз endpoint-ҳои ВОҚЕИИ
// analytics (`client.warehouse.analytics.stock/consumption/movements`).
//
// Workaround-и пешина (count-и рӯйхатҳо бо `page_size=1`) хориҷ шуд: ҳамаи
// aggregate-ҳо дар СЕРВЕР ҳисоб мешаванд, клиент танҳо render мекунад.
// Миқдорҳо сатри Decimal мебошанд ва АЙНАН нишон дода мешаванд — ҳеҷ
// `parseFloat` ва ҳеҷ ҷамъи клиентӣ нест.
//
// Ҷадвали поён ҳаракатҳои охирини постшуда мебошад (рӯйхати оддӣ) — маҳз
// ҳамоне, ки балансро тағйир додааст.

import Link from "next/link";
import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import {
  STOCK_MOVEMENT_TYPES,
  type Paginated,
  type StockMovement,
  type StockMovementType,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WAREHOUSE_MOVEMENT_TONES,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseStatusBadge,
  WarehouseTable,
  useWarehouseError,
  useWarehouseQuery,
  warehouseColors,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import {
  useWarehouseConsumptionAnalytics,
  useWarehouseMovementAnalytics,
  useWarehouseStockAnalytics,
} from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  dateText,
  shortId,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div
      style={{
        display: "grid",
        gap: 4,
        padding: 16,
        border: `1px solid ${warehouseColors.border}`,
        borderRadius: 12,
        background: warehouseColors.surface,
      }}
    >
      <span style={{ fontSize: 24, fontWeight: 700 }}>{value}</span>
      <span style={{ fontSize: 13, color: warehouseColors.textMuted }}>{label}</span>
    </div>
  );
}

/** Сатри ҷадвали «ҳаракатҳо аз рӯи навъ» — шумораи серверии як навъ. */
interface MovementTypeRow {
  movement_type: StockMovementType;
  movements: number;
}

function AnalyticsContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useWarehouseError();

  const stock = useWarehouseStockAnalytics();
  const consumption = useWarehouseConsumptionAnalytics();
  const movementStats = useWarehouseMovementAnalytics();

  const fetchPosted = useCallback(
    () =>
      client.warehouse.movements.list({
        page: 1,
        page_size: 10,
        status: "posted",
        ordering: "-posted_at",
      }),
    [client]
  );
  const posted = useWarehouseQuery<Paginated<StockMovement>>(fetchPosted, { deps: [] });

  const movementColumns: ReadonlyArray<WarehouseColumn<MovementTypeRow>> = [
    {
      key: "movement_type",
      header: t("warehouse.stock.movement.type"),
      render: (row) => (
        <WarehouseStatusBadge
          code={row.movement_type}
          namespace={WAREHOUSE_NAMESPACES.movementType}
          toneMap={WAREHOUSE_MOVEMENT_TONES}
          withDot={false}
        />
      ),
    },
    {
      key: "movements",
      header: t("warehouse.common.total"),
      numeric: true,
      render: (row) => String(row.movements),
    },
  ];

  const recentColumns: ReadonlyArray<WarehouseColumn<StockMovement>> = [
    {
      key: "number",
      header: t("warehouse.stock.movement.number"),
      render: (row) => (
        <Link href={warehouseRoutes.movement(row.id)} className="bhw-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "movement_type",
      header: t("warehouse.stock.movement.type"),
      render: (row) => (
        <WarehouseStatusBadge
          code={row.movement_type}
          namespace={WAREHOUSE_NAMESPACES.movementType}
          toneMap={WAREHOUSE_MOVEMENT_TONES}
          withDot={false}
        />
      ),
    },
    {
      key: "posted_at",
      header: t("warehouse.stock.movement.postedAt"),
      render: (row) => dateText(row.posted_at, t("warehouse.common.notSet")),
    },
  ];

  // Танҳо навъҳои воқеан рухдода — 12 сатри сифрӣ ҷадвалро беҳуда дароз мекард.
  const movementRows: MovementTypeRow[] =
    movementStats.data === null
      ? []
      : STOCK_MOVEMENT_TYPES.filter(
          (movementType) => (movementStats.data?.by_type[movementType] ?? 0) > 0
        ).map((movementType) => ({
          movement_type: movementType,
          movements: movementStats.data?.by_type[movementType] ?? 0,
        }));

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.common.analyticsTitle")}
        subtitle={t("warehouse.common.analyticsSubtitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.common.analyticsTitle") },
        ]}
        backHref={warehouseRoutes.overview}
      />

      {/* --- захира (`analytics/stock/`) --- */}
      <section aria-label={t("warehouse.common.analytics.stockTitle")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          {t("warehouse.common.analytics.stockTitle")}
        </h2>
        {stock.error !== null && stock.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(stock.error)}
            requestId={errors.requestId(stock.error)}
            onRetry={stock.reload}
          />
        ) : stock.loading || stock.data === null ? (
          <WarehouseLoadingState rows={3} />
        ) : (
          <div
            style={{
              display: "grid",
              gap: 12,
              gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
            }}
          >
            <StatCard
              label={t("warehouse.common.analytics.lowStock")}
              value={stock.data.low_stock_materials}
            />
            <StatCard
              label={t("warehouse.common.analytics.outOfStock")}
              value={stock.data.out_of_stock_materials}
            />
            <StatCard
              label={t("warehouse.common.analytics.onHand")}
              value={stock.data.on_hand_total}
            />
            <StatCard
              label={t("warehouse.common.analytics.reserved")}
              value={stock.data.reserved_total}
            />
            <StatCard
              label={t("warehouse.common.analytics.inTransit")}
              value={stock.data.in_transit_total}
            />
            <StatCard
              label={t("warehouse.common.analytics.expiringBatches")}
              value={stock.data.expiring_batches}
            />
            <StatCard
              label={t("warehouse.common.analytics.quarantineBatches")}
              value={stock.data.quarantine_batches}
            />
            <StatCard
              label={t("warehouse.common.analytics.pendingCounts")}
              value={stock.data.pending_stock_counts}
            />
          </div>
        )}
      </section>

      {/* --- ҳаракатҳо (`analytics/movements/`) --- */}
      <section aria-label={t("warehouse.common.analytics.movementsTitle")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          {t("warehouse.common.analytics.movementsTitle")}
        </h2>
        {movementStats.error !== null && movementStats.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(movementStats.error)}
            requestId={errors.requestId(movementStats.error)}
            onRetry={movementStats.reload}
            compact
          />
        ) : movementStats.loading || movementStats.data === null ? (
          <WarehouseLoadingState rows={3} />
        ) : (
          <>
            <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>
              {`${t("warehouse.common.analytics.movementsWindow")}: ${movementStats.data.window_from} — ${movementStats.data.window_to} · ${t("warehouse.common.total")}: ${movementStats.data.total}`}
            </p>
            {movementRows.length === 0 ? (
              <WarehouseEmptyState compact />
            ) : (
              <WarehouseTable
                caption={t("warehouse.common.analytics.movementsTitle")}
                columns={movementColumns}
                rows={movementRows}
                rowKey={(row) => row.movement_type}
              />
            )}
          </>
        )}
      </section>

      {/* --- истеъмол (`analytics/consumption/`) --- */}
      <section aria-label={t("warehouse.common.analytics.consumptionTitle")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          {t("warehouse.common.analytics.consumptionTitle")}
        </h2>
        {consumption.error !== null && consumption.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(consumption.error)}
            requestId={errors.requestId(consumption.error)}
            onRetry={consumption.reload}
            compact
          />
        ) : consumption.loading || consumption.data === null ? (
          <WarehouseLoadingState rows={3} />
        ) : consumption.data.by_material.length === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.analytics.consumptionTitle")}
            columns={[
              {
                key: "sku",
                header: t("warehouse.common.material"),
                render: (row) => row.sku,
              },
              {
                key: "quantity",
                header: t("warehouse.common.quantity"),
                numeric: true,
                render: (row) => row.quantity,
              },
            ]}
            rows={consumption.data.by_material}
            rowKey={(row) => row.material_id}
          />
        )}
      </section>

      {/* --- ҳаракатҳои охирини постшуда (рӯйхат, на analytics) --- */}
      <section aria-label={t("warehouse.common.recentMovements")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{t("warehouse.common.recentMovements")}</h2>
        {posted.error !== null && posted.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(posted.error)}
            requestId={errors.requestId(posted.error)}
            onRetry={posted.reload}
            compact
          />
        ) : !posted.loading && (posted.data?.results.length ?? 0) === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.recentMovements")}
            columns={recentColumns}
            rows={posted.data?.results ?? []}
            rowKey={(row) => row.id}
            loading={posted.loading}
          />
        )}
      </section>
    </div>
  );
}

export default function WarehouseAnalyticsPage() {
  return (
    <WarehouseGuard>
      <AnalyticsContent />
    </WarehouseGuard>
  );
}
