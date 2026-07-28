"use client";

// Намоиши маблағ ва рақами Decimal.
//
// ҚОИДАИ ВАЙРОННОПАЗИР: қимат ҲЕҶ ГОҲ ба `number` табдил намеёбад.
// `Number("1234567890123.45")` дақиқиро гум мекунад ва нархи объект дар экран
// бо тини фарқ мекард. `formatDecimal`/`formatMoney`-и `@buildhub/i18n` дохилан
// бо `BigInt` кор мекунанд — барои ҳамин ин ҷо ҳеҷ арифметикаи худӣ нест.
//
// Агар сатр умуман рақам набошад (маълумоти вайрон), он ҲАМОН ТАВР бо услуби
// «muted» нишон дода мешавад ва асъор илова НАМЕШАВАД — то қимати нодуруст
// ҳамчун маблағи қонунӣ фаҳмида нашавад.

import type { CSSProperties } from "react";
import { formatDecimal, formatMoney, isDecimalString } from "@buildhub/i18n";
import type { DecimalString } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { crmColors } from "./styles";

/** Оё сатр маблағи манфии воқеӣ аст? (бе табдил ба `number`). */
export function isNegativeDecimal(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith("-")) return false;
  // «-0.00» манфӣ нест — рангаш набояд хатар бошад.
  return /[1-9]/.test(trimmed);
}

export interface CrmCurrencyProps {
  /** `DecimalString` аз backend. */
  value: DecimalString | null | undefined;
  /** Рамзи асъор (`TJS`, `USD`); агар набошад, танҳо рақам. */
  currency?: string | null;
  /** Матн ҳангоми набудани қимат; пешфарз — `crm.common.notSet`. */
  emptyLabel?: string;
  /** Маблағи манфиро бо ранги хатар нишон медиҳад. */
  highlightNegative?: boolean;
  bold?: boolean;
  /** Рақамҳо бо бари якхела (барои сутуни ҷадвал). */
  tabular?: boolean;
  style?: CSSProperties;
}

/** Маблағ — ҳамеша бо 2 рақами касрӣ (қарордоди API). */
export function CrmCurrency({
  value,
  currency,
  emptyLabel,
  highlightNegative = true,
  bold = false,
  tabular = true,
  style,
}: CrmCurrencyProps) {
  const { locale, t } = useLocale();

  if (value === null || value === undefined || value === "") {
    return <span className="muted">{emptyLabel ?? t("crm.common.notSet")}</span>;
  }

  const numeric = isDecimalString(value);
  if (!numeric) {
    return (
      <span className="muted" title={value}>
        {value}
      </span>
    );
  }

  const text = formatMoney(locale, value, currency ?? "");
  const negative = highlightNegative && isNegativeDecimal(value);

  return (
    <span
      style={{
        fontVariantNumeric: tabular ? "tabular-nums" : undefined,
        fontWeight: bold ? 700 : undefined,
        color: negative ? crmColors.danger : undefined,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {text}
    </span>
  );
}

export interface CrmDecimalProps {
  value: DecimalString | null | undefined;
  /** Шумораи рақамҳои касрӣ (масалан 0 барои шумора, 2 барои масоҳат). */
  digits?: number;
  /** Пасванди воҳид (`м²`, `%`) — матни он аз домен меояд. */
  unit?: string;
  emptyLabel?: string;
  tabular?: boolean;
  style?: CSSProperties;
}

/** Рақами Decimal бе асъор (масоҳат, фоиз, шумора). */
export function CrmDecimal({
  value,
  digits = 2,
  unit,
  emptyLabel,
  tabular = true,
  style,
}: CrmDecimalProps) {
  const { locale, t } = useLocale();

  if (value === null || value === undefined || value === "") {
    return <span className="muted">{emptyLabel ?? t("crm.common.notSet")}</span>;
  }

  if (!isDecimalString(value)) {
    return (
      <span className="muted" title={value}>
        {value}
      </span>
    );
  }

  const text = formatDecimal(locale, value, digits);

  return (
    <span
      style={{
        fontVariantNumeric: tabular ? "tabular-nums" : undefined,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {unit ? `${text} ${unit}` : text}
    </span>
  );
}

export default CrmCurrency;
