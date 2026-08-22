"use client";

// Фармоиши нави харид (draft) — сохтани МУСТАҚИМ, бе гузаштан аз RFQ.
//
// *** ЧАРО ИН САҲИФА ЛОЗИМ АСТ ***
// Пештар ягона роҳи сохтани PO award-и RFQ буд: барои хариди фаврӣ (масалан
// як мошин семент) корбар маҷбур мешуд RFQ созад, таъминкунанда даъват кунад,
// нархнома ворид кунад ва баъд award кунад. `purchaseOrders.create` дар
// api-client аллакай буд, вале ҳеҷ даъваткунанда надошт.
//
// ЧАМЪҲО ФИРИСТОДА НАМЕШАВАНД: `subtotal`/`tax_amount`/`total_amount`-ро
// сервер мешуморад — қимати дастӣ 422 (`purchase_order_total_mismatch`)
// мегирад. Форма фақат сатр ва нархи воҳидро мефиристад.
//
// Ҳамаи истинодҳо ба объектҳо picker-анд (таъминкунанда, анбор, мавод,
// воҳид) — ҳеҷ ҷо UUID-и дастӣ талаб намешавад.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  PurchaseOrderCreateBody,
  PurchaseOrderLineNestedBody,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  NON_FIELD_KEY,
  PROCUREMENT_PERMISSIONS,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  controlStyle,
  materialLabel,
  procurementColors,
  procurementRoutes,
  supplierLabel,
  unitLabel,
  useProcurementError,
  useProcurementMaterialOptions,
  useProcurementMutation,
  useProcurementUnitOptions,
  useProcurementWarehouseOptions,
  useSupplierOptions,
  warehouseLabel,
} from "../../../../features/procurement";

/** Сатри дар ҳоли таҳрир — ҳамаи қиматҳо сатранд, то воридот озод бошад. */
interface LineDraft {
  key: number;
  material: string;
  quantity: string;
  unit: string;
  unit_price: string;
  discount_percent: string;
}

let lineKeySeq = 0;
function newLine(): LineDraft {
  lineKeySeq += 1;
  return { key: lineKeySeq, material: "", quantity: "", unit: "", unit_price: "", discount_percent: "" };
}

/** Сатр танҳо вақте фиристода мешавад, ки ҳар чор майдони ҳатмӣ пур бошад. */
function lineComplete(line: LineDraft): boolean {
  return (
    line.material !== "" &&
    line.unit !== "" &&
    /^\d+(\.\d+)?$/.test(line.quantity.trim()) &&
    /^\d+(\.\d+)?$/.test(line.unit_price.trim())
  );
}

function OrderNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useProcurementError();

  const supplierOptions = useSupplierOptions();
  const warehouseOptions = useProcurementWarehouseOptions();
  const materialOptions = useProcurementMaterialOptions();
  const unitOptions = useProcurementUnitOptions();

  const [supplier, setSupplier] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [currency, setCurrency] = useState("");
  const [taxPercent, setTaxPercent] = useState("");
  const [deliveryTerms, setDeliveryTerms] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);

  const create = useProcurementMutation(
    (body: PurchaseOrderCreateBody) => client.procurement.purchaseOrders.create(body),
    {
      onSuccess: (order) => {
        router.push(procurementRoutes.order(order.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);

  const patchLine = (key: number, patch: Partial<LineDraft>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  const suppliers = supplierOptions.data?.results ?? [];
  const warehouses = warehouseOptions.data?.results ?? [];
  const materials = materialOptions.data?.results ?? [];
  const units = unitOptions.data?.results ?? [];

  const filledLines = lines.filter(lineComplete);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nested: PurchaseOrderLineNestedBody[] = filledLines.map((line) => {
      const body: PurchaseOrderLineNestedBody = {
        material: line.material,
        quantity: line.quantity.trim(),
        unit: line.unit,
        unit_price: line.unit_price.trim(),
      };
      if (line.discount_percent !== "") body.discount_percent = line.discount_percent.trim();
      return body;
    });
    const body: PurchaseOrderCreateBody = { supplier, warehouse, lines: nested };
    if (currency !== "") body.currency = currency;
    if (taxPercent !== "") body.tax_percent = taxPercent;
    if (deliveryTerms !== "") body.delivery_terms = deliveryTerms;
    if (paymentTerms !== "") body.payment_terms = paymentTerms;
    void create.mutate(body);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.orders.createTitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.orders.title"), href: procurementRoutes.orders },
          { label: t("procurement.orders.createTitle") },
        ]}
        backHref={procurementRoutes.orders}
      />

      <form onSubmit={submit} className="stack" style={{ gap: 14 }}>
        <div className="bhp-grid-3">
          <ProcurementField
            label={t("procurement.orders.field.supplier")}
            htmlFor="order-supplier"
            required
            error={fieldErrors.supplier}
          >
            {({ describedBy, invalid }) =>
              supplierOptions.loading ? (
                <ProcurementLoadingState variant="inline" />
              ) : (
                <select
                  id="order-supplier"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={supplier}
                  onChange={(event) => setSupplier(event.target.value)}
                >
                  <option value="">{t("procurement.common.none")}</option>
                  {suppliers.map((row) => (
                    <option key={row.id} value={row.id}>
                      {supplierLabel(row)}
                    </option>
                  ))}
                </select>
              )
            }
          </ProcurementField>

          <ProcurementField
            label={t("procurement.orders.field.warehouse")}
            htmlFor="order-warehouse"
            required
            error={fieldErrors.warehouse}
          >
            {({ describedBy, invalid }) =>
              warehouseOptions.loading ? (
                <ProcurementLoadingState variant="inline" />
              ) : (
                <select
                  id="order-warehouse"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={warehouse}
                  onChange={(event) => setWarehouse(event.target.value)}
                >
                  <option value="">{t("procurement.common.none")}</option>
                  {warehouses.map((row) => (
                    <option key={row.id} value={row.id}>
                      {warehouseLabel(row)}
                    </option>
                  ))}
                </select>
              )
            }
          </ProcurementField>

          <ProcurementField
            label={t("procurement.common.currency")}
            htmlFor="order-currency"
            error={fieldErrors.currency}
          >
            {({ describedBy, invalid }) => (
              <input
                id="order-currency"
                maxLength={3}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={currency}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.orders.field.taxPercent")}
            htmlFor="order-tax-percent"
            error={fieldErrors.tax_percent}
          >
            {({ describedBy, invalid }) => (
              <input
                id="order-tax-percent"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={taxPercent}
                onChange={(event) => setTaxPercent(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.orders.field.deliveryTerms")}
            htmlFor="order-delivery-terms"
            error={fieldErrors.delivery_terms}
          >
            {({ describedBy, invalid }) => (
              <input
                id="order-delivery-terms"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={deliveryTerms}
                onChange={(event) => setDeliveryTerms(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.orders.field.paymentTerms")}
            htmlFor="order-payment-terms"
            error={fieldErrors.payment_terms}
          >
            {({ describedBy, invalid }) => (
              <input
                id="order-payment-terms"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={paymentTerms}
                onChange={(event) => setPaymentTerms(event.target.value)}
              />
            )}
          </ProcurementField>
        </div>

        <section className="stack" style={{ gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.common.lines")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("procurement.common.serverTotalsHint")}
          </p>

          {lines.map((line, index) => (
            <fieldset
              key={line.key}
              className="stack"
              style={{
                gap: 10,
                border: `1px solid ${procurementColors.border}`,
                borderRadius: 10,
                padding: 12,
                margin: 0,
              }}
            >
              <legend style={{ fontSize: 13, fontWeight: 600 }}>
                {`${t("procurement.common.lines")} ${index + 1}`}
              </legend>
              <div className="bhp-grid-3">
                <ProcurementField
                  label={t("procurement.orders.line.material")}
                  htmlFor={`order-line-material-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) =>
                    materialOptions.loading ? (
                      <ProcurementLoadingState variant="inline" />
                    ) : (
                      <select
                        id={`order-line-material-${line.key}`}
                        style={controlStyle(invalid)}
                        aria-describedby={describedBy}
                        value={line.material}
                        onChange={(event) => patchLine(line.key, { material: event.target.value })}
                      >
                        <option value="">{t("procurement.common.none")}</option>
                        {materials.map((material) => (
                          <option key={material.id} value={material.id}>
                            {materialLabel(material)}
                          </option>
                        ))}
                      </select>
                    )
                  }
                </ProcurementField>

                <ProcurementField
                  label={t("procurement.orders.line.quantity")}
                  htmlFor={`order-line-quantity-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`order-line-quantity-${line.key}`}
                      inputMode="decimal"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.quantity}
                      onChange={(event) => patchLine(line.key, { quantity: event.target.value })}
                    />
                  )}
                </ProcurementField>

                <ProcurementField
                  label={t("procurement.orders.line.unit")}
                  htmlFor={`order-line-unit-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) =>
                    unitOptions.loading ? (
                      <ProcurementLoadingState variant="inline" />
                    ) : (
                      <select
                        id={`order-line-unit-${line.key}`}
                        style={controlStyle(invalid)}
                        aria-describedby={describedBy}
                        value={line.unit}
                        onChange={(event) => patchLine(line.key, { unit: event.target.value })}
                      >
                        <option value="">{t("procurement.common.none")}</option>
                        {units.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unitLabel(unit)}
                          </option>
                        ))}
                      </select>
                    )
                  }
                </ProcurementField>

                <ProcurementField
                  label={t("procurement.orders.line.unitPrice")}
                  htmlFor={`order-line-price-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`order-line-price-${line.key}`}
                      inputMode="decimal"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.unit_price}
                      onChange={(event) => patchLine(line.key, { unit_price: event.target.value })}
                    />
                  )}
                </ProcurementField>

                <ProcurementField
                  label={t("procurement.orders.line.discountPercent")}
                  htmlFor={`order-line-discount-${line.key}`}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`order-line-discount-${line.key}`}
                      inputMode="decimal"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.discount_percent}
                      onChange={(event) =>
                        patchLine(line.key, { discount_percent: event.target.value })
                      }
                    />
                  )}
                </ProcurementField>
              </div>

              {lines.length > 1 ? (
                <div className="row">
                  <button
                    type="button"
                    className="bhp-focusable"
                    onClick={() =>
                      setLines((current) => current.filter((item) => item.key !== line.key))
                    }
                    style={{ color: procurementColors.danger }}
                  >
                    {t("procurement.common.removeLine")}
                  </button>
                </div>
              ) : null}
            </fieldset>
          ))}

          <div className="row">
            <button
              type="button"
              className="bhp-focusable"
              onClick={() => setLines((current) => [...current, newLine()])}
            >
              {t("procurement.common.addLine")}
            </button>
          </div>
        </section>

        {create.error !== null &&
        create.error !== undefined &&
        Object.keys(fieldErrors).length === 0 ? (
          <ProcurementErrorState
            compact
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}
        {fieldErrors[NON_FIELD_KEY] ? (
          <p role="alert" style={{ margin: 0, color: procurementColors.danger }}>
            {fieldErrors[NON_FIELD_KEY]}
          </p>
        ) : null}
        {fieldErrors.lines ? (
          <p role="alert" style={{ margin: 0, color: procurementColors.danger }}>
            {fieldErrors.lines}
          </p>
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhp-focusable"
            disabled={
              create.loading || supplier === "" || warehouse === "" || filledLines.length === 0
            }
            style={{
              background: procurementColors.accent,
              borderColor: procurementColors.accent,
              color: "#fff",
              fontWeight: 600,
            }}
          >
            {create.loading ? t("procurement.common.saving") : t("procurement.common.create")}
          </button>
          <Link href={procurementRoutes.orders} className="bhp-focusable">
            {t("procurement.common.cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function ProcurementOrderNewPage() {
  return (
    <ProcurementGuard code={PROCUREMENT_PERMISSIONS.manage}>
      <OrderNewContent />
    </ProcurementGuard>
  );
}
