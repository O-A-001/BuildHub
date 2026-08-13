"use client";

// Обунаҳои платформа — саҳифаи ТУНУК.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` (дар `features/urlFilters.ts`) дар саҳифаи
// пешрендершаванда ҲАТМАН дар дохили Suspense бошад — вагарна `next build` бо
// «useSearchParams() should be wrapped in a suspense boundary» меафтад. Ин
// дарси Phase 8/9: `tsc` онро НАМЕБИНАД, танҳо build мебинад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8): тамоми мантиқ дар
// `app/features/SubscriptionsView.tsx` мезияд.

import React, { Suspense } from "react";
import { SubscriptionsView } from "../../features/SubscriptionsView";

export default function SubscriptionsPage() {
  // `fallback` матни тарҷумашуда НАДОРАД: `useLocale()` дар дохили `Suspense`
  // ҳанӯз дастрас нест ва даъвати он ин ҷо ҳалқаи вобастагӣ месохт.
  return (
    <Suspense fallback={null}>
      <SubscriptionsView />
    </Suspense>
  );
}
