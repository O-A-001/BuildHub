"use client";

// Намоиши қиматҳои таҳлил — чор навъ, чор қоидаи қатъӣ.
//
// 1. **Шумора** — `formatCount` (гурӯҳбандии ҳазорҳо аз `Intl`).
// 2. **Маблағ** — `CrmCurrency`-и муштарак: `BigInt`, ҳеҷ `Number`. Асъор дода
//    НАМЕШАВАД: ҷавоби таҳлил рамзи асъорро надорад, ва гузоштани рамзи тахминӣ
//    маънои дурӯғ гуфтан ба корбар мебуд.
// 3. **Ҳисса** — сатри 0..1-и backend аввал ба фоиз табдил меёбад
//    (`ratePercentString`, пурра сатрӣ), баъд аз `formatPercent` мегузарад.
//    Бе ин қадам «0,1234» ҳамчун «0,12 %» намоён мешуд — хатои ду тартиб.
// 4. **Давомнокӣ** — рӯз/соат бо воҳиди тарҷумашуда.
//
// ҚИМАТИ НОМАЪЛУМ (`null`) ҲЕҶ ГОҲ БА «0» ТАБДИЛ НАМЕЁБАД. `avg_*`-и холӣ
// маънои «дар ин давра маълумот набуд» дорад, на «сифр рӯз» — ва ин ду хабари
// тамоман гуногунанд.

import type { DecimalString } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmCurrency, formatCount, formatDecimal, formatPercent } from "../shared";
import { isDecimalLike, ratePercentString } from "./math";

/** Матни «маълумот нест» — як ҷои ягона, то ҳама ҷо як хел бошад. */
export function NoValue() {
  const { t } = useLocale();
  return <span className="muted">{t("crm.analytics.noData")}</span>;
}

export function CountValue({ value }: { value: number }) {
  const { locale } = useLocale();
  if (!Number.isFinite(value)) return <NoValue />;
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(value, locale)}</span>;
}

/** Маблағ бе рамзи асъор — ҷавоби таҳлил асъорро намедиҳад. */
export function MoneyValue({ value }: { value: DecimalString | null | undefined }) {
  return <CrmCurrency value={value} currency={null} />;
}

/**
 * Ҳиссаи 0..1 -> фоиз.
 *
 * Қимати ғайрирақамӣ ё холӣ «маълумот нест» медиҳад, на «0 %»: сатри вайрон
 * набояд ҳамчун натиҷаи қонунӣ фаҳмида шавад.
 */
export function RateValue({ value }: { value: DecimalString | null | undefined }) {
  const { locale } = useLocale();
  const percent = ratePercentString(value);
  if (percent === null) return <NoValue />;
  return (
    <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatPercent(percent, locale, 2)}</span>
  );
}

export type DurationUnit = "days" | "hours";

/** Давомнокӣ бо воҳиди тарҷумашуда; `null` -> «маълумот нест». */
export function DurationValue({
  value,
  unit,
}: {
  value: DecimalString | null | undefined;
  unit: DurationUnit;
}) {
  const { locale, t } = useLocale();
  if (!isDecimalLike(value)) return <NoValue />;
  const suffix = t(unit === "days" ? "crm.analytics.unit.days" : "crm.analytics.unit.hours");
  return (
    <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      {formatDecimal(value, locale, 2)} {suffix}
    </span>
  );
}
