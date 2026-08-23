"use client";

// Сохтани шартномаи лоиҳа (Phase 7.4).
//
// Ҳолати ҳуҷҷати нав ҲАМЕША `draft` ва рақами дохилӣ (`number`) аз СЕРВЕР
// меояд — ин ҷо ҳеҷ майдони «ҳолат» ва ҳеҷ майдони «рақами дохилӣ» нест.
// `original_value` ҳозир таҳрирпазир аст, вале пас аз тасдиқ маблағ танҳо бо
// `revise/` иваз мешавад.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CONTRACT_TYPES,
  type ContractType,
  type ProjectContractCreateBody,
  type ProjectContractLineNestedBody,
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
  financePayablesRoutes,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
} from "../../../../features/finance/payables";

interface LineDraft {
  key: string;
  cost_code: string;
  description: string;
  quantity: string;
  unit: string;
  unit_rate: string;
}

function emptyLine(index: number): LineDraft {
  return {
    key: `line-${index}`,
    cost_code: "",
    description: "",
    quantity: "",
    unit: "",
    unit_rate: "",
  };
}

function ContractCreateForm() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useFinanceError();

  const [project, setProject] = useState("");
  const [contractType, setContractType] = useState<ContractType>("subcontractor");
  const [counterpartySupplier, setCounterpartySupplier] = useState("");
  const [counterpartyName, setCounterpartyName] = useState("");
  const [contractNumber, setContractNumber] = useState("");
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState("TJS");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [originalValue, setOriginalValue] = useState("");
  const [retentionPercent, setRetentionPercent] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine(0)]);

  const create = useFinanceMutation(
    () => {
      const body: ProjectContractCreateBody = {
        project,
        contract_type: contractType,
        contract_number: contractNumber,
        title,
        currency,
        start_date: startDate,
        original_value: originalValue,
      };
      if (counterpartySupplier !== "") body.counterparty_supplier = counterpartySupplier;
      if (counterpartyName !== "") body.counterparty_name = counterpartyName;
      if (endDate !== "") body.end_date = endDate;
      if (retentionPercent !== "") body.retention_percent = retentionPercent;
      if (paymentTerms !== "") body.payment_terms = paymentTerms;

      const filled: ProjectContractLineNestedBody[] = lines
        .filter((line) => line.cost_code !== "" && line.unit_rate !== "")
        .map((line) => {
          const nested: ProjectContractLineNestedBody = {
            cost_code: line.cost_code,
            unit_rate: line.unit_rate,
          };
          if (line.description !== "") nested.description = line.description;
          if (line.quantity !== "") nested.quantity = line.quantity;
          if (line.unit !== "") nested.unit = line.unit;
          return nested;
        });
      if (filled.length > 0) body.lines = filled;

      return client.finance.contracts.create(body);
    },
    {
      onSuccess: (created) => {
        router.push(financePayablesRoutes.contract(created.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const canSubmit =
    project !== "" &&
    contractNumber !== "" &&
    title !== "" &&
    startDate !== "" &&
    originalValue !== "" &&
    (counterpartySupplier !== "" || counterpartyName !== "");

  const patchLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((previous) =>
      previous.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.contracts.createTitle")}
        subtitle={t("finance.contracts.createHint")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.contracts.title"), href: financePayablesRoutes.contracts },
          { label: t("finance.contracts.createTitle") },
        ]}
        backHref={financePayablesRoutes.contracts}
        backLabel={t("finance.contracts.title")}
      />

      <form
        className="stack"
        style={{ ...panelStyle, gap: 14 }}
        onSubmit={(event) => {
          event.preventDefault();
          void create.mutate();
        }}
      >
        <div className="bhf-grid-2">
          <FinanceField
            label={t("finance.common.field.project")}
            htmlFor="contract-project"
            error={fieldErrors.project}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-project"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={project}
                onChange={(event) => setProject(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.contractType")}
            htmlFor="contract-new-type"
            error={fieldErrors.contract_type}
          >
            {({ describedBy, invalid }) => (
              <select
                id="contract-new-type"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={contractType}
                onChange={(event) => setContractType(event.target.value as ContractType)}
              >
                {CONTRACT_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${FINANCE_NAMESPACES.contractType}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.supplier")}
            htmlFor="contract-supplier"
            hint={t("finance.contracts.counterpartyHint")}
            error={fieldErrors.counterparty_supplier}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-supplier"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={counterpartySupplier}
                onChange={(event) => setCounterpartySupplier(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.counterpartyName")}
            htmlFor="contract-counterparty-name"
            error={fieldErrors.counterparty_name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-counterparty-name"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={counterpartyName}
                onChange={(event) => setCounterpartyName(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.contractNumber")}
            htmlFor="contract-number"
            hint={t("finance.contracts.numbersHint")}
            error={fieldErrors.contract_number}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-number"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={contractNumber}
                onChange={(event) => setContractNumber(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.title")}
            htmlFor="contract-title"
            error={fieldErrors.title}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-title"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.startDate")}
            htmlFor="contract-start"
            error={fieldErrors.start_date}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-start"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.endDate")}
            htmlFor="contract-end"
            error={fieldErrors.end_date}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-end"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.originalValue")}
            htmlFor="contract-original-value"
            error={fieldErrors.original_value}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-original-value"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={originalValue}
                onChange={(event) => setOriginalValue(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.retentionPercent")}
            htmlFor="contract-retention"
            hint={t("finance.contracts.retentionHint")}
            error={fieldErrors.retention_percent}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-retention"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={retentionPercent}
                onChange={(event) => setRetentionPercent(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.common.field.currency")}
            htmlFor="contract-currency-new"
            error={fieldErrors.currency}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-currency-new"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              />
            )}
          </FinanceField>

          <FinanceField
            label={t("finance.contracts.paymentTerms")}
            htmlFor="contract-payment-terms"
            error={fieldErrors.payment_terms}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-payment-terms"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={paymentTerms}
                onChange={(event) => setPaymentTerms(event.target.value)}
              />
            )}
          </FinanceField>
        </div>

        <fieldset className="stack" style={{ gap: 12, border: 0, margin: 0, padding: 0 }}>
          <legend style={{ fontSize: 15, fontWeight: 700, padding: 0 }}>
            {t("finance.contractLines.title")}
          </legend>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("finance.contractLines.amountHint")}
          </p>

          {lines.map((line, index) => (
            <div key={line.key} className="bhf-grid-3">
              <FinanceField
                label={t("finance.common.field.costCode")}
                htmlFor={`contract-line-code-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`contract-line-code-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.cost_code}
                    onChange={(event) => patchLine(line.key, { cost_code: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.description")}
                htmlFor={`contract-line-desc-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`contract-line-desc-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.description}
                    onChange={(event) => patchLine(line.key, { description: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.quantity")}
                htmlFor={`contract-line-qty-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`contract-line-qty-${index}`}
                    inputMode="decimal"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.quantity}
                    onChange={(event) => patchLine(line.key, { quantity: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.unit")}
                htmlFor={`contract-line-unit-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`contract-line-unit-${index}`}
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.unit}
                    onChange={(event) => patchLine(line.key, { unit: event.target.value })}
                  />
                )}
              </FinanceField>
              <FinanceField
                label={t("finance.common.field.unitRate")}
                htmlFor={`contract-line-rate-${index}`}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id={`contract-line-rate-${index}`}
                    inputMode="decimal"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={line.unit_rate}
                    onChange={(event) => patchLine(line.key, { unit_rate: event.target.value })}
                  />
                )}
              </FinanceField>
              <div className="row" style={{ alignItems: "flex-end" }}>
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="ghost"
                  data-size="sm"
                  disabled={lines.length === 1}
                  onClick={() =>
                    setLines((previous) => previous.filter((item) => item.key !== line.key))
                  }
                >
                  <IconClose size={14} />

                  {t("finance.common.action.delete")}
                </button>
              </div>
            </div>
          ))}

          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              onClick={() => setLines((previous) => [...previous, emptyLine(previous.length)])}
            >
              <IconAdd size={16} />
              {t("finance.common.action.create")}
            </button>
          </div>
        </fieldset>

        {create.error !== null ? (
          <FinanceErrorState
            compact
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bh-btn"
            data-variant="primary"
            disabled={!canSubmit || create.loading}
          >
            {create.loading ? t("finance.common.saving") : t("finance.common.action.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function FinanceContractCreatePage() {
  return (
    <FinanceGuard code={FINANCE_PERMISSIONS.manageContract}>
      <ContractCreateForm />
    </FinanceGuard>
  );
}
