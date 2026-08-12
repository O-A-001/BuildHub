"use client";

// `/executive/sales` — фурӯш ва фонди объектҳо (§32, §33).
//
// Гейт ду зина дорад: `executive.view` (дари модул) ва `executive.view_sales`
// (дари бахш) — ҳамон ду зинаи `_BaseSectionView`-и backend.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveSalesSectionView } from "../../../features/executive/analytics";

export default function ExecutiveSalesPage() {
  return <ExecutiveSalesSectionView />;
}
