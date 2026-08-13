"use client";

// Обзори модули анбор: ҷамъбасти рақамҳо + ҳаракатҳои охирин.
//
// Ҳар рақам `count`-и СЕРВЕР аст (`useWarehouseSummary`) — ҳеҷ ҷамъ дар
// клиент ҳисоб намешавад. Ҳаракатҳои охирин ҳамон рӯйхати асосист бо
// `page_size=10` ва тартиби `-created_at`.

import Link from "next/link";
import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, StockMovement } from "@buildhub/types";
import { useLocale } from "../../locale";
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
} from "../../features/warehouse/shared";
import { useWarehouseSummary } from "../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  dateText,
  shortId,
  warehouseRoutes,
} from "../../features/warehouse/constants";
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../../features/saas/shared/feature-locked";

/**
 * Хатои як бахш — ЯК ҷои қарор барои ҳарду блоки саҳифа.
 *
 * `feature_not_available` низ 403 аст, вале «дастрасӣ манъ» НЕСТ: корбар ҳамаи
 * иҷозатҳоро дорад, танҳо плани ширкат анборро надорад. Тугмаи «Такрор» дар
 * ин ҳолат ҳамеша ҳамон 403-ро бармегардонд — ба ҷои он роҳи ВОҚЕӢ
 * (каталоги планҳо) нишон дода мешавад.
 */
function SectionError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const errors = useWarehouseError();

  if (isFeatureLockedError(error)) {
    return <SaasFeatureLockedState compact requestId={errors.requestId(error)} />;
  }

  return (
    <WarehouseErrorState
      compact
      message={errors.message(error)}
      requestId={errors.requestId(error)}
      onRetry={onRetry}
    />
  );
}

/** Плиткаи як рақам: нишона ҳамеша матн дорад. */
function SummaryTile({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link
      href={href}
      className="bhw-focusable"
      style={{
        display: "grid",
        gap: 4,
        padding: 16,
        border: `1px solid ${warehouseColors.border}`,
        borderRadius: 12,
        background: warehouseColors.surface,
        textDecoration: "none",
        color: warehouseColors.text,
      }}
    >
      <span style={{ fontSize: 26, fontWeight: 700 }}>{value}</span>
      <span style={{ fontSize: 13, color: warehouseColors.textMuted }}>{label}</span>
    </Link>
  );
}

function OverviewContent() {
  const { t } = useLocale();
  const { client } = useAuth();

  const summary = useWarehouseSummary();

  const fetchRecent = useCallback(
    () => client.warehouse.movements.list({ page: 1, page_size: 10, ordering: "-created_at" }),
    [client]
  );
  const recent = useWarehouseQuery<Paginated<StockMovement>>(fetchRecent, { deps: [] });

  const columns: ReadonlyArray<WarehouseColumn<StockMovement>> = [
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
      key: "status",
      header: t("warehouse.stock.movement.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.movementStatus} />
      ),
    },
    {
      key: "created_at",
      header: t("warehouse.common.date"),
      hideOnMobile: true,
      render: (row) => dateText(row.created_at),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.common.moduleTitle")}
        subtitle={t("warehouse.common.moduleSubtitle")}
        breadcrumbs={[{ label: t("warehouse.common.moduleTitle") }]}
        actions={
          <Link href={warehouseRoutes.analytics} className="bhw-focusable">
            {t("warehouse.common.analyticsTitle")}
          </Link>
        }
      />

      {summary.error !== null && summary.error !== undefined ? (
        <SectionError error={summary.error} onRetry={summary.reload} />
      ) : summary.loading || summary.data === null ? (
        <WarehouseLoadingState rows={2} />
      ) : (
        <div
          style={{
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
          }}
        >
          <SummaryTile
            label={t("warehouse.catalog.materialsTitle")}
            value={summary.data.materials}
            href={warehouseRoutes.materials}
          />
          <SummaryTile
            label={t("warehouse.stock.warehousesTitle")}
            value={summary.data.warehouses}
            href={warehouseRoutes.warehouses}
          />
          <SummaryTile
            label={t("warehouse.stock.itemsTitle")}
            value={summary.data.stockItems}
            href={warehouseRoutes.stock}
          />
          <SummaryTile
            label={t("warehouse.stock.movementsTitle")}
            value={summary.data.movements}
            href={warehouseRoutes.movements}
          />
          <SummaryTile
            label={t("warehouse.receiving.title")}
            value={summary.data.receipts}
            href={warehouseRoutes.receipts}
          />
          <SummaryTile
            label={t("warehouse.issues.title")}
            value={summary.data.issues}
            href={warehouseRoutes.issues}
          />
          <SummaryTile
            label={t("warehouse.stock.countsTitle")}
            value={summary.data.stockCounts}
            href={warehouseRoutes.stockCounts}
          />
          <SummaryTile
            label={t("warehouse.wastes.title")}
            value={summary.data.wastes}
            href={warehouseRoutes.waste}
          />
        </div>
      )}

      <section aria-label={t("warehouse.common.recentMovements")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{t("warehouse.common.recentMovements")}</h2>
        {recent.error !== null && recent.error !== undefined ? (
          <SectionError error={recent.error} onRetry={recent.reload} />
        ) : !recent.loading && (recent.data?.results.length ?? 0) === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.recentMovements")}
            columns={columns}
            rows={recent.data?.results ?? []}
            rowKey={(row) => row.id}
            loading={recent.loading}
          />
        )}
      </section>
    </div>
  );
}

export default function WarehouseOverviewPage() {
  return (
    <WarehouseGuard>
      <OverviewContent />
    </WarehouseGuard>
  );
}
