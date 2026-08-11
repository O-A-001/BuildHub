"use client";

// `/executive/workforce` — ҳозирӣ, соатҳо, сертификатҳо (§106).
//
// Гейт: `executive.view` + `executive.view_workforce`. Ҳеҷ PII: ҳамаи
// рақамҳо ҷамъбастӣ мебошанд.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveWorkforceSectionView } from "../../../features/executive/analytics";

export default function ExecutiveWorkforcePage() {
  return <ExecutiveWorkforceSectionView />;
}
