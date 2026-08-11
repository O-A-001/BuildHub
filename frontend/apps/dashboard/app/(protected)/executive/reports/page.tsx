"use client";

// `/executive/reports` — каталоги ҳисоботҳои содиротӣ (§83, §134).
//
// Гейт: `executive.view` + `executive.export`. Худи КАТАЛОГ низ
// `executive.export`-ро талаб мекунад — бинобар ин компонент ҳатто
// дархост намефиристад, агар иҷозат набошад.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveReportsView } from "../../../features/executive/analytics";

export default function ExecutiveReportsPage() {
  return <ExecutiveReportsView />;
}
