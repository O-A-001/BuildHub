"use client";

// Тағйири нарх.
//
// МАНБАИ ҲАҚИҚАТ — SERVER. Пешнамоиши маҳаллӣ ҳамон формулаи backend-ро такрор
// мекунад (`services.compute_discount_amount` / `compute_final_price`):
//
//   percent -> amount = base * value / 100
//   fixed   -> amount = min(value, base)
//   final   = max(base - amount, 0)
//
// вале он танҳо ТАХМИН аст: баъди муваффақият ҳамаи қиматҳои нишондодашуда аз
// ҶАВОБИ server гирифта мешаванд ва таърих аз нав бор мешавад. Ҳисоб дар BigInt
// иҷро мешавад — ҳеҷ `parseFloat`.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { Button, IconBack } from "@buildhub/ui";
import { useInventoryStyles } from "../../../../components/coreStyles";
import { PageHeader } from "../../../projects/_shared/state";
import { formatDateTime, formatMoney } from "@buildhub/i18n";
import type {
  DiscountType,
  PricingAreaType,
  Unit,
  UnitChangePriceBody,
  UnitPriceHistory,
} from "@buildhub/types";
import { DISCOUNT_TYPES, PRICING_AREA_TYPES } from "@buildhub/types";
import {
  computeDiscountAmount,
  computeFinalPrice,
  normalizeDecimalInput,
} from "../../../../components/unit/decimal";
import { useApiError } from "../../../../components/unit/useApiError";
import { useRouteId } from "../../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../../components/unit/unitI18n";
import { DefinitionGrid, ErrorBanner, LabeledField, LoadingBlock, Section } from "../../../../components/unit/ui";

/** Қимати `datetime-local` -> ISO. `null` = холӣ, `undefined` = сана нодуруст. */
function fromDateTimeInput(value: string): string | null | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export default function UnitPricingPage() {
  const unitId = useRouteId("unitId");
  const { client, hasPermission } = useAuth();
  const { t, locale } = useUnitLocale();
  useInventoryStyles();
  const router = useRouter();
  const { error, setError, fail } = useApiError();

  const [unit, setUnit] = useState<Unit | null>(null);
  // Аломати hydration барои автоматика: markup-и server пеш аз пайвастшавии
  // React ҳам пахшшаванда аст, вале handler надорад.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [history, setHistory] = useState<UnitPriceHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [basePrice, setBasePrice] = useState("");
  const [pricePerM2, setPricePerM2] = useState("");
  const [pricingArea, setPricingArea] = useState<PricingAreaType | "">("");
  const [discountType, setDiscountType] = useState<DiscountType | "">("");
  const [discountValue, setDiscountValue] = useState("");
  const [priceLock, setPriceLock] = useState("");
  const [reason, setReason] = useState("");

  const canLockPrice = hasPermission("unit.lock_price");

  const load = useCallback(() => {
    if (!unitId) return;
    setLoading(true);
    client
      .unit(unitId)
      .then(setUnit)
      .catch(fail)
      .finally(() => setLoading(false));
    client
      .unitPriceHistory(unitId, { page_size: 5 })
      .then((page) => setHistory(page.results))
      .catch(() => undefined);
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
    // Муҳофизат аз пешниҳоди дукарата.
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
    if (pricingArea !== "") {
      body.pricing_area_type = pricingArea;
      touched = true;
    }
    if (priceLock.trim() !== "") {
      if (!canLockPrice) {
        setError(t("units.pricing.lockDenied"));
        return;
      }
      const parsedLock = fromDateTimeInput(priceLock);
      if (parsedLock === undefined) {
        setError(`${t("error.validation_error")} — ${t("field.priceLockedUntil")}`);
        return;
      }
      body.price_locked_until = parsedLock;
      touched = true;
    }
    if (!touched) {
      setError(t("error.validation_error"));
      return;
    }

    setBusy(true);
    setError(null);
    try {
      // `expected_version` ҳатмист — api-client онро аз аргументи сеюм мегирад.
      const updated = await client.changeUnitPrice(unit.id, body, unit.row_version);
      // Қиматҳои нишондодашуда аз ҶАВОБИ server, на аз пешнамоиши маҳаллӣ.
      setUnit(updated);
      setBasePrice("");
      setPricePerM2("");
      setPricingArea("");
      setDiscountType("");
      setDiscountValue("");
      setPriceLock("");
      router.push(`/units/${unit.id}`);
    } catch (raised) {
      if (fail(raised)) load();
      setBusy(false);
    }
  };

  if (!hasPermission("unit.change_price")) {
    return <ErrorBanner message={t("error.permission_denied")} />;
  }
  if (loading && !unit) return <LoadingBlock />;
  if (!unit) return <ErrorBanner message={error ?? t("error.not_found")} />;

  const dash = t("units.common.notSet");
  const money = (value: string | null | undefined) =>
    value ? formatMoney(locale, value, unit.currency) : dash;

  return (
    <div className="stack">
      <PageHeader
        title={`${t("dialog.changePriceTitle")}: ${unit.number}`}
        breadcrumbs={[
          { href: "/units", label: t("nav.units") },
          { href: `/units/${unit.id}`, label: unit.number },
        ]}
      >
        <Link href={`/units/${unit.id}`} className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("common.back")}
        </Link>
      </PageHeader>

      <ErrorBanner message={error} />
      {unit.price_locked_until && <div className="error">{t("units.pricing.locked")}</div>}

      <Section title={t("units.pricing.current")}>
        <DefinitionGrid
          rows={[
            [t("field.currency"), unit.currency],
            [t("field.pricePerM2"), money(unit.price_per_m2)],
            [t("field.pricingAreaType"), t(`pricingArea.${unit.pricing_area_type}`)],
            [t("field.basePrice"), money(unit.base_price)],
            [t("field.discountType"), t(`discount.${unit.discount_type ?? "none"}`)],
            [t("field.discountValue"), unit.discount_value ?? dash],
            [t("field.discountAmount"), money(unit.discount_amount)],
            [t("field.finalPrice"), money(unit.final_price)],
            [t("field.currentPrice"), money(unit.current_price)],
            [
              t("field.priceLockedUntil"),
              unit.price_locked_until ? formatDateTime(locale, unit.price_locked_until) : dash,
            ],
            [t("units.detail.rowVersion"), String(unit.row_version)],
          ]}
        />
      </Section>

      <form className="stack" onSubmit={submit} data-hydrated={hydrated ? "true" : "false"}>
        <Section title={t("units.pricing.new")}>
          <div className="bhinv-form-grid">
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
              label={t("field.pricingAreaType")}
              htmlFor="bh-price-area"
              hint={t("units.pricing.areaHint")}
            >
              <select
                id="bh-price-area"
                value={pricingArea}
                onChange={(e) => setPricingArea(e.target.value as PricingAreaType | "")}
              >
                <option value="">{t("units.pricing.keepCurrent")}</option>
                {PRICING_AREA_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {t(`pricingArea.${item}`)}
                  </option>
                ))}
              </select>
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
            <LabeledField
              label={t("field.priceLockedUntil")}
              htmlFor="bh-price-lock"
              hint={canLockPrice ? t("units.pricing.lockHint") : t("units.pricing.lockDenied")}
            >
              <input
                id="bh-price-lock"
                type="datetime-local"
                value={priceLock}
                disabled={!canLockPrice}
                onChange={(e) => setPriceLock(e.target.value)}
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
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("units.pricing.previewHint")}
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
          <Button type="submit" variant="primary" busy={busy}>
            {busy ? t("common.saving") : t("common.save")}
        </Button>
          <Button variant="secondary" onClick={() => router.push(`/units/${unit.id}`)} disabled={busy}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>

      <Section title={t("units.pricing.recentHistory")}>
        {history.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("common.empty")}
          </p>
        ) : (
          <ul className="bhinv-list">
            {history.map((item) => (
              <li key={item.id}>
                {formatDateTime(locale, item.created_at)} · {money(item.old_final_price)} →{" "}
                {money(item.new_final_price)} · {t(`source.${item.source}`)}
                {item.reason ? ` · ${item.reason}` : ""}
              </li>
            ))}
          </ul>
        )}
        <Link href={`/units/${unit.id}/history?tab=price`}>{t("units.history.priceTab")}</Link>
      </Section>
    </div>
  );
}
