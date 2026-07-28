"use client";

// Нусхаи лаҳзаи пешниҳод — ва ТАВЗЕҲИ он, ки чаро он тағйир намеёбад.
//
// МУАММОИ ВОҚЕИИ КОРБАР. Агент нархи snapshot-ро мебинад, онро бо нархи ҷории
// объект муқоиса мекунад, фарқро мебинад ва хулоса мекунад: «маълумот кӯҳна
// шудааст, онро навсозӣ кардан лозим». Баъд ӯ ё сатрро таҳрир карданӣ мешавад
// (ва ҳеҷ роҳ намеёбад, зеро сервер snapshot-ро read-only гузоштааст), ё ба
// дастгирӣ муроҷиат мекунад. Ҳарду роҳ талафи вақт аст.
//
// Барои ҳамин ин ҷо ду чиз ҳатмист: (1) сарлавҳаи ошкорои «нусхаи лаҳзаи
// пешниҳод», (2) матни тавзеҳӣ дар назди худи рақамҳо, на дар ягон tooltip.
// Агар нархи ҷории объект маълум бошад, он ҳам ошкоро дар паҳлӯ нишон дода
// мешавад — фарқ он гоҳ ҳақиқати санадӣ мешавад, на «хато».

// Компонент ПРЕЗЕНТАТСИОНӢ аст: кушодан/пӯшидани блок кори волид мебошад,
// зеро маҳз волид бояд дар ҳамон лаҳза сатри ПУРРАро бор кунад (serializer-и
// рӯйхат snapshot надорад). Агар toggle дар ин ҷо мемонд, ҳар сатри рӯйхат
// маҷбур мешуд detail-и худро пешакӣ гирад — яъне N+1 дархост.

import type { CSSProperties } from "react";
import { statusLabel } from "@buildhub/i18n";
import type {
  CrmUnitInterestPriceSnapshot,
  CrmUnitInterestUnitSnapshot,
  DecimalString,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmCurrency, CrmDateTime, CrmDecimal, crmColors } from "../shared/components";
import { formatMoney } from "../shared/format";
import { labelled } from "../matching/reasons";

export interface InterestSnapshotProps {
  price: CrmUnitInterestPriceSnapshot;
  unit: CrmUnitInterestUnitSnapshot;
  /** Нархи ҶОРИИ объект, агар он дар саҳифа маълум бошад. */
  currentPrice?: DecimalString | null;
  currentCurrency?: string;
  style?: CSSProperties;
}

const rowStyle: CSSProperties = { display: "grid", gap: 2, minWidth: 0 };
const termStyle: CSSProperties = {
  fontSize: 11,
  color: crmColors.textMuted,
  textTransform: "uppercase",
};
const valueStyle: CSSProperties = { margin: 0, fontSize: 13 };

/** Оё нусха умуман чизе дорад? `JSONField(default=dict)` метавонад холӣ бошад. */
export function isSnapshotEmpty(
  price: CrmUnitInterestPriceSnapshot,
  unit: CrmUnitInterestUnitSnapshot
): boolean {
  return Object.keys(price).length === 0 && Object.keys(unit).length === 0;
}

export function InterestSnapshot({
  price,
  unit,
  currentPrice,
  currentCurrency,
  style,
}: InterestSnapshotProps) {
  const { locale, t } = useLocale();

  const empty = isSnapshotEmpty(price, unit);
  const currency = price.currency ?? "";
  const captured = price.captured_at ?? unit.captured_at ?? null;

  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <div
        className="stack"
        style={{
          gap: 12,
          padding: 12,
          borderRadius: 10,
          border: `1px dashed ${crmColors.borderStrong}`,
          background: crmColors.surfaceMuted,
        }}
      >
        <div className="stack" style={{ gap: 4 }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>
            {t("crm.matching.snapshot.title")}
          </p>
          {/* Тавзеҳи тағйирнопазирӣ — маҳз дар назди рақамҳо, на дар tooltip. */}
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.matching.snapshot.why")}
          </p>
          {captured === null ? null : (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.matching.snapshot.capturedAt")}: <CrmDateTime value={captured} mode="datetime" />
            </p>
          )}
        </div>

        {empty ? (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("crm.matching.snapshot.empty")}
          </p>
        ) : (
          <>
            <section className="stack" style={{ gap: 6 }}>
              <h4 style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
                {t("crm.matching.snapshot.priceSection")}
              </h4>
              <dl
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  gap: 10,
                  margin: 0,
                }}
              >
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.snapshot.basePrice")}</dt>
                  <dd style={valueStyle}>
                    <CrmCurrency value={price.base_price ?? null} currency={currency} />
                  </dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.snapshot.discountAmount")}</dt>
                  <dd style={valueStyle}>
                    <CrmCurrency value={price.discount_amount ?? null} currency={currency} />
                  </dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.snapshot.finalPrice")}</dt>
                  <dd style={valueStyle}>
                    <CrmCurrency value={price.final_price ?? null} currency={currency} bold />
                  </dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.snapshot.pricePerM2")}</dt>
                  <dd style={valueStyle}>
                    <CrmCurrency value={price.price_per_m2 ?? null} currency={currency} />
                  </dd>
                </div>
              </dl>
              {currentPrice === undefined || currentPrice === null ? null : (
                // Нархи ҶОРӢ дар паҳлӯи нусха — фарқ ҳақиқати санадӣ мешавад,
                // на «хатои маълумот».
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {labelled(
                    t("crm.matching.snapshot.currentPriceNote"),
                    formatMoney(currentPrice, locale, currentCurrency ?? currency)
                  )}
                </p>
              )}
            </section>

            <section className="stack" style={{ gap: 6 }}>
              <h4 style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
                {t("crm.matching.snapshot.unitSection")}
              </h4>
              <dl
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  gap: 10,
                  margin: 0,
                }}
              >
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.unit.number")}</dt>
                  <dd style={valueStyle}>{unit.number ?? ""}</dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.unit.area")}</dt>
                  <dd style={valueStyle}>
                    <CrmDecimal
                      value={unit.total_area ?? null}
                      digits={2}
                      unit={t("crm.matching.unit.areaUnit")}
                    />
                  </dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.unit.rooms")}</dt>
                  <dd style={valueStyle}>{unit.rooms ?? ""}</dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.unit.floor")}</dt>
                  <dd style={valueStyle}>{unit.floor_number ?? ""}</dd>
                </div>
                <div style={rowStyle}>
                  <dt style={termStyle}>{t("crm.matching.unit.status")}</dt>
                  <dd style={valueStyle}>
                    {unit.status === undefined || unit.status === ""
                      ? ""
                      : statusLabel(locale, unit.status)}
                  </dd>
                </div>
              </dl>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default InterestSnapshot;
