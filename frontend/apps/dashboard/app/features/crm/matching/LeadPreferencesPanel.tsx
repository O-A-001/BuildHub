"use client";

// Хоҳишҳои муштарӣ — контексте, ки бе он хол бемаъно аст.
//
// ЧАРО ИН ПАНЕЛ ҲАСТ. Муҳаррик омилеро, ки муштарӣ дар бораи он чизе нагуфта,
// умуман ҲИСОБ НАМЕКУНАД (вазни он ба омилҳои дигар тақсим мешавад). Яъне
// холи 100 барои lead-и бе хоҳиш маънои «объекти беҳтарин»-ро надорад. Агент
// бояд ин фарқро бубинад, вагарна ба муштарӣ рӯйхати тасодуфӣ пешниҳод
// мекунад.
//
// Хоҳиши холӣ ошкоро ҳамчун «муайян нашудааст» нишон дода мешавад, на ҳамчун
// сатри холӣ: набудани маълумот худаш маълумот аст.

import type { CSSProperties } from "react";
import type { CrmMatchLeadPreferences } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmEmptyState, crmColors, panelStyle } from "../shared/components";
import { formatDecimal } from "../shared/format";


export interface LeadPreferencesPanelProps {
  preferences: CrmMatchLeadPreferences;
  /** Номи лоиҳа аз луғати саҳифа; сатри холӣ = ҳанӯз маълум нест. */
  projectName: string;
  /**
   * Коди хусусият -> номи он (`/unit-features/`).
   *
   * Коди хом (`has_balcony`) идентификатори мошинист ва барои корбар маъно
   * надорад; агар ном ҳанӯз бор нашуда бошад, худи код нишон дода мешавад —
   * ин аз сатри холӣ беҳтар аст.
   */
  featureName: (code: string) => string;
  style?: CSSProperties;
}

/** Кодҳои хусусиятҳо аз `JSONField`-и озод — танҳо сатрҳои воқеӣ. */
export function featureCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const codes: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const value = item.trim();
    if (value !== "") codes.push(value);
  }
  return codes;
}

interface RangeRowProps {
  label: string;
  min: string;
  max: string;
  hint?: string;
}

/**
 * Як сатри «аз – то».
 *
 * Се ҳолат ҷудо коркард мешавад (ҳарду ҳудуд, танҳо поён, танҳо боло), зеро
 * «аз 50 000» ва «50 000 – ∞» барои корбар як хел хонда намешаванд.
 */
function RangeRow({ label, min, max, hint }: RangeRowProps) {
  const { t } = useLocale();

  let value: string;
  if (min === "" && max === "") value = t("crm.common.notSet");
  // «–» аломати китобатист, на матн: тартиби «аз – то» дар ҳар се забон
  // якхела аст, бинобар ин калиди i18n лозим намешавад.
  else if (min !== "" && max !== "") value = `${min} – ${max}`;
  else if (min !== "") value = `${t("crm.matching.preferences.rangeFrom")} ${min}`;
  else value = `${t("crm.matching.preferences.rangeTo")} ${max}`;

  const empty = min === "" && max === "";

  return (
    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
      <dt style={{ fontSize: 11, color: crmColors.textMuted, textTransform: "uppercase" }}>
        {label}
      </dt>
      <dd
        style={{
          margin: 0,
          fontSize: 14,
          color: empty ? crmColors.textMuted : crmColors.text,
        }}
      >
        {value}
      </dd>
      {hint === undefined ? null : (
        <p className="muted" style={{ margin: 0, fontSize: 11 }}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** Рақами бутуни ихтиёрӣ ҳамчун сатр (`null` -> `""`). */
function intText(value: number | null): string {
  return value === null ? "" : String(value);
}

export function LeadPreferencesPanel({
  preferences,
  projectName,
  featureName,
  style,
}: LeadPreferencesPanelProps) {
  const { locale, t } = useLocale();

  const money = (value: string | null): string =>
    value === null || value === "" ? "" : formatDecimal(value, locale, 2);
  const area = (value: string | null): string =>
    value === null || value === "" ? "" : `${formatDecimal(value, locale, 2)} ${t("crm.matching.unit.areaUnit")}`;

  const features = featureCodes(preferences.preferred_features);

  const hasPrice =
    preferences.preferred_price_min !== null || preferences.preferred_price_max !== null;
  const hasBudget =
    preferences.estimated_budget_min !== null || preferences.estimated_budget_max !== null;
  const hasAny =
    hasPrice ||
    hasBudget ||
    preferences.preferred_area_min !== null ||
    preferences.preferred_area_max !== null ||
    preferences.preferred_rooms_min !== null ||
    preferences.preferred_rooms_max !== null ||
    preferences.preferred_floor_min !== null ||
    preferences.preferred_floor_max !== null ||
    preferences.preferred_project !== null ||
    preferences.preferred_unit_type !== null ||
    preferences.preferred_location !== "" ||
    features.length > 0;

  return (
    <section
      className="stack"
      aria-labelledby="crm-match-prefs-title"
      style={{ ...panelStyle, gap: 12, ...style }}
    >
      <div className="stack" style={{ gap: 4 }}>
        <h2 id="crm-match-prefs-title" style={{ margin: 0, fontSize: 16 }}>
          {t("crm.matching.preferences.title")}
        </h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.matching.preferences.hint")}
        </p>
      </div>

      {!hasAny ? (
        <CrmEmptyState
          compact
          title={t("crm.matching.preferences.empty")}
          hint={t("crm.matching.preferences.emptyHint")}
        />
      ) : (
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 12,
            margin: 0,
          }}
        >
          <RangeRow
            label={`${t("crm.matching.preferences.price")}, ${preferences.currency}`}
            min={money(preferences.preferred_price_min)}
            max={money(preferences.preferred_price_max)}
            {...(hasPrice && hasBudget
              ? { hint: t("crm.matching.preferences.priceNote") }
              : {})}
          />
          <RangeRow
            label={`${t("crm.matching.preferences.budget")}, ${preferences.currency}`}
            min={money(preferences.estimated_budget_min)}
            max={money(preferences.estimated_budget_max)}
          />
          <RangeRow
            label={t("crm.matching.preferences.area")}
            min={area(preferences.preferred_area_min)}
            max={area(preferences.preferred_area_max)}
          />
          <RangeRow
            label={t("crm.matching.preferences.rooms")}
            min={intText(preferences.preferred_rooms_min)}
            max={intText(preferences.preferred_rooms_max)}
          />
          <RangeRow
            label={t("crm.matching.preferences.floor")}
            min={intText(preferences.preferred_floor_min)}
            max={intText(preferences.preferred_floor_max)}
          />

          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <dt style={{ fontSize: 11, color: crmColors.textMuted, textTransform: "uppercase" }}>
              {t("crm.matching.preferences.project")}
            </dt>
            <dd style={{ margin: 0, fontSize: 14 }}>
              {preferences.preferred_project === null ? (
                <span className="muted">{t("crm.common.notSet")}</span>
              ) : projectName === "" ? (
                <span className="muted">{t("crm.common.unknown")}</span>
              ) : (
                projectName
              )}
            </dd>
          </div>

          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <dt style={{ fontSize: 11, color: crmColors.textMuted, textTransform: "uppercase" }}>
              {t("crm.matching.preferences.location")}
            </dt>
            <dd style={{ margin: 0, fontSize: 14 }}>
              {preferences.preferred_location === "" ? (
                <span className="muted">{t("crm.common.notSet")}</span>
              ) : (
                preferences.preferred_location
              )}
            </dd>
          </div>

          <div className="stack" style={{ gap: 2, minWidth: 0, gridColumn: "1 / -1" }}>
            <dt style={{ fontSize: 11, color: crmColors.textMuted, textTransform: "uppercase" }}>
              {t("crm.matching.preferences.features")}
            </dt>
            <dd style={{ margin: 0, fontSize: 14 }}>
              {features.length === 0 ? (
                <span className="muted">{t("crm.common.notSet")}</span>
              ) : (
                <ul
                  className="row"
                  style={{ gap: 6, flexWrap: "wrap", margin: 0, padding: 0, listStyle: "none" }}
                >
                  {features.map((code) => (
                    <li
                      key={code}
                      style={{
                        padding: "2px 8px",
                        borderRadius: 999,
                        border: `1px solid ${crmColors.border}`,
                        background: crmColors.surfaceMuted,
                        fontSize: 12,
                      }}
                      title={code}
                    >
                      {featureName(code) === "" ? code : featureName(code)}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export default LeadPreferencesPanel;
