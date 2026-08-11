"use client";

// Нишонаи ҳолати квартира — ранг + МАТН (§95).
//
// Нуқтаи ранга `aria-hidden` аст: барои screen-reader он маънои иловагӣ
// надорад, зеро худи матн ҳамон маъноро мегӯяд. Агар нуқта танҳо мемонд,
// корбари ранггумкунанда ҳолати «бекор шуд»-ро аз «дар ҷараён» фарқ карда
// наметавонист.

import React from "react";
import type { Locale } from "@buildhub/i18n";
import { statusText, statusTone, type Translate } from "./portalValue";

export function StatusBadge({
  locale,
  t,
  status,
}: {
  locale: Locale;
  t: Translate;
  status: string;
}): React.ReactElement {
  return (
    <span className={statusTone(status)}>
      <span className="dot" aria-hidden="true" />
      {statusText(locale, t, status)}
    </span>
  );
}
