"use client";

// Сохтани қабули мол — аз фармоиши харид (`order`) ё ad-hoc.
//
// Сатрҳо: мавод + миқдори қабулшуда (+ рақами батч/мӯҳлат барои маводи
// батчдор). Пас аз сохтан корбар ба тафсилот меравад, ки дар он ҷо флоуи
// receive -> inspection -> post идома меёбад.

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { GoodsReceiptCreateBody, GoodsReceiptLineWriteBody } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehousePageHeader,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
} from "../../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../../features/warehouse/shared/errors";
import { useMaterialOptions, useWarehouseOptions } from "../../../../features/warehouse/hooks";
import { WAREHOUSE_PERMISSIONS, warehouseRoutes } from "../../../../features/warehouse/constants";

interface DraftLine {
  material: string;
  quantity: string;
  batchNumber: string;
  expiryDate: string;
}

const EMPTY_LINE: DraftLine = { material: "", quantity: "", batchNumber: "", expiryDate: "" };

function lineComplete(line: DraftLine): boolean {
  return line.material !== "" && /^\d+(\.\d+)?$/.test(line.quantity.trim());
}

function ReceiptNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useWarehouseError();

  const warehouses = useWarehouseOptions();
  const materials = useMaterialOptions();

  const [warehouse, setWarehouse] = useState("");
  const [order, setOrder] = useState("");
  const [supplier, setSupplier] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ ...EMPTY_LINE }]);

  const create = useWarehouseMutation(
    (body: GoodsReceiptCreateBody) => client.warehouse.goodsReceipts.create(body),
    { onSuccess: (receipt) => router.push(warehouseRoutes.receipt(receipt.id)) }
  );
  const fieldErrors = errors.fieldErrors(create.error);

  const readyLines = useMemo(() => lines.filter(lineComplete), [lines]);
  const canSubmit = warehouse !== "" && readyLines.length > 0;

  const materialById = (id: string) =>
    (materials.data?.results ?? []).find((material) => material.id === id);

  const submit = () => {
    const body: GoodsReceiptCreateBody = {
      warehouse,
      lines: readyLines.map((line): GoodsReceiptLineWriteBody => {
        const writeLine: GoodsReceiptLineWriteBody = {
          material: line.material,
          quantity_received: line.quantity.trim(),
        };
        if (line.batchNumber.trim() !== "") writeLine.batch_number = line.batchNumber.trim();
        if (line.expiryDate !== "") writeLine.expiry_date = line.expiryDate;
        return writeLine;
      }),
    };
    if (order.trim() !== "") body.order = order.trim();
    if (supplier.trim() !== "") body.supplier = supplier.trim();
    void create.mutate(body);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.receiving.createTitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.receiving.title"), href: warehouseRoutes.receipts },
          { label: t("warehouse.receiving.createTitle") },
        ]}
        backHref={warehouseRoutes.receipts}
      />

      <form
        className="stack"
        style={{ gap: 14, maxWidth: 760 }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <WarehouseField
          label={t("warehouse.receiving.field.warehouse")}
          htmlFor="receipt-warehouse"
          required
          error={fieldErrors.warehouse}
        >
          {({ describedBy, invalid }) => (
            <select
              id="receipt-warehouse"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={warehouse}
              onChange={(event) => setWarehouse(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {(warehouses.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.code} — ${item.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        {/* PO ихтиёрист — қабули ad-hoc бе фармоиш низ имконпазир аст. */}
        <WarehouseField
          label={t("warehouse.receiving.field.order")}
          htmlFor="receipt-order"
          error={fieldErrors.order}
        >
          {({ describedBy, invalid }) => (
            <input
              id="receipt-order"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={order}
              onChange={(event) => setOrder(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.receiving.field.supplier")}
          htmlFor="receipt-supplier"
          error={fieldErrors.supplier}
        >
          {({ describedBy, invalid }) => (
            <input
              id="receipt-supplier"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
            />
          )}
        </WarehouseField>

        <p style={{ margin: 0, fontWeight: 600 }}>{t("warehouse.common.lines")}</p>

        {lines.map((line, index) => {
          const material = materialById(line.material);
          return (
            <div key={index} className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
              <WarehouseField
                label={t("warehouse.receiving.line.material")}
                htmlFor={`receipt-line-material-${index}`}
                required
                style={{ flex: "2 1 220px" }}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id={`receipt-line-material-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.material}
                    onChange={(event) =>
                      setLines((previous) =>
                        previous.map((item, i) =>
                          i === index ? { ...item, material: event.target.value } : item
                        )
                      )
                    }
                  >
                    <option value="">{t("warehouse.common.none")}</option>
                    {(materials.data?.results ?? []).map((option) => (
                      <option key={option.id} value={option.id}>
                        {`${option.sku} — ${option.name}`}
                      </option>
                    ))}
                  </select>
                )}
              </WarehouseField>

              <WarehouseField
                label={t("warehouse.receiving.line.quantityReceived")}
                htmlFor={`receipt-line-quantity-${index}`}
                required
                style={{ flex: "1 1 140px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`receipt-line-quantity-${index}`}
                    type="text"
                    inputMode="decimal"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.quantity}
                    onChange={(event) =>
                      setLines((previous) =>
                        previous.map((item, i) =>
                          i === index ? { ...item, quantity: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </WarehouseField>

              {/* Рақами батч танҳо барои маводи батчдор маъно дорад. */}
              {material?.batch_tracked === true ? (
                <WarehouseField
                  label={t("warehouse.receiving.line.batchNumber")}
                  htmlFor={`receipt-line-batch-${index}`}
                  style={{ flex: "1 1 140px" }}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`receipt-line-batch-${index}`}
                      type="text"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.batchNumber}
                      onChange={(event) =>
                        setLines((previous) =>
                          previous.map((item, i) =>
                            i === index ? { ...item, batchNumber: event.target.value } : item
                          )
                        )
                      }
                    />
                  )}
                </WarehouseField>
              ) : null}

              {material?.expiry_tracked === true ? (
                <WarehouseField
                  label={t("warehouse.receiving.line.expiryDate")}
                  htmlFor={`receipt-line-expiry-${index}`}
                  style={{ flex: "1 1 150px" }}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`receipt-line-expiry-${index}`}
                      type="date"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.expiryDate}
                      onChange={(event) =>
                        setLines((previous) =>
                          previous.map((item, i) =>
                            i === index ? { ...item, expiryDate: event.target.value } : item
                          )
                        )
                      }
                    />
                  )}
                </WarehouseField>
              ) : null}

              <button
                type="button"
                className="bhw-focusable"
                onClick={() => setLines((previous) => previous.filter((_item, i) => i !== index))}
                disabled={lines.length === 1}
              >
                {t("warehouse.common.removeLine")}
              </button>
            </div>
          );
        })}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="bhw-focusable"
            onClick={() => setLines((previous) => [...previous, { ...EMPTY_LINE }])}
          >
            {t("warehouse.common.addLine")}
          </button>
        </div>

        {create.error !== null && create.error !== undefined ? (
          <WarehouseErrorState
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
            compact
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhw-focusable"
            disabled={create.loading || !canSubmit}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              background: warehouseColors.accent,
              color: "#fff",
              fontWeight: 600,
              border: `1px solid ${warehouseColors.accent}`,
              cursor: "pointer",
            }}
          >
            {create.loading ? t("warehouse.common.saving") : t("warehouse.common.create")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function WarehouseReceiptNewPage() {
  return (
    <WarehouseGuard code={WAREHOUSE_PERMISSIONS.receive}>
      <ReceiptNewContent />
    </WarehouseGuard>
  );
}
