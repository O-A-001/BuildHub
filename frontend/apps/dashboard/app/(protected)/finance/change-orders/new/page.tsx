"use client";

// `/finance/change-orders/new` — сохтани фармоиши тағйирот (Phase 7.8).
//
// *** ЧАРО `cost_impact` ДАР ФОРМА НЕСТ ***
// Он ҷамъи сатрҳост ва СЕРВЕР онро ҳисоб мекунад
// (`ChangeOrderCreateSerializer` онро аз клиент умуман қабул намекунад). Агар
// форма онро мефиристод, ду ҳақиқат пайдо мешуд: рақами дастнависи корбар ва
// ҷамъи воқеии сатрҳо.
//
// `reason` дар ҲАР СЕ қабат ҳатмист: шакл, service ва БАЗА — бинобар ин
// тугмаи «сохтан» бе он ғайрифаъол мемонад ва корбар 400-и серверро
// намебинад.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { CHANGE_TYPES } from "@buildhub/types/src/finance";
import type {
  ChangeOrderCreateBody,
  ChangeOrderLineNestedBody,
  ChangeType,
} from "@buildhub/types/src/finance";
import { IconAdd, IconClose } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  FinanceErrorState,
  FinanceField,
  FinanceGuard,
  FinancePageHeader,
  controlStyle,
  financeRoutes,
  moneyToMinor,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
} from "../../../../features/finance/insights";

interface LineDraft {
  cost_code: string;
  description: string;
  quantity: string;
  unit: string;
  unit_rate: string;
}

const EMPTY_LINE: LineDraft = {
  cost_code: "",
  description: "",
  quantity: "",
  unit: "",
  unit_rate: "",
};

function ChangeOrderCreateContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useFinanceError();

  const [project, setProject] = useState("");
  const [contract, setContract] = useState("");
  const [title, setTitle] = useState("");
  const [changeType, setChangeType] = useState<ChangeType>("scope_change");
  const [reason, setReason] = useState("");
  const [scheduleDays, setScheduleDays] = useState("0");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([EMPTY_LINE]);

  const create = useFinanceMutation(
    (body: ChangeOrderCreateBody) => client.finance.changeOrders.create(body),
    { onSuccess: (order) => router.push(financeRoutes.changeOrder(order.id)) }
  );

  const filledLines = lines.filter(
    (line) => line.cost_code.trim() !== "" || line.unit_rate.trim() !== ""
  );
  const linesValid = filledLines.every(
    (line) => line.cost_code.trim() !== "" && moneyToMinor(line.unit_rate.trim()) !== null
  );

  const scheduleValid = /^-?\d+$/.test(scheduleDays.trim());
  const canSubmit =
    project.trim() !== "" &&
    title.trim() !== "" &&
    reason.trim() !== "" &&
    scheduleValid &&
    linesValid &&
    !create.loading;

  const submit = useCallback(() => {
    const body: ChangeOrderCreateBody = {
      project: project.trim(),
      title: title.trim(),
      change_type: changeType,
      reason: reason.trim(),
      schedule_impact_days: Number.parseInt(scheduleDays.trim(), 10),
    };
    if (contract.trim() !== "") body.contract = contract.trim();
    if (effectiveDate !== "") body.effective_date = effectiveDate;

    if (filledLines.length > 0) {
      body.lines = filledLines.map((line): ChangeOrderLineNestedBody => {
        const nested: ChangeOrderLineNestedBody = {
          cost_code: line.cost_code.trim(),
          unit_rate: line.unit_rate.trim(),
        };
        if (line.description.trim() !== "") nested.description = line.description.trim();
        if (line.unit.trim() !== "") nested.unit = line.unit.trim();
        if (line.quantity.trim() !== "") nested.quantity = line.quantity.trim();
        return nested;
      });
    }

    void create.mutate(body);
  }, [
    changeType,
    contract,
    create,
    effectiveDate,
    filledLines,
    project,
    reason,
    scheduleDays,
    title,
  ]);

  const patchLine = (index: number, next: Partial<LineDraft>) =>
    setLines((current) =>
      current.map((line, position) => (position === index ? { ...line, ...next } : line))
    );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.changeOrders.createTitle")}
        subtitle={t("finance.changeOrders.subtitle")}
        backHref={financeRoutes.changeOrders}
        backLabel={t("finance.changeOrders.title")}
      />

      <section className="stack" style={{ gap: 12, ...panelStyle }}>
        <div className="bhfi-grid-3">
          <FinanceField
            label={t("finance.common.field.project")}
            htmlFor="co-project"
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="co-project"
                type="text"
                value={project}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => setProject(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.nav.contracts")}
            htmlFor="co-contract"
            hint={t("common.optional")}
          >
            {({ describedBy, invalid }) => (
              <input
                id="co-contract"
                type="text"
                value={contract}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => setContract(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField label={t("finance.common.field.title")} htmlFor="co-title" required>
            {({ describedBy, invalid }) => (
              <input
                id="co-title"
                type="text"
                value={title}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField label={t("finance.changeOrders.changeType")} htmlFor="co-type">
            {({ describedBy }) => (
              <select
                id="co-type"
                value={changeType}
                aria-describedby={describedBy}
                onChange={(event) => setChangeType(event.target.value as ChangeType)}
              >
                {CHANGE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`${FINANCE_NAMESPACES.changeType}.${type}`)}
                  </option>
                ))}
              </select>
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.changeOrders.scheduleImpact")}
            htmlFor="co-schedule"
            // Метавонад МАНФӢ бошад — тезонидани корҳо.
            error={scheduleValid ? undefined : t("finance.errors.validation_error")}
          >
            {({ describedBy, invalid }) => (
              <input
                id="co-schedule"
                type="text"
                inputMode="numeric"
                value={scheduleDays}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => setScheduleDays(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.changeOrders.effectiveDate")}
            htmlFor="co-effective"
            hint={t("finance.changeOrders.effectiveDateHint")}
          >
            {({ describedBy, invalid }) => (
              <input
                id="co-effective"
                type="date"
                value={effectiveDate}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => setEffectiveDate(event.target.value)}
              />
            )}
          </FinanceField>
        </div>

        <FinanceField
          label={t("finance.common.field.reason")}
          htmlFor="co-reason"
          hint={t("finance.common.reasonRequired")}
          required
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="co-reason"
              rows={3}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </FinanceField>
      </section>

      {/* --- сатрҳо --- */}
      <section className="stack" style={{ gap: 12, ...panelStyle }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 style={{ margin: 0 }}>{t("finance.changeOrderLines.title")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("finance.changeOrderLines.negativeRateHint")}
          </p>
        </div>

        {lines.map((line, index) => (
          <div key={index} className="stack" style={{ gap: 8 }}>
            <div className="bhfi-grid-3">
              <FinanceField
                label={t("finance.common.field.costCode")}
                htmlFor={`co-line-code-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`co-line-code-${index}`}
                    type="text"
                    value={line.cost_code}
                    aria-describedby={describedBy}
                    style={controlStyle(invalid)}
                    onChange={(event) => patchLine(index, { cost_code: event.target.value })}
                  />
                )}
              </FinanceField>

              <FinanceField
                label={t("finance.common.field.quantity")}
                htmlFor={`co-line-qty-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`co-line-qty-${index}`}
                    type="text"
                    inputMode="decimal"
                    value={line.quantity}
                    aria-describedby={describedBy}
                    style={controlStyle(invalid)}
                    onChange={(event) => patchLine(index, { quantity: event.target.value })}
                  />
                )}
              </FinanceField>

              <FinanceField
                label={t("finance.common.field.unitRate")}
                htmlFor={`co-line-rate-${index}`}
                error={
                  line.unit_rate.trim() !== "" && moneyToMinor(line.unit_rate.trim()) === null
                    ? t("finance.errors.validation_error")
                    : undefined
                }
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`co-line-rate-${index}`}
                    type="text"
                    inputMode="decimal"
                    value={line.unit_rate}
                    aria-describedby={describedBy}
                    style={controlStyle(invalid)}
                    onChange={(event) => patchLine(index, { unit_rate: event.target.value })}
                  />
                )}
              </FinanceField>

              <FinanceField
                label={t("finance.common.field.unit")}
                htmlFor={`co-line-unit-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`co-line-unit-${index}`}
                    type="text"
                    value={line.unit}
                    aria-describedby={describedBy}
                    style={controlStyle(invalid)}
                    onChange={(event) => patchLine(index, { unit: event.target.value })}
                  />
                )}
              </FinanceField>

              <FinanceField
                label={t("finance.common.field.description")}
                htmlFor={`co-line-desc-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`co-line-desc-${index}`}
                    type="text"
                    value={line.description}
                    aria-describedby={describedBy}
                    style={controlStyle(invalid)}
                    onChange={(event) => patchLine(index, { description: event.target.value })}
                  />
                )}
              </FinanceField>
            </div>

            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={lines.length <= 1}
              onClick={() => setLines((current) => current.filter((_line, i) => i !== index))}
            >
              <IconClose size={14} />
              {t("common.remove")}
            </button>
          </div>
        ))}

        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          onClick={() => setLines((current) => [...current, EMPTY_LINE])}
        >
          <IconAdd size={16} />
          {t("common.add")}
        </button>
      </section>

      {create.error !== null && create.error !== undefined ? (
        <FinanceErrorState
          variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
          message={errors.message(create.error)}
          requestId={errors.requestId(create.error)}
          requiredPermission={errors.requiredPermission(create.error)}
        />
      ) : null}

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="bh-btn" data-variant="primary" disabled={!canSubmit} onClick={submit}>
          {create.loading ? t("finance.common.saving") : t("finance.common.action.create")}
        </button>
        <Link className="bhfi-focusable" href={financeRoutes.changeOrders}>
          {t("common.cancel")}
        </Link>
      </div>
    </div>
  );
}

export default function FinanceChangeOrderCreatePage() {
  // Гейт бо иҷозати САХТТАР: сохтан `manage_change_order` мехоҳад, на `view`.
  return (
    <FinanceGuard code={FINANCE_PERMISSIONS.manageChangeOrder}>
      <ChangeOrderCreateContent />
    </FinanceGuard>
  );
}
