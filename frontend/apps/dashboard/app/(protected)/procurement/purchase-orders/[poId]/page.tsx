"use client";

// Тафсилоти фармоиши харид: сатрҳо, ҷамъҳои СЕРВЕР, амалҳои lifecycle,
// amendment бо сабаб ва интиқолҳо/ҷадвали расонидан.
//
// PO-и issued мустақим таҳрир намешавад — ҳар тағйир тавассути `amend` бо
// сабаб меравад ва snapshot-и пеш/баъдро сервер месозад.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  PurchaseOrder,
  PurchaseOrderAmendBody,
  PurchaseOrderLine,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementDialog,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementStatusBadge,
  ProcurementTable,
  ProcurementVersionConflictDialog,
  controlStyle,
  dateText,
  isForbiddenError,
  isNotFoundError,
  orderActionsFor,
  panelStyle,
  procurementColors,
  materialLabel,
  nameResolver,
  procurementRoutes,
  shortId,
  supplierLabel,
  useOrderDeliveries,
  useOrderSchedules,
  useProcurementError,
  useProcurementMaterialOptions,
  useProcurementMutation,
  usePurchaseOrder,
  useSupplierOptions,
  type OrderAction,
  type ProcurementActionSpec,
  type ProcurementColumn,
} from "../../../../features/procurement";

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
      <span style={{ fontSize: 13, color: procurementColors.textMuted }}>{label}</span>
      <span style={{ fontSize: strong ? 16 : 14, fontWeight: strong ? 700 : 500 }}>{value}</span>
    </div>
  );
}

/** Амалҳои PO: гузаришҳо + amend. */
function OrderActions({
  order,
  onUpdated,
  onReload,
}: {
  order: PurchaseOrder;
  onUpdated: (next: PurchaseOrder) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useProcurementError();

  const [pendingSpec, setPendingSpec] = useState<ProcurementActionSpec<OrderAction> | null>(null);
  const [reason, setReason] = useState("");
  const [amendPaymentTerms, setAmendPaymentTerms] = useState("");
  const [amendDeliveryTerms, setAmendDeliveryTerms] = useState("");

  const transition = useProcurementMutation(
    (spec: ProcurementActionSpec<OrderAction>) => {
      if (spec.action === "amend") {
        const body: PurchaseOrderAmendBody = { reason };
        const header: Record<string, unknown> = {};
        if (amendPaymentTerms !== "") header.payment_terms = amendPaymentTerms;
        if (amendDeliveryTerms !== "") header.delivery_terms = amendDeliveryTerms;
        if (Object.keys(header).length > 0) body.header = header;
        return client.procurement.purchaseOrders
          .amend(order.id, body, order.row_version)
          .then((result) => result.order);
      }
      return client.procurement.purchaseOrders[spec.action](
        order.id,
        reason === "" ? {} : { reason },
        order.row_version
      );
    },
    {
      onSuccess: (next) => {
        onUpdated(next);
        setPendingSpec(null);
        setReason("");
        setAmendPaymentTerms("");
        setAmendDeliveryTerms("");
      },
    }
  );

  const actions = orderActionsFor(order.status, hasPermission);
  if (actions.length === 0) return null;

  const isAmend = pendingSpec?.action === "amend";

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((spec) => (
          <button
            key={spec.action}
            type="button"
            className="bhp-focusable"
            onClick={() => {
              transition.reset();
              setReason("");
              setPendingSpec(spec);
            }}
            style={
              spec.danger
                ? { borderColor: procurementColors.danger, color: procurementColors.danger }
                : undefined
            }
          >
            {t(spec.labelKey)}
          </button>
        ))}
      </div>

      <ProcurementDialog
        open={pendingSpec !== null && !errors.isStale(transition.error)}
        title={
          isAmend ? t("procurement.orders.amend.title") : pendingSpec ? t(pendingSpec.labelKey) : ""
        }
        message={isAmend ? t("procurement.orders.amend.hint") : undefined}
        danger={pendingSpec?.danger === true}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={pendingSpec?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingSpec !== null) void transition.mutate(pendingSpec);
        }}
        onCancel={() => {
          setPendingSpec(null);
          setReason("");
          transition.reset();
        }}
      >
        <ProcurementField
          label={
            isAmend
              ? t("procurement.orders.amend.reason")
              : pendingSpec?.requiresReason === true
                ? t("procurement.common.reason")
                : t("procurement.common.reasonOptional")
          }
          htmlFor="order-action-reason"
          required={pendingSpec?.requiresReason === true}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="order-action-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </ProcurementField>

        {isAmend ? (
          <>
            <ProcurementField
              label={t("procurement.orders.field.paymentTerms")}
              htmlFor="order-amend-payment"
            >
              {({ describedBy, invalid }) => (
                <input
                  id="order-amend-payment"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  placeholder={order.payment_terms}
                  value={amendPaymentTerms}
                  onChange={(event) => setAmendPaymentTerms(event.target.value)}
                />
              )}
            </ProcurementField>
            <ProcurementField
              label={t("procurement.orders.field.deliveryTerms")}
              htmlFor="order-amend-delivery"
            >
              {({ describedBy, invalid }) => (
                <input
                  id="order-amend-delivery"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  placeholder={order.delivery_terms}
                  value={amendDeliveryTerms}
                  onChange={(event) => setAmendDeliveryTerms(event.target.value)}
                />
              )}
            </ProcurementField>
          </>
        ) : null}
      </ProcurementDialog>

      <ProcurementVersionConflictDialog
        error={transition.error}
        onReload={() => {
          transition.reset();
          setPendingSpec(null);
          onReload();
        }}
        onDismiss={transition.reset}
      />
    </>
  );
}

function OrderDetailContent({ orderId }: { orderId: string }) {
  const { t } = useLocale();
  const errors = useProcurementError();
  const detail = usePurchaseOrder(orderId);
  const deliveries = useOrderDeliveries(orderId);
  const schedules = useOrderSchedules(orderId);

  // Ном ба ҷои порчаи UUID — `PurchaseOrderSerializer` танҳо ID медиҳад.
  // `source_rfq`/`source_request` рақами ҳуҷҷат надоранд, то ки як дархости
  // иловагӣ нашавад — онҳо ҳамчун ID мемонанд (ниг. ҳисобот).
  const suppliers = useSupplierOptions();
  const materials = useProcurementMaterialOptions();

  const supplierName = nameResolver(suppliers.data?.results ?? [], supplierLabel);
  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);

  const order = detail.data;

  if (detail.loading && order === null) return <ProcurementLoadingState rows={6} />;

  if (order === null) {
    const notFound = isNotFoundError(detail.error);
    const forbidden = isForbiddenError(detail.error);
    return (
      <ProcurementErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        onRetry={notFound || forbidden ? undefined : detail.reload}
      />
    );
  }

  const lineColumns: ReadonlyArray<ProcurementColumn<PurchaseOrderLine>> = [
    {
      key: "material",
      header: t("procurement.orders.line.material"),
      render: (row) => materialName(row.material),
    },
    {
      key: "quantity",
      header: t("procurement.orders.line.quantity"),
      numeric: true,
      render: (row) => row.quantity,
    },
    {
      key: "unit_price",
      header: t("procurement.orders.line.unitPrice"),
      numeric: true,
      render: (row) => row.unit_price,
    },
    {
      key: "discount_percent",
      header: t("procurement.orders.line.discountPercent"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.discount_percent,
    },
    {
      key: "line_total",
      header: t("procurement.orders.line.lineTotal"),
      numeric: true,
      render: (row) => row.line_total,
    },
    {
      key: "received_quantity",
      header: t("procurement.orders.line.receivedQuantity"),
      numeric: true,
      render: (row) => row.received_quantity,
    },
  ];

  const title = order.number === "" ? shortId(order.id) : order.number;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={title}
        subtitle={t("procurement.orders.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.orders.title"), href: procurementRoutes.orders },
          { label: title },
        ]}
        backHref={procurementRoutes.orders}
        badges={
          <ProcurementStatusBadge
            code={order.status}
            namespace={PROCUREMENT_NAMESPACES.orderStatus}
          />
        }
        meta={
          <>
            <span>
              {`${t("procurement.orders.field.supplier")}: `}
              <Link href={procurementRoutes.supplier(order.supplier)} className="bhp-focusable">
                {supplierName(order.supplier)}
              </Link>
            </span>
            <span>
              {`${t("procurement.orders.field.issuedAt")}: ${dateText(
                order.issued_at,
                t("procurement.common.notSet")
              )}`}
            </span>
            {order.source_rfq !== null ? (
              <span>
                {`${t("procurement.orders.field.sourceRfq")}: `}
                <Link href={procurementRoutes.rfq(order.source_rfq)} className="bhp-focusable">
                  {shortId(order.source_rfq)}
                </Link>
              </span>
            ) : null}
            {order.source_request !== null ? (
              <span>
                {`${t("procurement.orders.field.sourceRequest")}: `}
                <Link
                  href={procurementRoutes.request(order.source_request)}
                  className="bhp-focusable"
                >
                  {shortId(order.source_request)}
                </Link>
              </span>
            ) : null}
            {order.cancel_reason !== "" ? (
              <span>
                {`${t("procurement.orders.field.cancelReason")}: ${order.cancel_reason}`}
              </span>
            ) : null}
          </>
        }
        actions={
          <OrderActions
            order={order}
            onUpdated={(next) => detail.setData(next)}
            onReload={detail.reload}
          />
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.common.lines")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.deliveries.hint.grnPosts")}
        </p>
        <ProcurementTable
          caption={t("procurement.common.lines")}
          columns={lineColumns}
          rows={order.lines}
          rowKey={(row) => row.id}
        />
        <div className="stack" style={{ gap: 6, maxWidth: 360, marginLeft: "auto" }}>
          <TotalRow label={t("procurement.orders.field.subtotal")} value={order.subtotal} />
          <TotalRow
            label={t("procurement.orders.field.discountAmount")}
            value={order.discount_amount}
          />
          <TotalRow
            label={`${t("procurement.orders.field.taxAmount")} (${order.tax_percent}%)`}
            value={order.tax_amount}
          />
          <TotalRow
            label={t("procurement.orders.field.totalAmount")}
            value={`${order.total_amount} ${order.currency}`}
            strong
          />
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: "right" }}>
          {t("procurement.common.serverTotalsHint")}
        </p>
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.orders.amendments.title")}</h2>
        {order.amendments.length === 0 ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.orders.amendments.empty")}
            hint=""
          />
        ) : (
          <ol className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 10 }}>
            {order.amendments.map((amendment) => (
              <li key={amendment.id} className="stack" style={{ gap: 4 }}>
                <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>
                    {`${t("procurement.orders.amendments.sequence")}: ${amendment.sequence}`}
                  </span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {dateText(amendment.created_at)}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 14 }}>{amendment.reason}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>
          {t("procurement.deliveries.schedule.title")}
        </h2>
        {schedules.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(schedules.data?.results ?? []).length === 0 && !schedules.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.deliveries.schedule.empty")}
            hint=""
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 6 }}>
            {(schedules.data?.results ?? []).map((schedule) => (
              <li key={schedule.id} className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  {dateText(schedule.expected_date)}
                </span>
                {schedule.note !== "" ? (
                  <span className="muted" style={{ fontSize: 13 }}>
                    {schedule.note}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.deliveries.title")}</h2>
        {deliveries.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(deliveries.data?.results ?? []).length === 0 && !deliveries.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.deliveries.emptyTitle")}
            hint={t("procurement.deliveries.emptyHint")}
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 8 }}>
            {(deliveries.data?.results ?? []).map((delivery) => (
              <li key={delivery.id} className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  {delivery.delivery_reference}
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.deliveries.field.arrivedAt")}: ${dateText(
                    delivery.arrived_at,
                    t("procurement.common.notSet")
                  )}`}
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.common.lines")}: ${delivery.lines.length}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ProcurementOrderDetailPage() {
  const params = useParams();
  const raw = params.poId;
  const orderId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <OrderDetailContent orderId={orderId} />
    </ProcurementGuard>
  );
}
