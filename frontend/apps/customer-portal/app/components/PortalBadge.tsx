"use client";

// Нишонаи УМУМӢ: ранг + МАТН (§95).
//
// `StatusBadge` танҳо ҳолати АЛОҚАи квартираро медонад (префикси
// `customerPortal.properties.status.`). Экранҳои 9.3–9.5 чор рӯйхати дигари
// ҳолат доранд (шартнома, қист, пардохт, далел), бинобар ин ин компонент
// матни ТАЙЁРро мегирад ва танҳо намудро месозад — ҳеҷ мантиқи тарҷума ин ҷо
// такрор намешавад.
//
// Нуқтаи ранга `aria-hidden` аст: маънои иловагӣ надорад, зеро худи матн
// ҳамон маъноро мегӯяд. Корбари ранггумкунанда ҳеҷ маълумотро гум намекунад.

import React from "react";

export function PortalBadge({
  tone,
  label,
}: {
  /** Класси тайёр аз `portalValue` (`contractTone`, `scheduleTone`, …). */
  tone: string;
  /** Матни ТАРҶУМАШУДА — ҳеҷ гоҳ коди хом. */
  label: string;
}): React.ReactElement {
  return (
    <span className={tone}>
      <span className="dot" aria-hidden="true" />
      {label}
    </span>
  );
}
