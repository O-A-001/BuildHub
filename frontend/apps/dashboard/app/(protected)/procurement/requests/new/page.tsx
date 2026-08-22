"use client";

// Дархости нави харид бо сатрҳои nested. Рақам, ҳолат ва ҷамъро сервер
// медиҳад — форма ҳеҷ ҷамъе ҳисоб намекунад.
//
// «Мавод» ва «Воҳид» picker-и воқеии каталоганд: корбар НОМ (SKU — ном)-ро
// мебинад, дар `value` ID меравад. Пештар ин ду майдон `<input>`-и матнӣ
// буданд ва аз корбар UUID-и хом талаб мекарданд — яъне форма бе дастрасӣ ба
// DB пур намешуд. Санҷиши ҳақиқӣ ҳамон тавр дар сервер мемонад.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@buildhub/auth";
import {
  REQUIREMENT_PRIORITIES,
  type PurchaseRequestCreateBody,
  type PurchaseRequestLineNestedBody,
  type RequirementPriority,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  NON_FIELD_KEY,
  PROCUREMENT_NAMESPACES,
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
} from "../../../../features/procurement";

interface LineDraft {
  key: number;
  material: string;
  quantity: string;
  unit: string;
  estimated_price: string;
  note: string;
}

let lineKeySeq = 0;
function newLine(): LineDraft {
  lineKeySeq += 1;
  return { key: lineKeySeq, material: "", quantity: "", unit: "", estimated_price: "", note: "" };
}

function RequestNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useProcurementError();
  const materialOptions = useProcurementMaterialOptions();
  const unitOptions = useProcurementUnitOptions();

  const [requiredDate, setRequiredDate] = useState("");
  const [priority, setPriority] = useState<RequirementPriority>("normal");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);

  const create = useProcurementMutation(
    (body: PurchaseRequestCreateBody) => client.procurement.purchaseRequests.create(body),
    {
      onSuccess: (request) => {
        router.push(procurementRoutes.request(request.id));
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
    const nested: PurchaseRequestLineNestedBody[] = filledLines.map((line) => {
      const body: PurchaseRequestLineNestedBody = {
        material: line.material,
        quantity: line.quantity,
        unit: line.unit,
      };
      if (line.estimated_price !== "") body.estimated_price = line.estimated_price;
      if (line.note !== "") body.note = line.note;
      return body;
    });
    void create.mutate({ required_date: requiredDate, priority, lines: nested });
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.requests.createTitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.requests.title"), href: procurementRoutes.requests },
          { label: t("procurement.requests.createTitle") },
        ]}
        backHref={procurementRoutes.requests}
      />

      <form onSubmit={submit} className="stack" style={{ gap: 14 }}>
        <div className="bhp-grid-3">
          <ProcurementField
            label={t("procurement.requests.field.requiredDate")}
            htmlFor="request-required-date"
            required
            error={fieldErrors.required_date}
          >
            {({ describedBy, invalid }) => (
              <input
                id="request-required-date"
                type="date"
                required
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={requiredDate}
                onChange={(event) => setRequiredDate(event.target.value)}
              />
            )}
          </ProcurementField>

          <ProcurementField
            label={t("procurement.requests.field.priority")}
            htmlFor="request-priority"
            error={fieldErrors.priority}
          >
            {({ describedBy, invalid }) => (
              <select
                id="request-priority"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={priority}
                onChange={(event) => setPriority(event.target.value as RequirementPriority)}
              >
                {REQUIREMENT_PRIORITIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${PROCUREMENT_NAMESPACES.priority}.${code}`)}
                  </option>
                ))}
              </select>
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
                  label={t("procurement.requests.line.material")}
                  htmlFor={`line-material-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) =>
                    materialOptions.loading ? (
                      <ProcurementLoadingState variant="inline" />
                    ) : (
                      <select
                        id={`line-material-${line.key}`}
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
                  htmlFor={`line-quantity-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`line-quantity-${line.key}`}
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
                  htmlFor={`line-unit-${line.key}`}
                  required
                >
                  {({ describedBy, invalid }) =>
                    unitOptions.loading ? (
                      <ProcurementLoadingState variant="inline" />
                    ) : (
                      <select
                        id={`line-unit-${line.key}`}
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
                  label={t("procurement.requests.line.estimatedPrice")}
                  htmlFor={`line-price-${line.key}`}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`line-price-${line.key}`}
                      inputMode="decimal"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.estimated_price}
                      onChange={(event) =>
                        patchLine(line.key, { estimated_price: event.target.value })
                      }
                    />
                  )}
                </ProcurementField>

                <ProcurementField
                  label={t("procurement.requests.line.note")}
                  htmlFor={`line-note-${line.key}`}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`line-note-${line.key}`}
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={line.note}
                      onChange={(event) => patchLine(line.key, { note: event.target.value })}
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
            disabled={create.loading || requiredDate === "" || filledLines.length === 0}
            style={{
              background: procurementColors.accent,
              borderColor: procurementColors.accent,
              color: "#fff",
              fontWeight: 600,
            }}
          >
            {create.loading ? t("procurement.common.saving") : t("procurement.common.create")}
          </button>
          <Link href={procurementRoutes.requests} className="bhp-focusable">
            {t("procurement.common.cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function ProcurementRequestNewPage() {
  return (
    <ProcurementGuard code={PROCUREMENT_PERMISSIONS.request}>
      <RequestNewContent />
    </ProcurementGuard>
  );
}
