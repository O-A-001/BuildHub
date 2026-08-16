"use client";

// Аналитикаи платформа — саҳифаи ТУНУК.
//
// ҳамон ду қоидаи саҳифаҳои дигари консол: `useSearchParams()` дар дохили
// `<Suspense>` (вагарна `next build` меафтад, `tsc` инро НАМЕБИНАД) ва ТАНҲО
// як `export default` дар файл.

import React, { Suspense } from "react";
import { AnalyticsView } from "../../features/AnalyticsView";

export default function AnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <AnalyticsView />
    </Suspense>
  );
}
