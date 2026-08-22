"use client";

// Тафсилоти барӯйхатгирӣ: freeze (start) -> шумурдан -> submit -> variance ->
// approve -> post (+ cancel).
//
// *** VARIANCE АЗ СЕРВЕР ***
// `variance` майдони ҳисобшудаи serializer аст — UI онро танҳо нишон медиҳад
// ва ҳеҷ тафовутеро худаш ҳисоб намекунад. Сифр дар шумориш ИҶОЗАТ аст
// («воқеан 0») — ниг. `zeroAllowedHint`.

import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { StockCountLine, StockCountSubmitBody } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseStatusBadge,
  WarehouseTable,
  WarehouseVersionConflictDialog,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../../features/warehouse/shared";
import {
  useMaterialOptions,
  useStockCount,
  useWarehouseOptions,
} from "../../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  formatQuantity,
  materialLabel,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../../features/warehouse/constants";

const primaryButton = {
  padding: "8px 16px",
  borderRadius: 8,
  background: warehouseColors.accent,
  color: "#fff",
  fontWeight: 600,
  border: `1px solid ${warehouseColors.accent}`,
  cursor: "pointer",
} as const;

const dangerButton = {
  ...primaryButton,
  background: warehouseColors.surface,
  color: warehouseColors.danger,
  border: `1px solid ${warehouseColors.danger}`,
} as const;

function StockCountDetailContent({ countId }: { countId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const query = useStockCount(countId);

  // Ном ба ҷои порчаи UUID — serializer танҳо ID медиҳад.
  const materials = useMaterialOptions();
  const warehouses = useWarehouseOptions();

  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);
  const canAudit = hasPermission(WAREHOUSE_PERMISSIONS.audit);

  const [counted, setCounted] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState<unknown>(null);

  const options = {
    onSuccess: (updated: NonNullable<typeof query.data>) => query.setData(updated),
    onStale: (raised: unknown) => setConflict(raised),
  };
  const start = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.stockCounts.start(id, version),
    options
  );
  const submit = useWarehouseMutation(
    (id: string, body: StockCountSubmitBody, version: number) =>
      client.warehouse.stockCounts.submit(id, body, version),
    options
  );
  const approve = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.stockCounts.approve(id, version),
    options
  );
  const postAction = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.stockCounts.post(id, version),
    options
  );
  const cancel = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.stockCounts.cancel(id, version),
    options
  );

  if (query.loading) return <WarehouseLoadingState rows={6} panel />;

  if (query.error !== null && query.error !== undefined) {
    const variant = errors.isForbidden(query.error)
      ? ("forbidden" as const)
      : errors.isNotFound(query.error)
        ? ("notFound" as const)
        : ("error" as const);
    return (
      <WarehouseErrorState
        variant={variant}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={variant === "error" ? query.reload : undefined}
      />
    );
  }

  const count = query.data;
  if (count === null) return <WarehouseEmptyState variant="empty" />;

  const isDraft = count.status === "draft";
  const isInProgress = count.status === "in_progress";
  const isSubmitted = count.status === "submitted";
  const isApproved = count.status === "approved";
  const busy =
    start.loading || submit.loading || approve.loading || postAction.loading || cancel.loading;

  const countedValue = (line: StockCountLine): string =>
    counted[line.id] ?? (line.counted_quantity === null ? "" : line.counted_quantity);

  const submitBody = (): StockCountSubmitBody => ({
    lines: count.lines
      .filter((line) => /^\d+(\.\d+)?$/.test(countedValue(line).trim()))
      .map((line) => ({ line_id: line.id, counted_quantity: countedValue(line).trim() })),
  });

  const allCounted = count.lines.every((line) => /^\d+(\.\d+)?$/.test(countedValue(line).trim()));

  const lineColumns: ReadonlyArray<WarehouseColumn<StockCountLine>> = [
    {
      key: "material",
      header: t("warehouse.common.material"),
      render: (line) => materialName(line.material),
    },
    {
      key: "snapshot",
      header: t("warehouse.stock.count.snapshotQuantity"),
      numeric: true,
      render: (line) => formatQuantity(line.snapshot_quantity),
    },
    {
      key: "counted",
      header: t("warehouse.stock.count.countedQuantity"),
      numeric: true,
      render: (line) =>
        isInProgress && canAudit ? (
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${t("warehouse.stock.count.countedQuantity")} — ${materialName(line.material)}`}
            style={{ ...controlStyle(false), maxWidth: 120 }}
            value={countedValue(line)}
            onChange={(event) =>
              setCounted((previous) => ({ ...previous, [line.id]: event.target.value }))
            }
          />
        ) : line.counted_quantity === null ? (
          t("warehouse.common.notSet")
        ) : (
          formatQuantity(line.counted_quantity)
        ),
    },
    {
      // Фарқият аз СЕРВЕР — ранг танҳо таъкиди визуалӣ, аломати +/- матн аст.
      key: "variance",
      header: t("warehouse.stock.count.variance"),
      numeric: true,
      render: (line) => {
        const text = formatQuantity(line.variance);
        const negative = line.variance.startsWith("-");
        const nonZero = text !== "0" && text !== "—";
        return (
          <span
            style={
              nonZero
                ? { color: negative ? warehouseColors.danger : warehouseColors.accent, fontWeight: 700 }
                : undefined
            }
          >
            {text}
          </span>
        );
      },
    },
  ];

  const actionError =
    start.error ?? submit.error ?? approve.error ?? postAction.error ?? cancel.error;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={`${t("warehouse.stock.count.number")} ${count.number === "" ? shortId(count.id) : count.number}`}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.countsTitle"), href: warehouseRoutes.stockCounts },
          { label: count.number === "" ? shortId(count.id) : count.number },
        ]}
        backHref={warehouseRoutes.stockCounts}
        badges={
          <WarehouseStatusBadge code={count.status} namespace={WAREHOUSE_NAMESPACES.countStatus} />
        }
        meta={
          <>
            <span>
              {t("warehouse.stock.count.warehouse")}: {warehouseName(count.warehouse)}
            </span>
            <span>
              {t("warehouse.stock.count.snapshotTakenAt")}:{" "}
              {dateText(count.snapshot_taken_at, t("warehouse.common.notSet"))}
            </span>
          </>
        }
        actions={
          canAudit ? (
            <>
              {isDraft ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void start.mutate(count.id, count.row_version)}
                >
                  {t("warehouse.stock.count.action.start")}
                </button>
              ) : null}
              {isInProgress ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy || !allCounted}
                  onClick={() => void submit.mutate(count.id, submitBody(), count.row_version)}
                >
                  {t("warehouse.stock.count.action.submit")}
                </button>
              ) : null}
              {isSubmitted ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void approve.mutate(count.id, count.row_version)}
                >
                  {t("warehouse.stock.count.action.approve")}
                </button>
              ) : null}
              {isApproved ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void postAction.mutate(count.id, count.row_version)}
                >
                  {t("warehouse.stock.count.action.post")}
                </button>
              ) : null}
              {isDraft || isInProgress || isSubmitted ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={dangerButton}
                  disabled={busy}
                  onClick={() => void cancel.mutate(count.id, count.row_version)}
                >
                  {t("warehouse.stock.count.action.cancel")}
                </button>
              ) : null}
            </>
          ) : null
        }
      />

      {isInProgress ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("warehouse.stock.count.zeroAllowedHint")}
        </p>
      ) : null}

      {actionError !== null && actionError !== undefined && !errors.isStale(actionError) ? (
        <WarehouseErrorState
          variant={errors.isBusinessRule(actionError) ? "businessRule" : "error"}
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError)}
          requiredPermission={errors.requiredPermission(actionError)}
          compact
        />
      ) : null}

      <section aria-label={t("warehouse.common.lines")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{t("warehouse.common.lines")}</h2>
        {count.lines.length === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.lines")}
            columns={lineColumns}
            rows={count.lines}
            rowKey={(line) => line.id}
          />
        )}
      </section>

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          start.reset();
          submit.reset();
          approve.reset();
          postAction.reset();
          cancel.reset();
          query.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          start.reset();
          submit.reset();
          approve.reset();
          postAction.reset();
          cancel.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseStockCountDetailPage() {
  const params = useParams();
  const raw = params.countId;
  const countId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <StockCountDetailContent countId={countId} />
    </WarehouseGuard>
  );
}
