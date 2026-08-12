"use client";

// `/executive/review` — бастаи баррасии ҳафтагӣ барои ЧОП (§84).
//
// Гейт танҳо `executive.view` аст: баста ҳеҷ файл намедиҳад ва ҳар бахши
// дохилии он иҷозати ХУДРО дорад — бахши манъшуда `null` мешавад.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveReviewView } from "../../../features/executive/analytics";

export default function ExecutiveReviewPage() {
  return <ExecutiveReviewView />;
}
