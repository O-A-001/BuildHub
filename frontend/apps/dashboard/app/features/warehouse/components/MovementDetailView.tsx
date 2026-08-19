"use client";

// Тафсилоти ҳаракати захира + амалҳои ҳуҷҷат (post / reverse / cancel).
//
// Ин компонент ҳам дар `/warehouse/movements/[movementId]` ва ҳам дар
// `/warehouse/transfers/[transferId]` истифода мешавад — интиқол дар backend
// ҷуфти ҳамон ҳаракатҳост, саҳифаи ҷудогонаи он танҳо breadcrumb-и дигар
// дорад.
//
// *** ТУГМАҲО АЗ РӮИ STATUS + PERMISSION ***
// `post`/`cancel` танҳо барои draft, `reverse` танҳо барои posted. Иҷозат:
// backend (`StockMovementViewSet.get_required_permission`) барои post/cancel
// иҷозатро аз НАВЪИ ҲАРАКАТ мегирад (receipt -> receive, issue -> issue,
// transfer_* -> transfer, adjustment_* -> adjust, ...), reverse бошад ҳамеша
// `warehouse.adjust` аст — ин ҷо ҳамон харита такрор мешавад
// (`MOVEMENT_TYPE_PERMISSIONS`). Сервер ба ҳар ҳол аз нав месанҷад; ин ҷо
// танҳо тугмаи корнакарда пешгирӣ мешавад. Хатои 422 (гузариши манъшуда)
// graceful нишон дода мешавад.

import Link from "next/link";
import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { StockMovement, StockMovementLine } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WAREHOUSE_MOVEMENT_TONES,
  WarehouseDialog,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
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
} from "../shared";
import { useMaterialOptions, useMovement, useUnits, useWarehouseOptions } from "../hooks";
import {
  MOVEMENT_TYPE_PERMISSIONS,
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  formatQuantity,
  materialLabel,
  nameResolver,
  shortId,
  unitLabel,
  warehouseLabel,
  warehouseRoutes,
} from "../constants";

export interface MovementDetailViewProps {
  movementId: string;
  /** Роҳи бахше, ки корбар аз он омад (ҳаракатҳо ё интиқолҳо). */
  parentRoute?: string;
  parentLabelKey?: string;
}

const actionButtonStyle = (danger: boolean) => ({
  padding: "8px 16px",
  borderRadius: 8,
  border: `1px solid ${danger ? warehouseColors.danger : warehouseColors.accent}`,
  background: danger ? warehouseColors.surface : warehouseColors.accent,
  color: danger ? warehouseColors.danger : "#fff",
  fontWeight: 600,
  cursor: "pointer",
});

export function MovementDetailView({
  movementId,
  parentRoute = warehouseRoutes.movements,
  parentLabelKey = "warehouse.stock.movementsTitle",
}: MovementDetailViewProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const query = useMovement(movementId);

  // Ном ба ҷои порчаи UUID — serializer-и ҳаракат танҳо ID медиҳад.
  // `from_location`/`to_location` ва `reference_id` ID мемонанд: ҷойгирҳо ба
  // анбори мушаххас вобастаанд ва рӯйхати умумӣ надоранд (ниг. ҳисобот).
  const materials = useMaterialOptions();
  const units = useUnits();
  const warehouses = useWarehouseOptions();

  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);
  const unitName = nameResolver(units.data?.results ?? [], unitLabel);
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);
  const movement = query.data;

  // reverse сабаб талаб мекунад — диалоги худӣ бо майдони reason.
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [conflict, setConflict] = useState<unknown>(null);

  const canAdjust = hasPermission(WAREHOUSE_PERMISSIONS.adjust);

  const post = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.movements.post(id, version),
    {
      onSuccess: (updated) => query.setData(updated),
      onStale: (raised) => setConflict(raised),
    }
  );
  const cancel = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.movements.cancel(id, version),
    {
      onSuccess: (updated) => query.setData(updated),
      onStale: (raised) => setConflict(raised),
    }
  );
  const reverse = useWarehouseMutation(
    (id: string, body: { reason: string }, version: number) =>
      client.warehouse.movements.reverse(id, body, version),
    {
      // Ҷавоб ҲУҶҶАТИ НАВи reversal аст — ҳуҷҷати ҷорӣ аз нав хонда мешавад,
      // то ҳолати `reversed`-и он намоён шавад.
      onSuccess: () => {
        setReverseOpen(false);
        setReason("");
        query.reload();
      },
      onStale: (raised) => setConflict(raised),
    }
  );

  const dismissConflict = useCallback(() => {
    setConflict(null);
    post.reset();
    cancel.reset();
    reverse.reset();
  }, [cancel, post, reverse]);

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

  if (movement === null) return <WarehouseEmptyState variant="empty" />;

  // post/cancel иҷозати худи навъи ҳаракатро мехоҳанд; навъи бе сатр дар
  // харита (реҳн ва ғ.) дар backend deny-all аст — тугма нишон дода намешавад.
  const typePermission = MOVEMENT_TYPE_PERMISSIONS[movement.movement_type];
  const canOperate = typePermission !== undefined && hasPermission(typePermission);

  const lineColumns: ReadonlyArray<WarehouseColumn<StockMovementLine>> = [
    {
      key: "material",
      header: t("warehouse.common.material"),
      render: (line) => materialName(line.material),
    },
    {
      key: "quantity",
      header: t("warehouse.common.quantity"),
      numeric: true,
      render: (line) => formatQuantity(line.quantity),
    },
    {
      key: "unit",
      header: t("warehouse.common.unit"),
      render: (line) => unitName(line.unit),
    },
    {
      key: "from_location",
      header: t("warehouse.stock.movement.fromLocation"),
      hideOnMobile: true,
      render: (line) =>
        line.from_location === null ? t("warehouse.common.notSet") : <code>{shortId(line.from_location)}</code>,
    },
    {
      key: "to_location",
      header: t("warehouse.stock.movement.toLocation"),
      hideOnMobile: true,
      render: (line) =>
        line.to_location === null ? t("warehouse.common.notSet") : <code>{shortId(line.to_location)}</code>,
    },
  ];

  const isDraft = movement.status === "draft";
  const isPosted = movement.status === "posted";

  // Хатои амали охирин (пас аз пӯшидани диалоги reverse ҳам намоён мемонад).
  const actionError = post.error ?? cancel.error ?? (reverseOpen ? null : reverse.error);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={`${t("warehouse.stock.movement.number")} ${movement.number === "" ? shortId(movement.id) : movement.number}`}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t(parentLabelKey), href: parentRoute },
          { label: movement.number === "" ? shortId(movement.id) : movement.number },
        ]}
        backHref={parentRoute}
        badges={
          <>
            <WarehouseStatusBadge
              code={movement.movement_type}
              namespace={WAREHOUSE_NAMESPACES.movementType}
              toneMap={WAREHOUSE_MOVEMENT_TONES}
              withDot={false}
            />
            <WarehouseStatusBadge
              code={movement.status}
              namespace={WAREHOUSE_NAMESPACES.movementStatus}
              withDot
            />
          </>
        }
        meta={
          <>
            <span>
              {t("warehouse.stock.movement.warehouse")}: {warehouseName(movement.warehouse)}
            </span>
            {movement.destination_warehouse !== null ? (
              <span>
                {t("warehouse.stock.movement.destinationWarehouse")}:{" "}
                {warehouseName(movement.destination_warehouse)}
              </span>
            ) : null}
            <span>
              {t("warehouse.stock.movement.postedAt")}: {dateText(movement.posted_at, t("warehouse.common.notSet"))}
            </span>
            {movement.reference_type !== "" ? (
              <span>
                {t("warehouse.stock.movement.reference")}: {movement.reference_type}{" "}
                <code>{shortId(movement.reference_id)}</code>
              </span>
            ) : null}
            {movement.reversed_movement !== null ? (
              <Link href={warehouseRoutes.movement(movement.reversed_movement)} className="bhw-focusable">
                {t("warehouse.movementType.reversal")}: {shortId(movement.reversed_movement)}
              </Link>
            ) : null}
          </>
        }
        actions={
          canOperate || canAdjust ? (
            <>
              {canOperate && isDraft ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={actionButtonStyle(false)}
                  disabled={post.loading || cancel.loading}
                  onClick={() => void post.mutate(movement.id, movement.row_version)}
                >
                  {t("warehouse.stock.movement.action.post")}
                </button>
              ) : null}
              {canOperate && isDraft ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={actionButtonStyle(true)}
                  disabled={post.loading || cancel.loading}
                  onClick={() => void cancel.mutate(movement.id, movement.row_version)}
                >
                  {t("warehouse.stock.movement.action.cancel")}
                </button>
              ) : null}
              {canAdjust && isPosted ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={actionButtonStyle(true)}
                  onClick={() => {
                    reverse.reset();
                    setReverseOpen(true);
                  }}
                >
                  {t("warehouse.stock.movement.action.reverse")}
                </button>
              ) : null}
            </>
          ) : null
        }
      />

      {movement.reason !== "" ? (
        <p className="muted" style={{ margin: 0 }}>
          {t("warehouse.common.reason")}: {movement.reason}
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
        {movement.lines.length === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.lines")}
            columns={lineColumns}
            rows={movement.lines}
            rowKey={(line) => line.id}
          />
        )}
      </section>

      {/* Диалоги reverse: сабаб ҲАТМИСТ (`MovementReverseSerializer`). */}
      <WarehouseDialog
        open={reverseOpen}
        title={t("warehouse.stock.movement.action.reverse")}
        message={t("warehouse.stock.movement.reverseHint")}
        danger
        pending={reverse.loading}
        error={
          reverse.error !== null && reverse.error !== undefined && !errors.isStale(reverse.error)
            ? errors.message(reverse.error)
            : null
        }
        confirmDisabled={reason.trim() === ""}
        onConfirm={() => void reverse.mutate(movement.id, { reason: reason.trim() }, movement.row_version)}
        onCancel={() => {
          if (reverse.loading) return;
          setReverseOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.common.reason")}
          htmlFor="movement-reverse-reason"
          required
          error={errors.fieldErrors(reverse.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="movement-reverse-reason"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WarehouseField>
      </WarehouseDialog>

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          dismissConflict();
          query.reload();
        }}
        onDismiss={dismissConflict}
      />
    </div>
  );
}

export default MovementDetailView;
