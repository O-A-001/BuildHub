"use client";

// `/executive/trends` — тренди як ченак (§82, §136).
//
// Гейт танҳо `executive.view` аст: ҳар ЧЕНАК дарвозаи ХУДРО дорад ва
// ченаки манъшуда умуман дар рӯйхати `trends/metrics/` намеояд.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveTrendsView } from "../../../features/executive/analytics";

export default function ExecutiveTrendsPage() {
  return <ExecutiveTrendsView />;
}
