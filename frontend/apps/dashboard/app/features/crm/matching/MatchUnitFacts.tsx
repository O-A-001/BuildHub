"use client";

// Хусусиятҳои объект ҳамчун рӯйхати «ном — қимат».
//
// `<dl>` истифода мешавад, на ҷадвал: ин ҷуфтҳои тавсифӣ мебошанд, ва screen
// reader маҳз ҳамин сохторро ҳамчун «ном/қимат» эълон мекунад. Дар мобилӣ як
// сутун, дар экрани васеъ ду сутун — CSS grid ин корро бе media query мекунад
// (`repeat(auto-fit, minmax(...))`).

import type { CSSProperties, ReactNode } from "react";
import type { UnitListItem } from "@buildhub/types";
import { statusLabel } from "@buildhub/i18n";
import { useLocale } from "../../../locale";
import { CrmCurrency, CrmDateTime, CrmDecimal, crmColors } from "../shared/components";
import { displayPrice, inventoryEnumLabel, type UnitLookups } from "./unitFacts";

export interface MatchUnitFactsProps {
  unit: UnitListItem;
  lookups: UnitLookups;
  /** Дар корт — ду сутун; дар муқоиса — як сутун. */
  columns?: 1 | 2;
  style?: CSSProperties;
}

interface FactProps {
  label: string;
  children: ReactNode;
}

function Fact({ label, children }: FactProps) {
  return (
    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
      <dt style={{ fontSize: 11, color: crmColors.textMuted, textTransform: "uppercase" }}>
        {label}
      </dt>
      <dd style={{ margin: 0, fontSize: 14, color: crmColors.text, minWidth: 0 }}>{children}</dd>
    </div>
  );
}

/** Матни холӣ набояд ҳамчун сатри холӣ монад — «муайян нашудааст» дида мешавад. */
function TextOrEmpty({ value }: { value: string }) {
  const { t } = useLocale();
  if (value === "") return <span className="muted">{t("crm.common.notSet")}</span>;
  return <>{value}</>;
}

/** Рақами бутун; `0` дар инвентар маънои «нишон дода нашудааст»-ро дорад. */
function NumberOrEmpty({ value }: { value: number | null }) {
  const { t } = useLocale();
  if (value === null || value === 0) return <span className="muted">{t("crm.common.notSet")}</span>;
  return <>{value}</>;
}

export function MatchUnitFacts({ unit, lookups, columns = 2, style }: MatchUnitFactsProps) {
  const { locale, t } = useLocale();

  const finishing = inventoryEnumLabel(locale, "finishing", unit.finishing_type, t);
  const view = inventoryEnumLabel(locale, "viewType", unit.view_type, t);

  return (
    <dl
      style={{
        display: "grid",
        gridTemplateColumns:
          columns === 1 ? "minmax(0, 1fr)" : "repeat(auto-fit, minmax(150px, 1fr))",
        gap: 12,
        margin: 0,
        ...style,
      }}
    >
      <Fact label={t("crm.matching.unit.project")}>
        <TextOrEmpty value={lookups.projectName(unit.project)} />
      </Fact>
      <Fact label={t("crm.matching.unit.building")}>
        <TextOrEmpty value={lookups.buildingName(unit.building)} />
      </Fact>
      <Fact label={t("crm.matching.unit.area")}>
        <CrmDecimal value={unit.total_area} digits={2} unit={t("crm.matching.unit.areaUnit")} />
      </Fact>
      <Fact label={t("crm.matching.unit.rooms")}>
        <NumberOrEmpty value={unit.rooms} />
      </Fact>
      <Fact label={t("crm.matching.unit.bedrooms")}>
        <NumberOrEmpty value={unit.bedrooms} />
      </Fact>
      <Fact label={t("crm.matching.unit.floor")}>
        <NumberOrEmpty value={unit.floor_number} />
      </Fact>
      <Fact label={t("crm.matching.unit.finishing")}>
        <TextOrEmpty value={finishing} />
      </Fact>
      <Fact label={t("crm.matching.unit.view")}>
        <TextOrEmpty value={view} />
      </Fact>
      <Fact label={t("crm.matching.unit.price")}>
        <CrmCurrency value={displayPrice(unit)} currency={unit.currency} bold />
      </Fact>
      <Fact label={t("crm.matching.unit.pricePerM2")}>
        <CrmCurrency value={unit.price_per_m2} currency={unit.currency} />
      </Fact>
      <Fact label={t("crm.matching.unit.status")}>{statusLabel(locale, unit.status)}</Fact>
      <Fact label={t("crm.matching.unit.availability")}>
        <CrmDateTime value={unit.availability_date} mode="date" />
      </Fact>
    </dl>
  );
}

export default MatchUnitFacts;
