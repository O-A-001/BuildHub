"use client";

// `/executive/finance` — молия (§70, §71, §73).
//
// Гейт: `executive.view` + `executive.view_financial`. Ҷамъоварии муштарӣ
// дарвозаи ҶУДО (`executive.view_customers`) дорад ва он дар худи блок
// ҳамчун `available: false` меояд, на ҳамчун 403-и тамоми саҳифа.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveFinanceSectionView } from "../../../features/executive/analytics";

export default function ExecutiveFinancePage() {
  return <ExecutiveFinanceSectionView />;
}
