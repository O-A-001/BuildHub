"use client";

// `/executive` — мизи кории роҳбарият (Phase 10.3, §24–§26).
//
// Саҳифа ТУНУК аст: гейт + як компонент. Тамоми мантиқ дар
// `features/executive/overview/` мемонад (қарордоди Phase 8/9). Ҳеҷ
// `export`-и иловагӣ ин ҷо нест — Next.js танҳо `default`-ро интизор аст.

import { ExecutiveGuard } from "../../features/executive/shared";
import { ExecutiveOverviewView } from "../../features/executive/overview";

export default function ExecutiveOverviewPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveOverviewView />
    </ExecutiveGuard>
  );
}
