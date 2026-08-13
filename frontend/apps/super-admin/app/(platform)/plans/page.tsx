"use client";

// Каталоги планҳо — саҳифаи ТУНУК.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` (дар `features/urlFilters.ts`) дар саҳифаи
// пешрендершаванда ҲАТМАН дар дохили Suspense бошад — вагарна `next build` бо
// «useSearchParams() should be wrapped in a suspense boundary» меафтад. Ин
// дарси Phase 8/9: `tsc` онро НАМЕБИНАД, танҳо build мебинад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8): дар `page.tsx`
// танҳо `default` ва `metadata` иҷозат аст. Тамоми мантиқ дар
// `app/features/PlansView.tsx` мезияд.

import React, { Suspense } from "react";
import { PlansView } from "../../features/PlansView";

export default function PlansPage() {
  // `fallback` матни тарҷумашуда НАДОРАД: `useLocale()` дар дохили `Suspense`
  // ҳанӯз дастрас нест ва даъвати он ин ҷо ҳалқаи вобастагӣ месохт.
  return (
    <Suspense fallback={null}>
      <PlansView />
    </Suspense>
  );
}
