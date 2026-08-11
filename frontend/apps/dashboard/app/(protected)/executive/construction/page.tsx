"use client";

// `/executive/construction` — пешрафт, ҷадвал, marra, вазифа, нуқс.
//
// Гейт: `executive.view` + `executive.view_operations`.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveConstructionSectionView } from "../../../features/executive/analytics";

export default function ExecutiveConstructionPage() {
  return <ExecutiveConstructionSectionView />;
}
