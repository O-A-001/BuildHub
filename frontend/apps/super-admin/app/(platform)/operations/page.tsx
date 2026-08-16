"use client";

// Амалиёти платформа — саҳифаи ТУНУК.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` (дар `features/urlFilters.ts`) дар саҳифаи
// пешрендершаванда ҲАТМАН дар дохили Suspense бошад — вагарна `next build` бо
// «useSearchParams() should be wrapped in a suspense boundary» меафтад. Ин
// дарси Phase 8/9: `tsc` онро НАМЕБИНАД, танҳо build мебинад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад: `page.tsx` бояд ТАНҲО як
// `export default` дошта бошад, вагарна `next build` мешиканад.

import React, { Suspense } from "react";
import { OperationsView } from "../../features/OperationsView";

export default function OperationsPage() {
  // `fallback` матни тарҷумашуда НАДОРАД: `useLocale()` дар дохили `Suspense`
  // ҳанӯз дастрас нест ва даъвати он ин ҷо ҳалқаи вобастагӣ месохт.
  return (
    <Suspense fallback={null}>
      <OperationsView />
    </Suspense>
  );
}
