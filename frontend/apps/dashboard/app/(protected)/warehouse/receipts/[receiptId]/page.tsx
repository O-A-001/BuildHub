"use client";

// Тафсилоти қабули мол: флоуи receive -> inspection -> post (+ reverse).
//
// *** ОГОҲИИ OVER-RECEIPT ***
// Миқдори фармоиш дар сатри GRN нест (танҳо `order_line`), бинобар ин қарори
// ниҳоӣ аз они СЕРВЕР аст: 422 `goods_receipt_over_receipt`. UI ин хаторо
// graceful нишон медиҳад ва огоҳии мушаххас (`overReceiptWarning`) илова
// мекунад — корбар мефаҳмад, ки маҳз чӣ рад шуд.
//
// Карантин: сатрҳои санҷиш бо `quarantine=true` нишонаи худро мегиранд.

import { useParams } from "next/navigation";
import { useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import type {
  GoodsReceiptInspectBody,
  GoodsReceiptLine,
  ReceivingInspectionLineWriteBody,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseDialog,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseStatusBadge,
  WarehouseTable,
  WarehouseVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../../features/warehouse/shared";
import {
  useMaterialOptions,
  useReceipt,
  useReceiptInspections,
  useSupplierNameOptions,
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
  supplierLabel,
  warehouseLabel,
  warehouseRoutes,
} from "../../../../features/warehouse/constants";

/** Ҳолати таҳрири сатри санҷиш. */
interface InspectionDraftLine {
  receiptLineId: string;
  passed: string;
  failed: string;
  quarantine: boolean;
  reason: string;
}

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

/** Оё хато маҳз over-receipt аст? — барои огоҳии мушаххас. */
function isOverReceipt(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === "goods_receipt_over_receipt";
}

function ReceiptDetailContent({ receiptId }: { receiptId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const query = useReceipt(receiptId);
  const inspections = useReceiptInspections(receiptId);

  // Ном ба ҷои порчаи UUID. `order`, `inspector` ва `receipt_line` ID мемонанд:
  // барои онҳо рӯйхати ҳалкунанда нест (ниг. ҳисобот).
  const materials = useMaterialOptions();
  const warehouses = useWarehouseOptions();
  const suppliers = useSupplierNameOptions();

  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);
  const supplierName = nameResolver(suppliers.data?.results ?? [], supplierLabel);

  const canReceive = hasPermission(WAREHOUSE_PERMISSIONS.receive);
  // Reverse ислоҳи ledger аст: backend (`GoodsReceiptViewSet`) барои он маҳз
  // `warehouse.adjust` мехоҳад, дар ҳоле ки receive/inspect/post бо
  // `warehouse.receive` мераванд.
  const canAdjust = hasPermission(WAREHOUSE_PERMISSIONS.adjust);

  const [requireInspection, setRequireInspection] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspectLines, setInspectLines] = useState<InspectionDraftLine[]>([]);
  const [inspectNotes, setInspectNotes] = useState("");
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState("");
  const [conflict, setConflict] = useState<unknown>(null);

  const receive = useWarehouseMutation(
    (id: string, body: { require_inspection?: boolean }, version: number) =>
      client.warehouse.goodsReceipts.receive(id, body, version),
    {
      onSuccess: (updated) => query.setData(updated),
      onStale: (raised) => setConflict(raised),
    }
  );
  const inspect = useWarehouseMutation(
    (id: string, body: GoodsReceiptInspectBody, version: number) =>
      client.warehouse.goodsReceipts.inspect(id, body, version),
    {
      // Ҷавоб ҲУҶҶАТИ САНҶИШ аст, на GRN — GRN аз нав хонда мешавад, то
      // ҳолати нав (accepted/partially_accepted/rejected) намоён шавад.
      onSuccess: () => {
        setInspectOpen(false);
        query.reload();
        inspections.reload();
      },
      onStale: (raised) => setConflict(raised),
    }
  );
  const post = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.goodsReceipts.post(id, version),
    {
      onSuccess: (updated) => query.setData(updated),
      onStale: (raised) => setConflict(raised),
    }
  );
  const reverse = useWarehouseMutation(
    (id: string, body: { reason: string }, version: number) =>
      client.warehouse.goodsReceipts.reverse(id, body, version),
    {
      onSuccess: (updated) => {
        setReverseOpen(false);
        setReverseReason("");
        query.setData(updated);
      },
      onStale: (raised) => setConflict(raised),
    }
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

  const receipt = query.data;
  if (receipt === null) return <WarehouseEmptyState variant="empty" />;

  const lineColumns: ReadonlyArray<WarehouseColumn<GoodsReceiptLine>> = [
    {
      key: "material",
      header: t("warehouse.receiving.line.material"),
      render: (line) => materialName(line.material),
    },
    {
      key: "received",
      header: t("warehouse.receiving.line.quantityReceived"),
      numeric: true,
      render: (line) => formatQuantity(line.quantity_received),
    },
    {
      key: "accepted",
      header: t("warehouse.receiving.line.quantityAccepted"),
      numeric: true,
      render: (line) => formatQuantity(line.quantity_accepted),
    },
    {
      key: "rejected",
      header: t("warehouse.receiving.line.quantityRejected"),
      numeric: true,
      hideOnMobile: true,
      render: (line) => formatQuantity(line.quantity_rejected),
    },
    {
      key: "damaged",
      header: t("warehouse.receiving.line.quantityDamaged"),
      numeric: true,
      hideOnMobile: true,
      render: (line) => formatQuantity(line.quantity_damaged),
    },
    {
      key: "note",
      header: t("warehouse.receiving.line.note"),
      hideOnMobile: true,
      render: (line) => (line.note === "" ? t("warehouse.common.notSet") : line.note),
    },
  ];

  const isDraft = receipt.status === "draft";
  const isInspectionPending = receipt.status === "inspection_pending";
  const canPost = ["received", "accepted", "partially_accepted"].includes(receipt.status);
  const isPosted = receipt.status === "posted";

  const openInspect = () => {
    inspect.reset();
    setInspectLines(
      receipt.lines.map((line) => ({
        receiptLineId: line.id,
        passed: line.quantity_received,
        failed: "0",
        quarantine: false,
        reason: "",
      }))
    );
    setInspectNotes("");
    setInspectOpen(true);
  };

  const submitInspect = () => {
    const body: GoodsReceiptInspectBody = {
      lines: inspectLines.map((line): ReceivingInspectionLineWriteBody => {
        const writeLine: ReceivingInspectionLineWriteBody = { receipt_line_id: line.receiptLineId };
        if (line.passed.trim() !== "") writeLine.quantity_passed = line.passed.trim();
        if (line.failed.trim() !== "") writeLine.quantity_failed = line.failed.trim();
        if (line.quarantine) writeLine.quarantine = true;
        if (line.reason.trim() !== "") writeLine.reason = line.reason.trim();
        return writeLine;
      }),
    };
    if (inspectNotes.trim() !== "") body.notes = inspectNotes.trim();
    void inspect.mutate(receipt.id, body, receipt.row_version);
  };

  const actionError =
    receive.error ?? post.error ?? (inspectOpen ? null : inspect.error) ?? (reverseOpen ? null : reverse.error);

  const inspectionRows = inspections.data?.results ?? [];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={`${t("warehouse.receiving.field.number")} ${receipt.number === "" ? shortId(receipt.id) : receipt.number}`}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.receiving.title"), href: warehouseRoutes.receipts },
          { label: receipt.number === "" ? shortId(receipt.id) : receipt.number },
        ]}
        backHref={warehouseRoutes.receipts}
        badges={
          <WarehouseStatusBadge code={receipt.status} namespace={WAREHOUSE_NAMESPACES.receiptStatus} />
        }
        meta={
          <>
            <span>
              {t("warehouse.receiving.field.warehouse")}: {warehouseName(receipt.warehouse)}
            </span>
            {receipt.supplier !== null ? (
              <span>
                {t("warehouse.receiving.field.supplier")}: {supplierName(receipt.supplier)}
              </span>
            ) : null}
            {receipt.order !== null ? (
              <span>
                {t("warehouse.receiving.field.order")}: <code>{shortId(receipt.order)}</code>
              </span>
            ) : null}
            <span>
              {t("warehouse.receiving.field.receivedAt")}:{" "}
              {dateText(receipt.received_at, t("warehouse.common.notSet"))}
            </span>
            <span>
              {t("warehouse.receiving.field.postedAt")}:{" "}
              {dateText(receipt.posted_at, t("warehouse.common.notSet"))}
            </span>
          </>
        }
        actions={
          canReceive || canAdjust ? (
            <>
              {canReceive && isDraft ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={receive.loading}
                  onClick={() =>
                    void receive.mutate(
                      receipt.id,
                      requireInspection ? { require_inspection: true } : {},
                      receipt.row_version
                    )
                  }
                >
                  {t("warehouse.receiving.action.receive")}
                </button>
              ) : null}
              {canReceive && isInspectionPending ? (
                <button type="button" className="bhw-focusable" style={primaryButton} onClick={openInspect}>
                  {t("warehouse.receiving.action.inspect")}
                </button>
              ) : null}
              {canReceive && canPost ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={post.loading}
                  onClick={() => void post.mutate(receipt.id, receipt.row_version)}
                >
                  {t("warehouse.receiving.action.post")}
                </button>
              ) : null}
              {canAdjust && isPosted ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={dangerButton}
                  onClick={() => {
                    reverse.reset();
                    setReverseOpen(true);
                  }}
                >
                  {t("warehouse.receiving.action.reverse")}
                </button>
              ) : null}
            </>
          ) : null
        }
      />

      {/* Интихоби санҷиши ҳатмӣ ПЕШ аз receive. */}
      {isDraft && canReceive ? (
        <label className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            style={checkboxStyle}
            checked={requireInspection}
            onChange={(event) => setRequireInspection(event.target.checked)}
          />
          <span>
            {t("warehouse.receiving.requireInspection")}{" "}
            <span className="muted" style={{ fontSize: 12 }}>
              {t("warehouse.receiving.requireInspectionHint")}
            </span>
          </span>
        </label>
      ) : null}

      {actionError !== null && actionError !== undefined && !errors.isStale(actionError) ? (
        <WarehouseErrorState
          variant={errors.isBusinessRule(actionError) ? "businessRule" : "error"}
          message={errors.message(actionError)}
          hint={isOverReceipt(actionError) ? t("warehouse.receiving.overReceiptWarning") : undefined}
          requestId={errors.requestId(actionError)}
          requiredPermission={errors.requiredPermission(actionError)}
          compact
        />
      ) : null}

      <section aria-label={t("warehouse.common.lines")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{t("warehouse.common.lines")}</h2>
        {receipt.lines.length === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.lines")}
            columns={lineColumns}
            rows={receipt.lines}
            rowKey={(line) => line.id}
          />
        )}
      </section>

      <section aria-label={t("warehouse.receiving.inspection.title")} className="stack" style={{ gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("warehouse.receiving.inspection.title")}</h2>
        {inspections.loading ? (
          <WarehouseLoadingState rows={2} />
        ) : inspectionRows.length === 0 ? (
          <WarehouseEmptyState compact title={t("warehouse.receiving.inspection.empty")} />
        ) : (
          inspectionRows.map((inspection) => (
            <div
              key={inspection.id}
              className="stack"
              style={{
                gap: 8,
                border: `1px solid ${warehouseColors.border}`,
                borderRadius: 12,
                padding: 16,
              }}
            >
              <div className="row" style={{ gap: 8 }}>
                <WarehouseStatusBadge
                  code={inspection.status}
                  namespace={WAREHOUSE_NAMESPACES.receivingInspectionStatus}
                />
                {inspection.inspector !== null ? (
                  <span className="muted" style={{ fontSize: 12 }}>
                    {t("warehouse.receiving.inspection.inspector")}: <code>{shortId(inspection.inspector)}</code>
                  </span>
                ) : null}
              </div>
              {inspection.notes !== "" ? (
                <p className="muted" style={{ margin: 0 }}>
                  {inspection.notes}
                </p>
              ) : null}
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {inspection.lines.map((line) => (
                  <li key={line.id} style={{ fontSize: 13 }}>
                    <code>{shortId(line.receipt_line)}</code>
                    {" · "}
                    {t("warehouse.receiving.inspection.quantityPassed")}: {formatQuantity(line.quantity_passed)}
                    {" · "}
                    {t("warehouse.receiving.inspection.quantityFailed")}: {formatQuantity(line.quantity_failed)}
                    {line.quarantine ? (
                      <>
                        {" · "}
                        <strong style={{ color: warehouseColors.danger }}>
                          {t("warehouse.receiving.inspection.quarantine")}
                        </strong>
                      </>
                    ) : null}
                    {line.reason !== "" ? ` · ${line.reason}` : ""}
                  </li>
                ))}
              </ul>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {t("warehouse.receiving.inspection.readOnlyHint")}
              </p>
            </div>
          ))
        )}
      </section>

      {/* --- диалоги санҷиш --- */}
      <WarehouseDialog
        open={inspectOpen}
        title={t("warehouse.receiving.action.inspect")}
        pending={inspect.loading}
        error={
          inspect.error !== null && inspect.error !== undefined && !errors.isStale(inspect.error)
            ? errors.message(inspect.error)
            : null
        }
        onConfirm={submitInspect}
        onCancel={() => {
          if (inspect.loading) return;
          setInspectOpen(false);
        }}
      >
        {inspectLines.map((line, index) => (
          <div key={line.receiptLineId} className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
            <span style={{ fontSize: 12, flex: "1 1 100%" }}>
              <code>{shortId(line.receiptLineId)}</code>
            </span>
            <WarehouseField
              label={t("warehouse.receiving.inspection.quantityPassed")}
              htmlFor={`inspect-passed-${index}`}
              style={{ flex: "1 1 120px" }}
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`inspect-passed-${index}`}
                  type="text"
                  inputMode="decimal"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={line.passed}
                  onChange={(event) =>
                    setInspectLines((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, passed: event.target.value } : item
                      )
                    )
                  }
                />
              )}
            </WarehouseField>
            <WarehouseField
              label={t("warehouse.receiving.inspection.quantityFailed")}
              htmlFor={`inspect-failed-${index}`}
              style={{ flex: "1 1 120px" }}
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`inspect-failed-${index}`}
                  type="text"
                  inputMode="decimal"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={line.failed}
                  onChange={(event) =>
                    setInspectLines((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, failed: event.target.value } : item
                      )
                    )
                  }
                />
              )}
            </WarehouseField>
            <label className="row" style={{ gap: 6 }}>
              <input
                type="checkbox"
                style={checkboxStyle}
                checked={line.quarantine}
                onChange={(event) =>
                  setInspectLines((previous) =>
                    previous.map((item, i) =>
                      i === index ? { ...item, quarantine: event.target.checked } : item
                    )
                  )
                }
              />
              {t("warehouse.receiving.inspection.quarantine")}
            </label>
          </div>
        ))}

        <WarehouseField label={t("warehouse.receiving.inspection.notes")} htmlFor="inspect-notes">
          {({ describedBy, invalid }) => (
            <textarea
              id="inspect-notes"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={inspectNotes}
              onChange={(event) => setInspectNotes(event.target.value)}
            />
          )}
        </WarehouseField>
      </WarehouseDialog>

      {/* --- диалоги reverse --- */}
      <WarehouseDialog
        open={reverseOpen}
        title={t("warehouse.receiving.action.reverse")}
        danger
        pending={reverse.loading}
        error={
          reverse.error !== null && reverse.error !== undefined && !errors.isStale(reverse.error)
            ? errors.message(reverse.error)
            : null
        }
        confirmDisabled={reverseReason.trim() === ""}
        onConfirm={() =>
          void reverse.mutate(receipt.id, { reason: reverseReason.trim() }, receipt.row_version)
        }
        onCancel={() => {
          if (reverse.loading) return;
          setReverseOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.common.reason")}
          htmlFor="receipt-reverse-reason"
          required
          error={errors.fieldErrors(reverse.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="receipt-reverse-reason"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reverseReason}
              onChange={(event) => setReverseReason(event.target.value)}
            />
          )}
        </WarehouseField>
      </WarehouseDialog>

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          receive.reset();
          inspect.reset();
          post.reset();
          reverse.reset();
          setInspectOpen(false);
          setReverseOpen(false);
          query.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          receive.reset();
          inspect.reset();
          post.reset();
          reverse.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseReceiptDetailPage() {
  const params = useParams();
  const raw = params.receiptId;
  const receiptId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <ReceiptDetailContent receiptId={receiptId} />
    </WarehouseGuard>
  );
}
