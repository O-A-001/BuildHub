"use client";

// Тағйири нарх. Пешнамоиш АЙНАН ҳамон формулаи backend-ро истифода мебарад
// (`services.compute_discount_amount` / `compute_final_price`):
//
//   percent -> amount = base * value / 100
//   fixed   -> amount = min(value, base)
//   final   = max(base - amount, 0)
//
// Ҳисоб дар BigInt иҷро мешавад — ҳеҷ `parseFloat`.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { formatMoney } from "@buildhub/i18n";
import type { DiscountType, Unit, UnitChangePriceBody } from "@buildhub/types";
import { DISCOUNT_TYPES } from "@buildhub/types";
import {
  computeDiscountAmount,
  computeFinalPrice,
  normalizeDecimalInput,
} from "../../../../components/unit/decimal";
import { useApiError } from "../../../../components/unit/useApiError";
import { useRouteId } from "../../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../../components/unit/unitI18n";
import { DefinitionGrid, LabeledField, Section } from "../../../../components/unit/ui";

export default function UnitPricingPage() {
  const unitId = useRouteId("unitId");
  const { client, hasPermission } = useAuth();
  const { t, locale } = useUnitLocale();
  const router = useRouter();
  const { error, setError, fail } = useApiError();

  const [unit, setUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [basePrice, setBasePrice] = useState("");
  const [pricePerM2, setPricePerM2] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType | "">("");
  const [discountValue, setDiscountValue] = useState("");
  const [reason, setReason] = useState("");

  const load = useCallback(() => {
    if (!unitId) return;
    setLoading(true);
    client
      .unit(unitId)
      .then(setUnit)
      .catch(fail)
      .finally(() => setLoading(false));
  }, [client, unitId, fail]);

  useEffect(() => {
    load();
  }, [load]);

  // Қиматҳои холӣ = «нигоҳ доштани ҷорӣ» — айнан мисли backend.
  const effectiveBase = basePrice.trim() === "" ? (unit?.base_price ?? null) : basePrice.trim();
  const effectiveType: DiscountType =
    discountType === "" ? (unit?.discount_type ?? "none") : discountType;
  const effectiveValue =
    discountValue.trim() === "" ? (unit?.discount_value ?? "0") : discountValue.trim();

  const preview = useMemo(() => {
    const normalizedBase = effectiveBase === null ? null : effectiveBase.replace(",", ".");
    const normalizedValue = effectiveValue.replace(",", ".");
    return {
      amount: computeDiscountAmount(normalizedBase, effectiveType, normalizedValue),
      final: computeFinalPrice(normalizedBase, effectiveType, normalizedValue),
    };
  }, [effectiveBase, effectiveType, effectiveValue]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !unit) return;

    const body: UnitChangePriceBody = { reason: reason.trim() };
    let touched = false;
    for (const [raw, key] of [
      [basePrice, "base_price"],
      [pricePerM2, "price_per_m2"],
      [discountValue, "discount_value"],
    ] as const) {
      if (raw.trim() === "") continue;
      const parsed = normalizeDecimalInput(raw);
      if (parsed === undefined) {
        setError(t("error.invalid_price"));
        return;
      }
      body[key] = parsed;
      touched = true;
    }
    if (discountType !== "") {
      body.discount_type = discountType;
      touched = true;
    }
    if (!touched) {
      setError(t("error.validation_error"));
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await client.changeUnitPrice(unit.id, body, unit.row_version);
      router.push(`/units/${unit.id}`);
    } catch (raised) {
      if (fail(raised)) load();
      setBusy(false);
    }
  };

  if (!hasPermission("unit.change_price")) {
    return <div className="error">{t("error.permission_denied")}</div>;
  }
  if (loading && !unit) return <div>{t("common.loading")}</div>;
  if (!unit) return <div className="error">{error ?? t("error.not_found")}</div>;

  const dash = t("units.common.notSet");
  const money = (value: string | null | undefined) =>
    value ? formatMoney(locale, value, unit.currency) : dash;

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>
          {t("dialog.changePriceTitle")}: {unit.number}
        </h1>
        <Link href={`/units/${unit.id}`}>{t("common.back")}</Link>
      </div>

      {error && <div className="error">{error}</div>}
      {unit.price_locked_until && <div className="error">{t("units.pricing.locked")}</div>}

      <Section title={t("units.pricing.current")}>
        <DefinitionGrid
          rows={[
            [t("field.currency"), unit.currency],
            [t("field.pricePerM2"), money(unit.price_per_m2)],
            [t("field.basePrice"), money(unit.base_price)],
            [t("field.discountType"), t(`discount.${unit.discount_type ?? "none"}`)],
            [t("field.discountValue"), unit.discount_value ?? dash],
            [t("field.discountAmount"), money(unit.discount_amount)],
            [t("field.finalPrice"), money(unit.final_price)],
          ]}
        />
      </Section>

      <form className="stack" onSubmit={submit}>
        <Section title={t("units.pricing.new")}>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <LabeledField
              label={t("field.pricePerM2")}
              htmlFor="bh-price-ppm"
              hint={t("units.pricing.keepCurrent")}
            >
              <input
                id="bh-price-ppm"
                value={pricePerM2}
                inputMode="decimal"
                onChange={(e) => setPricePerM2(e.target.value)}
              />
            </LabeledField>
            <LabeledField
              label={t("field.basePrice")}
              htmlFor="bh-price-base"
              hint={t("units.pricing.keepCurrent")}
            >
              <input
                id="bh-price-base"
                value={basePrice}
                inputMode="decimal"
                onChange={(e) => setBasePrice(e.target.value)}
              />
            </LabeledField>
            <LabeledField label={t("field.discountType")} htmlFor="bh-price-dtype">
              <select
                id="bh-price-dtype"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as DiscountType | "")}
              >
                <option value="">{t("units.pricing.keepCurrent")}</option>
                {DISCOUNT_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {t(`discount.${item}`)}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.discountValue")} htmlFor="bh-price-dvalue">
              <input
                id="bh-price-dvalue"
                value={discountValue}
                inputMode="decimal"
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </LabeledField>
            <LabeledField label={t("dialog.reasonLabel")} htmlFor="bh-price-reason">
              <input
                id="bh-price-reason"
                value={reason}
                maxLength={255}
                onChange={(e) => setReason(e.target.value)}
              />
            </LabeledField>
          </div>
        </Section>

        <Section title={t("units.pricing.preview")}>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("units.pricing.formula")}
          </p>
          <div className="cards">
            <div className="card">
              <div className="k">{t("field.basePrice")}</div>
              <div className="v">{money(effectiveBase)}</div>
            </div>
            <div className="card">
              <div className="k">{t("field.discountType")}</div>
              <div className="v">{t(`discount.${effectiveType}`)}</div>
            </div>
            <div className="card">
              <div className="k">{t("field.discountAmount")}</div>
              <div className="v">{money(preview.amount)}</div>
            </div>
            <div className="card">
              <div className="k">{t("field.finalPrice")}</div>
              <div className="v">{money(preview.final)}</div>
            </div>
          </div>
        </Section>

        <div className="row">
          <button type="submit" disabled={busy}>
            {busy ? t("common.saving") : t("common.save")}
          </button>
          <button type="button" onClick={() => router.push(`/units/${unit.id}`)} disabled={busy}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
