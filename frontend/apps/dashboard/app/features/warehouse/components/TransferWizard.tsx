"use client";

// Wizard-и интиқоли байнианборӣ (Phase 6.4).
//
// ДУ ҚАДАМ: (1) анбори манбаъ ва таъинот, (2) сатрҳо (мавод, миқдор, воҳид).
// `POST /warehouse/transfers/` ҷуфти атомии transfer_out + transfer_in месозад
// ва ҲАРДУро бармегардонад — пас аз муваффақият истинод ба ҳарду ҳуҷҷат
// нишон дода мешавад.
//
// Хатои 422 (`stock_insufficient`, `stock_transfer_invalid`) graceful render
// мешавад — корбар маълумотро тағйир медиҳад, на «такрор» пахш мекунад.

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { IconCheck, IconSuccess } from "@buildhub/ui";
import type { StockMovement, StockMovementLineWriteBody } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WarehouseErrorState,
  WarehouseField,
  controlStyle,
  useWarehouseError,
  panelStyle,
  useWarehouseMutation,
  warehouseColors,
} from "../shared";
import { useMaterialOptions, useUnits, useWarehouseOptions } from "../hooks";
import { NON_FIELD_KEY } from "../shared/errors";
import { formatQuantity, shortId, warehouseRoutes } from "../constants";

/** Сатри дар ҳоли таҳрир — ҳамаи қиматҳо сатранд, то воридот озод бошад. */
interface DraftLine {
  material: string;
  quantity: string;
  unit: string;
}

const EMPTY_LINE: DraftLine = { material: "", quantity: "", unit: "" };

function lineComplete(line: DraftLine): boolean {
  return line.material !== "" && line.unit !== "" && /^\d+(\.\d+)?$/.test(line.quantity.trim());
}

export interface TransferWizardProps {
  /** Пас аз сохтани интиқол (масалан барои навсозии рӯйхат). */
  onCreated?: (movements: StockMovement[]) => void;
}

export function TransferWizard({ onCreated }: TransferWizardProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useWarehouseError();

  const warehouses = useWarehouseOptions();
  const materials = useMaterialOptions();
  const units = useUnits();

  const [step, setStep] = useState<1 | 2>(1);
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ ...EMPTY_LINE }]);
  const [created, setCreated] = useState<StockMovement[] | null>(null);

  const create = useWarehouseMutation(
    (body: {
      source_warehouse: string;
      destination_warehouse: string;
      lines: StockMovementLineWriteBody[];
    }) => client.warehouse.transfers.create(body),
    {
      onSuccess: (movements) => {
        setCreated(movements);
        onCreated?.(movements);
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);

  const warehouseOptions = warehouses.data?.results ?? [];
  const materialOptions = materials.data?.results ?? [];
  const unitOptions = units.data?.results ?? [];

  const stepOneValid = source !== "" && destination !== "" && source !== destination;
  const readyLines = useMemo(() => lines.filter(lineComplete), [lines]);

  const submit = () => {
    void create.mutate({
      source_warehouse: source,
      destination_warehouse: destination,
      lines: readyLines.map((line) => ({
        material: line.material,
        quantity: line.quantity.trim(),
        unit: line.unit,
      })),
    });
  };

  if (created !== null) {
    // Ҷавоб ҳарду ҳуҷҷатро дорад — истинод ба ҳар кадом.
    return (
      <section
        aria-label={t("warehouse.stock.transferTitle")}
        className="stack"
        style={{ ...panelStyle, gap: 10 }}
      >
        <p
          style={{ margin: 0, fontWeight: 600, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}
        >
          <IconSuccess size={18} style={{ color: warehouseColors.positive }} />
          <span>{t("warehouse.stock.transferTitle")}</span>
        </p>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {created.map((movement) => (
            <li key={movement.id}>
              <Link href={warehouseRoutes.transfer(movement.id)} className="bhw-focusable">
                {t(`warehouse.movementType.${movement.movement_type}`)} —{" "}
                {movement.number === "" ? shortId(movement.id) : movement.number}
              </Link>
            </li>
          ))}
        </ul>
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="bhw-focusable"
            onClick={() => {
              setCreated(null);
              setStep(1);
              setSource("");
              setDestination("");
              setLines([{ ...EMPTY_LINE }]);
              create.reset();
            }}
          >
            {t("warehouse.stock.transfer.create")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={t("warehouse.stock.transferTitle")}
      className="stack"
      style={{ ...panelStyle, gap: 14 }}
    >
      {/* Индикатори қадам — матн, на танҳо ранг; плейтҳо ороишианд. */}
      <ol className="bhw-steps" aria-hidden="true">
        <li className="bhw-step" aria-current={step === 1 ? "step" : undefined} data-done={step > 1 ? "true" : undefined}>
          {step > 1 ? <IconCheck size={14} /> : null}
          <span>{t("warehouse.stock.transfer.source")}</span>
        </li>
        <li className="bhw-step" aria-current={step === 2 ? "step" : undefined}>
          <span>{t("warehouse.common.lines")}</span>
        </li>
      </ol>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {`${t("warehouse.common.page")} ${step} ${t("warehouse.common.of")} 2`}
      </p>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("warehouse.stock.transfer.atomicHint")}
      </p>

      {step === 1 ? (
        <div className="stack" style={{ gap: 12 }}>
          <WarehouseField
            label={t("warehouse.stock.transfer.source")}
            htmlFor="transfer-source"
            required
            error={fieldErrors.source_warehouse}
          >
            {({ describedBy, invalid }) => (
              <select
                id="transfer-source"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={source}
                onChange={(event) => setSource(event.target.value)}
              >
                <option value="">{t("warehouse.common.none")}</option>
                {warehouseOptions.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {`${warehouse.code} — ${warehouse.name}`}
                  </option>
                ))}
              </select>
            )}
          </WarehouseField>

          <WarehouseField
            label={t("warehouse.stock.transfer.destination")}
            htmlFor="transfer-destination"
            required
            error={fieldErrors.destination_warehouse}
          >
            {({ describedBy, invalid }) => (
              <select
                id="transfer-destination"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
              >
                <option value="">{t("warehouse.common.none")}</option>
                {warehouseOptions
                  .filter((warehouse) => warehouse.id !== source)
                  .map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {`${warehouse.code} — ${warehouse.name}`}
                    </option>
                  ))}
              </select>
            )}
          </WarehouseField>

          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="bh-btn bhw-focusable"
              disabled={!stepOneValid}
              data-variant="primary"
              onClick={() => setStep(2)}
            >
              {t("warehouse.common.next")}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{t("warehouse.common.lines")}</p>

          {lines.map((line, index) => (
            <div
              key={index}
              className="row"
              style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}
            >
              <WarehouseField
                label={t("warehouse.common.material")}
                htmlFor={`transfer-line-material-${index}`}
                required
                style={{ flex: "2 1 220px" }}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id={`transfer-line-material-${index}`}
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
                    {materialOptions.map((material) => (
                      <option key={material.id} value={material.id}>
                        {`${material.sku} — ${material.name}`}
                      </option>
                    ))}
                  </select>
                )}
              </WarehouseField>

              <WarehouseField
                label={t("warehouse.common.quantity")}
                htmlFor={`transfer-line-quantity-${index}`}
                required
                style={{ flex: "1 1 120px" }}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`transfer-line-quantity-${index}`}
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

              <WarehouseField
                label={t("warehouse.common.unit")}
                htmlFor={`transfer-line-unit-${index}`}
                required
                style={{ flex: "1 1 140px" }}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id={`transfer-line-unit-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.unit}
                    onChange={(event) =>
                      setLines((previous) =>
                        previous.map((item, i) =>
                          i === index ? { ...item, unit: event.target.value } : item
                        )
                      )
                    }
                  >
                    <option value="">{t("warehouse.common.none")}</option>
                    {unitOptions.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {`${unit.code} — ${unit.name}`}
                      </option>
                    ))}
                  </select>
                )}
              </WarehouseField>

              <button
                type="button"
                className="bhw-focusable"
                onClick={() => setLines((previous) => previous.filter((_item, i) => i !== index))}
                disabled={lines.length === 1}
              >
                {t("warehouse.common.removeLine")}
              </button>
            </div>
          ))}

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
            <button type="button" className="bhw-focusable" onClick={() => setStep(1)}>
              {t("warehouse.common.previous")}
            </button>
            <button
              type="button"
              className="bh-btn bhw-focusable"
              disabled={create.loading || readyLines.length === 0}
              data-variant="primary"
              onClick={submit}
            >
              {create.loading
                ? t("warehouse.common.saving")
                : t("warehouse.stock.transfer.create")}
            </button>
          </div>

          {/* Ҷамъи сатрҳои тайёр — танҳо шумориши сатрҳо, на ҷамъи миқдор. */}
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {`${t("warehouse.common.lines")}: ${readyLines.length}`}
            {readyLines.length > 0
              ? ` (${readyLines.map((line) => formatQuantity(line.quantity)).join(", ")})`
              : ""}
          </p>
        </div>
      )}
    </section>
  );
}

export default TransferWizard;
