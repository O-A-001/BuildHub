"use client";

// Сиёсати супоридани ШИРКАТ — `/settings/handover` (`GET`/`PATCH
// /customers/handover-policy/`).
//
// *** ЧАРО ИН ЭКРАН ПАЙДО ШУД ***
// `PortalHandoverPolicy` аз рӯзи сохта шуданаш «қарори тиҷоратии ҳар ширкат»-ро
// эълон мекард, вале ҳеҷ роҳи маҳсулотии тағйир надошт — танҳо Django admin ё
// seed. Ширкате, ки модули WBS-и сохтмонро истифода намебарад, ҳеҷ гоҳ фоизи
// нашршуда надорад, ҳадди пешфарзи 100 ҳеҷ гоҳ иҷро намешавад ва ҳеҷ объект
// супорида намешавад — бе ҳеҷ роҳи ҳал дар интерфейс.
//
// *** ДУ ИҶОЗАТИ ҶУДО ***
// `customers.view` — хондан (фурӯшанда бояд бифаҳмад, ЧАРО объект супорида
// намешавад); `customers.manage_handover` — навиштан (ин ҳамон иҷозатест, ки
// калиди квартираро медиҳад). Гейти саҳифавӣ сахттар набояд бошад, вагарна
// корбари «танҳо хониш» сабабро намедид — ҳол он ки сервер онро медиҳад.
//
// *** ҲЕҶ ВАЛИДАТСИЯИ ТАКРОРӢ ***
// Ҳудуди 0..100 ва «моҳ >= 1» дар БАЗА ва дар serializer меистанд. Ин ҷо
// танҳо `min`/`max`-и HTML барои қулайӣ аст; матни хато ҳамеша аз СЕРВЕР
// меояд (`errors.fieldErrors`), то ду ҳақиқат пайдо нашавад.

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  HANDOVER_PAYMENT_POLICIES,
  WARRANTY_TYPES,
  type HandoverPaymentPolicy,
  type StaffHandoverPolicy,
  type StaffHandoverPolicyUpdateBody,
  type WarrantyType,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersErrorState,
  CustomersField,
  CustomersLoadingState,
  CustomersPageHeader,
  CustomersPanel,
  CustomersVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  useCustomersError,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
} from "./shared";
import { SaasFeatureLockedState, isFeatureLockedError } from "../saas/shared/feature-locked";

/** Ҳамаи майдонҳои таҳриршаванда дар ЯК сохт — як `PATCH`, як версия. */
interface PolicyDraft {
  payment_policy: HandoverPaymentPolicy;
  progress_threshold_percent: string;
  require_contract_documents: boolean;
  block_on_open_defects: boolean;
  auto_start_warranty: boolean;
  warranty_months: string;
  warranty_type: WarrantyType;
  warranty_terms: string;
}

/**
 * Рақамҳо ҳамчун МАТН нигоҳ дошта мешаванд.
 *
 * `<input type="number">` ҳангоми тоза кардани майдон сатри холӣ медиҳад;
 * табдили фаврӣ ба `number` онро ба `NaN` ё хомӯшона ба `0` мебурд — яъне
 * тоза кардани майдон ҳадро ба сифр мегузошт ва дарвозаро хомӯш мекард.
 */
function toDraft(row: StaffHandoverPolicy): PolicyDraft {
  return {
    payment_policy: row.payment_policy,
    progress_threshold_percent: String(row.progress_threshold_percent),
    require_contract_documents: row.require_contract_documents,
    block_on_open_defects: row.block_on_open_defects,
    auto_start_warranty: row.auto_start_warranty,
    warranty_months: String(row.warranty_months),
    warranty_type: row.warranty_type,
    warranty_terms: row.warranty_terms,
  };
}

function toBody(draft: PolicyDraft): StaffHandoverPolicyUpdateBody {
  return {
    payment_policy: draft.payment_policy,
    // `Number.parseInt` -> `NaN` барои сатри холӣ; сервер онро рад мекунад ва
    // матни хатои ӯ намоиш дода мешавад. Ин ҷо ҳеҷ «ислоҳи хомӯш» нест.
    progress_threshold_percent: Number.parseInt(draft.progress_threshold_percent, 10),
    require_contract_documents: draft.require_contract_documents,
    block_on_open_defects: draft.block_on_open_defects,
    auto_start_warranty: draft.auto_start_warranty,
    warranty_months: Number.parseInt(draft.warranty_months, 10),
    warranty_type: draft.warranty_type,
    warranty_terms: draft.warranty_terms,
  };
}

export function HandoverPolicyView() {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageHandover);

  const [draft, setDraft] = useState<PolicyDraft | null>(null);
  const [saved, setSaved] = useState(false);

  const policy = useCustomersQuery<StaffHandoverPolicy>(() =>
    client.customerPortal.staff.handoverPolicy.get()
  );

  // Draft-и маҳаллӣ танҳо аз ҶАВОБИ сервер сохта мешавад — ҳар навсозӣ
  // (аз ҷумла пас аз 409) онро аз нав мегузорад.
  useEffect(() => {
    if (policy.data !== null) setDraft(toDraft(policy.data));
  }, [policy.data]);

  const save = useCustomersMutation(
    (body: StaffHandoverPolicyUpdateBody) =>
      client.customerPortal.staff.handoverPolicy.update(
        policy.data?.id ?? "",
        body,
        policy.data?.row_version ?? 0
      ),
    {
      onSuccess: (row) => {
        setSaved(true);
        policy.setData(row);
      },
    }
  );

  if (policy.loading && policy.data === null) {
    return <CustomersLoadingState rows={4} />;
  }

  if (policy.error !== null) {
    if (isFeatureLockedError(policy.error)) {
      return <SaasFeatureLockedState requestId={errors.requestId(policy.error)} />;
    }
    return (
      <CustomersErrorState
        variant={errors.isForbidden(policy.error) ? "forbidden" : "error"}
        message={errors.message(policy.error)}
        requestId={errors.requestId(policy.error)}
        requiredPermission={errors.requiredPermission(policy.error)}
        onRetry={policy.reload}
      />
    );
  }

  if (draft === null) return <CustomersLoadingState rows={4} />;

  const fieldErrors = errors.fieldErrors(save.error);
  const pending = save.loading;

  const patch = (change: Partial<PolicyDraft>) => {
    setSaved(false);
    setDraft((previous) => (previous === null ? previous : { ...previous, ...change }));
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPageHeader
        title={ct("customers.handoverPolicy.title")}
        subtitle={ct("customers.handoverPolicy.subtitle")}
      />

      {canManage ? null : (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {ct("customers.handoverPolicy.readOnly")}
        </p>
      )}

      <form
        className="stack"
        style={{ gap: 16 }}
        onSubmit={(event) => {
          event.preventDefault();
          void save.mutate(toBody(draft));
        }}
      >
        <CustomersPanel title={ct("customers.handoverPolicy.gates")}>
          <CustomersField
            label={ct("customers.handoverPolicy.paymentPolicy")}
            htmlFor="handover-policy-payment"
            hint={ct("customers.handoverPolicy.paymentPolicyHint")}
            error={fieldErrors.payment_policy}
          >
            {({ describedBy, invalid }) => (
              <select
                id="handover-policy-payment"
                value={draft.payment_policy}
                disabled={!canManage || pending}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) =>
                  patch({ payment_policy: event.target.value as HandoverPaymentPolicy })
                }
              >
                {HANDOVER_PAYMENT_POLICIES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.handoverPaymentPolicy}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>

          <CustomersField
            label={ct("customers.handoverPolicy.threshold")}
            htmlFor="handover-policy-threshold"
            hint={ct("customers.handoverPolicy.thresholdHint")}
            error={fieldErrors.progress_threshold_percent}
          >
            {({ describedBy, invalid }) => (
              <input
                id="handover-policy-threshold"
                type="number"
                min={0}
                max={100}
                step={1}
                inputMode="numeric"
                value={draft.progress_threshold_percent}
                disabled={!canManage || pending}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) =>
                  patch({ progress_threshold_percent: event.target.value })
                }
              />
            )}
          </CustomersField>

          <label className="row" style={{ gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.require_contract_documents}
              disabled={!canManage || pending}
              style={checkboxStyle}
              onChange={(event) => patch({ require_contract_documents: event.target.checked })}
            />
            <span>{ct("customers.handoverPolicy.requireDocuments")}</span>
          </label>

          <div className="stack" style={{ gap: 4 }}>
            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={draft.block_on_open_defects}
                disabled={!canManage || pending}
                style={checkboxStyle}
                onChange={(event) => patch({ block_on_open_defects: event.target.checked })}
              />
              <span>{ct("customers.handoverPolicy.blockOnDefects")}</span>
            </label>
            <span className="muted" style={{ fontSize: 12 }}>
              {ct("customers.handoverPolicy.blockOnDefectsHint")}
            </span>
          </div>
        </CustomersPanel>

        <CustomersPanel title={ct("customers.handoverPolicy.warranty")}>
          <label className="row" style={{ gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.auto_start_warranty}
              disabled={!canManage || pending}
              style={checkboxStyle}
              onChange={(event) => patch({ auto_start_warranty: event.target.checked })}
            />
            <span>{ct("customers.handoverPolicy.autoStartWarranty")}</span>
          </label>

          <CustomersField
            label={ct("customers.handoverPolicy.warrantyMonths")}
            htmlFor="handover-policy-months"
            hint={ct("customers.handoverPolicy.warrantyMonthsHint")}
            error={fieldErrors.warranty_months}
          >
            {({ describedBy, invalid }) => (
              <input
                id="handover-policy-months"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={draft.warranty_months}
                disabled={!canManage || pending}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => patch({ warranty_months: event.target.value })}
              />
            )}
          </CustomersField>

          <CustomersField
            label={ct("customers.handoverPolicy.warrantyType")}
            htmlFor="handover-policy-warranty-type"
            error={fieldErrors.warranty_type}
          >
            {({ describedBy, invalid }) => (
              <select
                id="handover-policy-warranty-type"
                value={draft.warranty_type}
                disabled={!canManage || pending}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) =>
                  patch({ warranty_type: event.target.value as WarrantyType })
                }
              >
                {WARRANTY_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.warrantyType}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>

          <CustomersField
            label={ct("customers.handoverPolicy.warrantyTerms")}
            htmlFor="handover-policy-terms"
            hint={ct("customers.handoverPolicy.warrantyTermsHint")}
            error={fieldErrors.warranty_terms}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="handover-policy-terms"
                rows={4}
                value={draft.warranty_terms}
                disabled={!canManage || pending}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => patch({ warranty_terms: event.target.value })}
              />
            )}
          </CustomersField>
        </CustomersPanel>

        <div className="row" style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={!canManage || pending}>
            {pending
              ? ct("customers.handoverPolicy.saving")
              : ct("customers.handoverPolicy.save")}
          </button>

          {saved && !pending ? (
            <span role="status" style={{ fontSize: 13 }}>
              {ct("customers.handoverPolicy.saved")}
            </span>
          ) : null}

          {/*
            409 диалоги ХУДАШ дорад; ҳар хатои дигар (400 бо майдонҳо, 403,
            422) ин ҷо як маротиба навишта мешавад — матни майдонҳо аллакай
            дар худи майдонҳо аст.
          */}
          {save.error !== null && !errors.isStale(save.error) ? (
            <span role="alert" style={{ fontSize: 13, fontWeight: 600 }}>
              {errors.message(save.error)}
            </span>
          ) : null}
        </div>
      </form>

      <CustomersVersionConflictDialog
        error={save.error}
        onReload={() => {
          save.reset();
          policy.reload();
        }}
        onDismiss={save.reset}
      />
    </div>
  );
}
