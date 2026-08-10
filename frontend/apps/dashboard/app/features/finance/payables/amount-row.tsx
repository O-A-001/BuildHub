"use client";

// Сатри «ном — рақами СЕРВЕР» барои ҷамъбастҳои пардохтшаванда.
//
// Ин ягона компоненти намоишест, ки workspace-и payables ба қабати муштарак
// (`features/finance/shared`) илова мекунад: он ҷо `MoneyDisplay` ҳаст, вале
// ҷуфти «нишона + рақами ба рост тарозшуда + шарҳи кӯтоҳ» дар шаш блоки
// ҷамъбасти шартнома/ҳисобнома/пардохт такрор мешуд.
//
// *** РАҚАМ ИН ҶО ҲЕҶ ГОҲ ҲИСОБ НАМЕШАВАД ***
// `value` сатри `Decimal`-и backend аст ва ба `Number` табдил намеёбад:
// `parseFloat("1234567.89")` дар ҷамъи ҳазор сатр хатои дақиқӣ медиҳад, ва
// ҷамъро аллакай сервер кардааст.

import type { CSSProperties } from "react";
import { financeColors, moneyStyle } from "../shared";

export interface FinanceAmountRowProps {
  label: string;
  /** Қимати decimal АЙНАН он тавре, ки сервер дод. */
  value: string;
  hint?: string;
  strong?: boolean;
  currency?: string;
  style?: CSSProperties;
}

export function FinanceAmountRow({
  label,
  value,
  hint,
  strong = false,
  currency,
  style,
}: FinanceAmountRowProps) {
  return (
    <div className="row" style={{ justifyContent: "space-between", gap: 12, ...style }}>
      <span className="stack" style={{ gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 13, color: financeColors.textMuted }}>{label}</span>
        {hint ? (
          <span className="muted" style={{ fontSize: 11 }}>
            {hint}
          </span>
        ) : null}
      </span>
      <span style={{ ...moneyStyle, fontSize: strong ? 16 : 14, fontWeight: strong ? 700 : 500 }}>
        {currency === undefined || currency === "" ? value : `${value} ${currency}`}
      </span>
    </div>
  );
}
