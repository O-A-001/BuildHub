"use client";

// RFQ-и нав: сатрҳо + даъвати таъминкунандагон (танҳо тасдиқшудаҳо).
//
// «Мавод» ва «Воҳид» picker-и каталоганд (пештар `<input>`-и UUID буданд —
// форма бе дастрасӣ ба DB пур намешуд). Таъминкунанда аллакай picker дошт.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@buildhub/auth";
import type { RfqCreateBody, RfqLineNestedBody } from "@buildhub/types/src/procurement";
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
  unitLabel,
  useProcurementError,
  useProcurementMaterialOptions,
  useProcurementMutation,
  useProcurementUnitOptions,
  useSupplierOptions,
} from "../../../../features/procurement";

interface LineDraft {
  key: number;
  material: string;
  quantity: string;
  unit: string;
}

let lineKeySeq = 0;
function newLine(): LineDraft {
  lineKeySeq += 1;
  return { key: lineKeySeq, material: "", quantity: "", unit: "" };
}

function RfqNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useProcurementError();
  const supplierOptions = useSupplierOptions();
  const materialOptions = useProcurementMaterialOptions();
  const unitOptions = useProcurementUnitOptions();

  const [responseDeadline, setResponseDeadline] = useState("");
  const [currency, setCurrency] = useState("");
  const [terms, setTerms] = useState("");
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);

  const create = useProcurementMutation(
    (body: RfqCreateBody) => client.procurement.rfqs.create(body),
    {
      onSuccess: (rfq) => {
        router.push(procurementRoutes.rfq(rfq.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);

  const patchLine = (key: number, patch: Partial<LineDraft>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  const materials = materialOptions.data?.results ?? [];
  const units = unitOptions.data?.results ?? [];

  const filledLines = lines.filter(
    (line) => line.material !== "" && line.quantity !== "" && line.unit !== ""
  );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nested: RfqLineNestedBody[] = filledLines.map((line) => ({
      material: line.material,
      quantity: line.quantity,
      unit: line.unit,
    }));
    const body: RfqCreateBody = { lines: nested, suppliers };
    if (responseDeadline !== "") body.response_deadline = responseDeadline;
    if (currency !== "") body.currency = currency;
    if (terms !== "") body.terms = terms;
    void create.mutate(body);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.rfq.createTitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.rfq.title"), href: procurementRoutes.rfqs },
          { label: t("procurement.rfq.createTitle") },
        ]}
        backHref={procurementRoutes.rfqs}
      />

      <form onSubmit={submit} className="stack" style={{ gap: 14 }}>
        <div className="bhp-grid-3">
          <ProcurementField
            label={t("procurement.rfq.field.responseDeadline")}
            htmlFor="rfq-deadline"
            error={fieldErrors.response_deadline}
          >
            {({ describedBy, invalid }) => (
              <input
                id="rfq-deadline"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={responseDeadline}
                onChange={(event) => setResponseDeadline(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.common.currency")}
            htmlFor="rfq-currency"
            error={fieldErrors.currency}
          >
            {({ describedBy, invalid }) => (
              <input
                id="rfq-currency"
                maxLength={3}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={currency}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.rfq.field.terms")}
            htmlFor="rfq-terms"
            error={fieldErrors.terms}
          >
            {({ describedBy, invalid }) => (
              <input
                id="rfq-terms"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={terms}
                onChange={(event) => setTerms(event.target.value)}
              />
            )}
          </ProcurementField>
        </div>

        <ProcurementField
          label={t("procurement.rfq.field.suppliers")}
          htmlFor="rfq-suppliers"
          error={fieldErrors.suppliers}
        >
          {({ describedBy, invalid }) =>
            supplierOptions.loading ? (
              <ProcurementLoadingState variant="inline" />
            ) : (
              <select
                id="rfq-suppliers"
                multiple
                size={6}
                style={{ ...controlStyle(invalid), height: "auto" }}
                aria-describedby={describedBy}
                value={suppliers}
                onChange={(event) =>
                  setSuppliers(
                    Array.from(event.target.selectedOptions).map((option) => option.value)
                  )
                }
              >
                {(supplierOptions.data?.results ?? []).map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.display_name === "" ? supplier.legal_name : supplier.display_name}
                  </option>
                ))}
              </select>
            )
          }
        </ProcurementField>

        <section className="stack" style={{ gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.common.lines")}</h2>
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
                  label={t("procurement.requests.line.material")}
                  htmlFor={`rfq-line-material-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) =>
                    materialOptions.loading ? (
                      <ProcurementLoadingState variant="inline" />
                    ) : (
                      <select
                        id={`rfq-line-material-${line.key}`}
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
                  label={t("procurement.requests.line.quantity")}
                  htmlFor={`rfq-line-quantity-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`rfq-line-quantity-${line.key}`}
                      inputMode="decimal"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.quantity}
                      onChange={(event) => patchLine(line.key, { quantity: event.target.value })}
                    />
                  )}
                </ProcurementField>
                <ProcurementField
                  label={t("procurement.requests.line.unit")}
                  htmlFor={`rfq-line-unit-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) =>
                    unitOptions.loading ? (
                      <ProcurementLoadingState variant="inline" />
                    ) : (
                      <select
                        id={`rfq-line-unit-${line.key}`}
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

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhp-focusable"
            disabled={
              create.loading || filledLines.length === 0 || suppliers.length === 0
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
          <Link href={procurementRoutes.rfqs} className="bhp-focusable">
            {t("procurement.common.cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function ProcurementRfqNewPage() {
  return (
    <ProcurementGuard code={PROCUREMENT_PERMISSIONS.manage}>
      <RfqNewContent />
    </ProcurementGuard>
  );
}
