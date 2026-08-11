"use client";

// `/executive/customers` — портал, қарз, дархост, супоридан, кафолат (§106).
//
// Гейт: `executive.view` + `executive.view_customers`. Ҳеҷ PII.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveCustomersSectionView } from "../../../features/executive/analytics";

export default function ExecutiveCustomersPage() {
  return <ExecutiveCustomersSectionView />;
}
