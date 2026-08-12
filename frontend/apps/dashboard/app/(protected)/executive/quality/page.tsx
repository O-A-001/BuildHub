"use client";

// `/executive/quality` — санҷиш, нуқс, вақти ҳал, snag-и супоридан.
//
// Гейт: `executive.view` + `executive.view_operations`.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveQualitySectionView } from "../../../features/executive/analytics";

export default function ExecutiveQualityPage() {
  return <ExecutiveQualitySectionView />;
}
