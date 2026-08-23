"use client";

// Обзори модули анбор: ҷамъбасти рақамҳо + ҳаракатҳои охирин.
//
// Ҳар рақам `count`-и СЕРВЕР аст (`useWarehouseSummary`) — ҳеҷ ҷамъ дар
// клиент ҳисоб намешавад. Ҳаракатҳои охирин ҳамон рӯйхати асосист бо
// `page_size=10` ва тартиби `-created_at`.

import Link from "next/link";
import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import { IconExecutive } from "@buildhub/ui";
import type { Paginated, StockMovement } from "@buildhub/types";
import { useLocale } from "../../locale";
import {
  WAREHOUSE_MOVEMENT_TONES,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseGuard,
  WarehouseKpi,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseSection,
  WarehouseStatusBadge,
  WarehouseTable,
  useWarehouseError,
  useWarehouseQuery,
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
          <Link
            href={warehouseRoutes.analytics}
            className="bh-btn bhw-focusable"
            data-variant="secondary"
          >
            <IconExecutive size={16} />
            {t("warehouse.common.analyticsTitle")}
          </Link>
        }
      />

      {summary.error !== null && summary.error !== undefined ? (
        <SectionError error={summary.error} onRetry={summary.reload} />
      ) : summary.loading || summary.data === null ? (
        <WarehouseLoadingState rows={2} />
      ) : (
        <div className="bhw-kpi-grid">
          <WarehouseKpi
            label={t("warehouse.catalog.materialsTitle")}
            value={summary.data.materials}
            href={warehouseRoutes.materials}
          />
          <WarehouseKpi
            label={t("warehouse.stock.warehousesTitle")}
            value={summary.data.warehouses}
            href={warehouseRoutes.warehouses}
          />
          <WarehouseKpi
            label={t("warehouse.stock.itemsTitle")}
            value={summary.data.stockItems}
            href={warehouseRoutes.stock}
          />
          <WarehouseKpi
            label={t("warehouse.stock.movementsTitle")}
            value={summary.data.movements}
            href={warehouseRoutes.movements}
          />
          <WarehouseKpi
            label={t("warehouse.receiving.title")}
            value={summary.data.receipts}
            href={warehouseRoutes.receipts}
          />
          <WarehouseKpi
            label={t("warehouse.issues.title")}
            value={summary.data.issues}
            href={warehouseRoutes.issues}
          />
          <WarehouseKpi
            label={t("warehouse.stock.countsTitle")}
            value={summary.data.stockCounts}
            href={warehouseRoutes.stockCounts}
          />
          <WarehouseKpi
            label={t("warehouse.wastes.title")}
            value={summary.data.wastes}
            href={warehouseRoutes.waste}
          />
        </div>
      )}

      <WarehouseSection title={t("warehouse.common.recentMovements")} aria-label={t("warehouse.common.recentMovements")}>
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
      </WarehouseSection>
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
