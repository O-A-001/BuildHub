"use client";

// Муҳаррири ПЛАН — ҳамон компонент барои `/plans/new` ва `/plans/{id}`.
//
// *** ЧАРО ЯК КОМПОНЕНТ БАРОИ ДУ САҲИФА ***
// Форма ҳамон 13 майдонро дорад ва фарқи воқеӣ ду сатр аст: оё `code`
// таҳриршаванда аст ва оё `create` ё `update` даъват мешавад. Ду нусхаи
// форма маънои ду ҷои эълони «холӣ = бемаҳдудият» дошт — ва маҳз он қоида
// нархномаро вайрон мекунад, агар дар як ҷо фаромӯш шавад.
//
// *** ЧАРО РӮЙХАТИ ИМКОНИЯТ/ҲУДУД АЗ `@buildhub/types` МЕОЯД ***
// `FEATURE_CODES`/`LIMIT_CODES` ойинаи реестри КОДи backend мебошанд
// (`feature_registry.py`/`limit_registry.py`) ва тести қарордоди домени
// `saas` онҳоро сатр ба сатр месанҷад. Дархости иловагӣ ба
// `GET /api/v1/plans/features/` ду мушкил меовард: (1) он берун аз решаи
// `/platform/` аст ва консол ҳеҷ `client.saas.*`-ро даъват намекунад —
// `isolation.test.ts` инро манъ мекунад; (2) он дархости дуюми ҳар кушоиши
// форма буд, дар ҳоле ки рӯйхат СОБИТ аст ва бо код меояд. Номи ҳар код
// бошад аз калидҳои `saas.features.<code>.name`/`saas.limits.<code>.name`
// хонда мешавад — маҳз ҳамон `name_key`-и реестр.
//
// *** ЧАРО «БЕМАҲДУДИЯТ» `null` МЕФИРИСТАД, НА `0` ***
// `services_entitlements.get_limit` `None`-ро ҳамчун БЕМАҲДУДИЯТ ва `0`-ро
// ҳамчун «тамоман манъ» мехонад. Майдони холии форма маънои аввалро дорад.
// Табдили он ба `0` плани `enterprise`-ро ба плани комилан баста мубаддал
// мекард — ва ин дар ҳисоби ширкат фавран дида мешуд.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { platformStatusLabel } from "@buildhub/i18n";
import {
  FEATURE_CODES,
  LIMIT_CODES,
  PLATFORM_BILLING_PERIODS,
  type PlatformBillingPeriod,
  type PlatformPlan,
  type PlatformPlanWriteBody,
} from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import {
  describePlatformError,
  unknownPlanKeys,
  type PlatformErrorState,
} from "../errors";
import { useLocale } from "../locale";
import { PlatformErrorView, PlatformPageHeader } from "./pageStates";

/** Ҳолати форма — ҳамаи майдонҳо САТРанд, то `<input>` контроллшуда бошад. */
interface FormState {
  code: string;
  name: string;
  description: string;
  billing_period: PlatformBillingPeriod;
  monthly_price: string;
  annual_price: string;
  currency: string;
  trial_days: string;
  is_public: boolean;
  is_active: boolean;
  sort_order: string;
  entitlements: Record<string, boolean>;
  /** `""` = бемаҳдудият (`null`), вагарна рақам ҳамчун сатр. */
  limits: Record<string, string>;
}

/** Пешфарзҳо АЙНАН ҳамон пешфарзҳои модели `Plan`-и Python. */
function emptyForm(): FormState {
  return {
    code: "",
    name: "",
    description: "",
    billing_period: "monthly",
    monthly_price: "0.00",
    annual_price: "0.00",
    currency: "TJS",
    trial_days: "14",
    is_public: true,
    is_active: true,
    sort_order: "0",
    entitlements: Object.fromEntries(
      FEATURE_CODES.map((code) => [code, false]),
    ),
    limits: Object.fromEntries(LIMIT_CODES.map((code) => [code, ""])),
  };
}

function formFromPlan(plan: PlatformPlan): FormState {
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description,
    billing_period: plan.billing_period,
    monthly_price: plan.monthly_price,
    annual_price: plan.annual_price,
    currency: plan.currency,
    trial_days: String(plan.trial_days),
    is_public: plan.is_public,
    is_active: plan.is_active,
    sort_order: String(plan.sort_order),
    // Калиди набуда `false` мешавад: `plan.entitlements` танҳо калидҳои
    // ошкоро гузошташударо дорад (`plan.entitlements or {}`), на снапшоти
    // пурраи реестр.
    entitlements: Object.fromEntries(
      FEATURE_CODES.map((code) => [code, plan.entitlements[code] === true]),
    ),
    limits: Object.fromEntries(
      LIMIT_CODES.map((code) => {
        const value = plan.limits[code];
        // `null` ва «калид нест» ҳарду ба майдони ХОЛӢ мераванд — ҳарду
        // маънои «ҳад муқаррар нашуда» доранд. `0` бошад «0» мемонад.
        return [
          code,
          value === null || value === undefined ? "" : String(value),
        ];
      }),
    ),
  };
}

/** `"12"` -> `12`; сатри нодуруст/холӣ -> `undefined` (майдон намеравад). */
function toInteger(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 0 ? value : undefined;
}

/** Форма -> бадани дархост. */
function toBody(form: FormState, includeCode: boolean): PlatformPlanWriteBody {
  const limits: Record<string, number | null> = {};
  for (const code of LIMIT_CODES) {
    const raw = (form.limits[code] ?? "").trim();
    // ХОЛӢ -> `null` (бемаҳдудият). Ҳеҷ гоҳ `0` — ниг. docstring-и модул.
    limits[code] = raw === "" ? null : (toInteger(raw) ?? null);
  }
  const body: PlatformPlanWriteBody = {
    name: form.name.trim(),
    description: form.description.trim(),
    billing_period: form.billing_period,
    // Пул ҳамчун САТР меравад: `DecimalField`-и DRF сатрро мепазирад ва
    // `Number()` дар роҳ рақами шинокунанда месохт.
    monthly_price: form.monthly_price.trim(),
    annual_price: form.annual_price.trim(),
    currency: form.currency.trim().toUpperCase(),
    trial_days: toInteger(form.trial_days) ?? 0,
    is_public: form.is_public,
    is_active: form.is_active,
    sort_order: toInteger(form.sort_order) ?? 0,
    entitlements: { ...form.entitlements },
    limits,
  };
  if (includeCode) body.code = form.code.trim();
  return body;
}

export interface PlanEditorViewProps {
  /** `null` — сохтани плани нав. */
  planId: string | null;
}

export function PlanEditorView({
  planId,
}: PlanEditorViewProps): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const router = useRouter();
  const isCreate = planId === null;

  const [form, setForm] = useState<FormState>(emptyForm);
  const [loading, setLoading] = useState(!isCreate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<PlatformErrorState | null>(null);
  /** Калидҳои РАДШУДА аз `plan_feature_unknown` — маҳз онҳо нишон дода мешаванд. */
  const [rejectedKeys, setRejectedKeys] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (planId === null) return;
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      setError(null);
      try {
        const plan = await client.platform.plans.get(planId);
        if (cancelled) return;
        setForm(formFromPlan(plan));
      } catch (caught) {
        if (cancelled) return;
        setError(
          describePlatformError(locale, caught, "platform.plan.notFound"),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, locale, planId]);

  const featureRows = useMemo(
    () =>
      FEATURE_CODES.map((code) => ({
        code,
        // Ҳамон калиди `name_key`-и `feature_registry.py`. `translate()`
        // ҳамаи доменҳоро дар ЯК луғат ҷамъ мекунад, бинобар ин калиди
        // `saas.` аз консол дастрас аст.
        label: t(`saas.features.${code}.name`),
      })),
    [t],
  );

  const limitRows = useMemo(
    () =>
      LIMIT_CODES.map((code) => ({
        code,
        label: t(`saas.limits.${code}.name`),
      })),
    [t],
  );

  const submit = useCallback(async () => {
    setError(null);
    setRejectedKeys([]);
    setNotice(null);

    if (isCreate && form.code.trim() === "") {
      setError({
        key: "platform.plan.error.codeRequired",
        requestId: "",
        forbidden: false,
        notFound: false,
        requiredPermission: "",
      });
      return;
    }
    if (form.name.trim() === "") {
      setError({
        key: "platform.plan.error.nameRequired",
        requestId: "",
        forbidden: false,
        notFound: false,
        requiredPermission: "",
      });
      return;
    }

    setSaving(true);
    try {
      if (planId === null) {
        const created = await client.platform.plans.create(toBody(form, true));
        // Пас аз сохтан ба муҳаррири ҳамон план мегузарем: `code` дигар
        // таҳриршаванда нест ва корбар инро фавран мебинад.
        router.replace(`/plans/${created.id}`);
        return;
      }
      // `code` ҳатто дар форма буд ҳам, ба бадан НАМЕРАВАД — `plans.update`
      // онро мебарорад (`services_plans.update_plan` бо 400 рад мекунад).
      const updated = await client.platform.plans.update(
        planId,
        toBody(form, false),
      );
      setForm(formFromPlan(updated));
      setNotice(t("platform.plan.updated"));
    } catch (caught) {
      setError(describePlatformError(locale, caught, "platform.common.error"));
      setRejectedKeys(unknownPlanKeys(caught));
    } finally {
      setSaving(false);
    }
  }, [client, form, isCreate, locale, planId, router, t]);

  if (loading) return <p className="muted">{t("platform.common.loading")}</p>;

  // «Ёфт нашуд» ҳолати ҶУДО аст: он на носозии система, балки суроғаи
  // кӯҳна мебошад (план архив шуд, истинод дар чат монд).
  if (error !== null && error.notFound && !isCreate) {
    return (
      <section>
        <PlatformPageHeader title={t("platform.plan.edit.title")} />
        <p className="error" role="alert">
          {t("platform.plan.notFound")}
        </p>
        <Link href="/plans" className="page-back">
          <IconBack size={16} />
          {t("platform.plan.backToList")}
        </Link>
      </section>
    );
  }

  return (
    <section>
      <PlatformPageHeader
        backHref="/plans"
        backLabel={t("platform.plan.backToList")}
        title={
          isCreate
            ? t("platform.plan.new.title")
            : t("platform.plan.edit.title")
        }
      />

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}

      {rejectedKeys.length > 0 ? (
        // Матни худи хато аллакай дар `PlatformErrorView` аст (`state.key` ->
        // `platform.errors.plan_feature_unknown`). Ин ҷо ТАНҲО калидҳои
        // айбдор номбар мешаванд: такрори ҳамон ҷумла ду паёми якхеларо дар
        // як экран мегузошт ва хонанда фикр мекард, ки ду хато рух дод.
        <ul className="error">
          {rejectedKeys.map((key) => (
            <li key={key}>{key}</li>
          ))}
        </ul>
      ) : null}

      {notice !== null ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}

      <form
        className="form form-wide"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="field">
          <label htmlFor="plan-code">{t("platform.plan.field.code")}</label>
          <input
            id="plan-code"
            type="text"
            value={form.code}
            readOnly={!isCreate}
            aria-readonly={!isCreate}
            onChange={(event) => setForm({ ...form, code: event.target.value })}
          />
          <span className="muted">
            {isCreate
              ? t("platform.plan.field.codeHint")
              : t("platform.plan.field.codeLocked")}
          </span>
        </div>

        <div className="field">
          <label htmlFor="plan-name">{t("platform.plan.field.name")}</label>
          <input
            id="plan-name"
            type="text"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </div>

        <div className="field">
          <label htmlFor="plan-description">
            {t("platform.plan.field.description")}
          </label>
          <textarea
            id="plan-description"
            value={form.description}
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
          />
        </div>

        <h2>{t("platform.plan.section.pricing")}</h2>

        <div className="field">
          <label htmlFor="plan-period">
            {t("platform.plan.field.billingPeriod")}
          </label>
          <select
            id="plan-period"
            value={form.billing_period}
            onChange={(event) =>
              setForm({
                ...form,
                billing_period: event.target.value as PlatformBillingPeriod,
              })
            }
          >
            {PLATFORM_BILLING_PERIODS.map((period) => (
              <option key={period} value={period}>
                {platformStatusLabel(locale, "billingPeriod", period)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="plan-monthly">
            {t("platform.plan.field.monthlyPrice")}
          </label>
          <input
            id="plan-monthly"
            type="number"
            step="0.01"
            min="0"
            value={form.monthly_price}
            onChange={(event) =>
              setForm({ ...form, monthly_price: event.target.value })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="plan-annual">
            {t("platform.plan.field.annualPrice")}
          </label>
          <input
            id="plan-annual"
            type="number"
            step="0.01"
            min="0"
            value={form.annual_price}
            onChange={(event) =>
              setForm({ ...form, annual_price: event.target.value })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="plan-currency">
            {t("platform.plan.field.currency")}
          </label>
          <input
            id="plan-currency"
            type="text"
            maxLength={3}
            value={form.currency}
            onChange={(event) =>
              setForm({ ...form, currency: event.target.value })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="plan-trial">
            {t("platform.plan.field.trialDays")}
          </label>
          <input
            id="plan-trial"
            type="number"
            step="1"
            min="0"
            value={form.trial_days}
            onChange={(event) =>
              setForm({ ...form, trial_days: event.target.value })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="plan-sort">
            {t("platform.plan.field.sortOrder")}
          </label>
          <input
            id="plan-sort"
            type="number"
            step="1"
            min="0"
            value={form.sort_order}
            onChange={(event) =>
              setForm({ ...form, sort_order: event.target.value })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="plan-public">
            {t("platform.plan.field.isPublic")}
          </label>
          <input
            id="plan-public"
            type="checkbox"
            checked={form.is_public}
            onChange={(event) =>
              setForm({ ...form, is_public: event.target.checked })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="plan-active">
            {t("platform.plan.field.isActive")}
          </label>
          <input
            id="plan-active"
            type="checkbox"
            checked={form.is_active}
            onChange={(event) =>
              setForm({ ...form, is_active: event.target.checked })
            }
          />
        </div>

        <h2>{t("platform.plan.section.entitlements")}</h2>
        <p className="muted">{t("platform.plan.section.entitlementsHint")}</p>
        <div className="checkbox-grid">
          {featureRows.map((feature) => (
            <div className="field" key={feature.code}>
              <label htmlFor={`feature-${feature.code}`}>{feature.label}</label>
              <input
                id={`feature-${feature.code}`}
                type="checkbox"
                checked={form.entitlements[feature.code] === true}
                onChange={(event) =>
                  setForm({
                    ...form,
                    entitlements: {
                      ...form.entitlements,
                      [feature.code]: event.target.checked,
                    },
                  })
                }
              />
            </div>
          ))}
        </div>

        <h2>{t("platform.plan.section.limits")}</h2>
        <p className="muted">{t("platform.plan.section.limitsHint")}</p>
        <div className="limit-grid">
          {limitRows.map((limit) => (
            <div className="field" key={limit.code}>
              <label htmlFor={`limit-${limit.code}`}>{limit.label}</label>
              <input
                id={`limit-${limit.code}`}
                type="number"
                step="1"
                min="0"
                placeholder={t("platform.plan.limit.unlimited")}
                value={form.limits[limit.code] ?? ""}
                onChange={(event) =>
                  setForm({
                    ...form,
                    limits: {
                      ...form.limits,
                      [limit.code]: event.target.value,
                    },
                  })
                }
              />
              <span className="muted">
                {(form.limits[limit.code] ?? "") === ""
                  ? t("platform.plan.limit.unlimited")
                  : t("platform.plan.limit.valueLabel")}
              </span>
            </div>
          ))}
        </div>

        <button type="submit" className="primary" disabled={saving}>
          {saving
            ? t("platform.common.saving")
            : isCreate
              ? t("platform.plan.action.create")
              : t("platform.plan.action.save")}
        </button>
      </form>
    </section>
  );
}
