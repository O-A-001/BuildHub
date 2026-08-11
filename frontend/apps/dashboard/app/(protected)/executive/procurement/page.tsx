"use client";

// `/executive/procurement` — дархост, фармоиш, таъминкунандаи дермон, қабул.
//
// Гейт: `executive.view` + `executive.view_operations`.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveProcurementSectionView } from "../../../features/executive/analytics";

export default function ExecutiveProcurementPage() {
  return <ExecutiveProcurementSectionView />;
}
