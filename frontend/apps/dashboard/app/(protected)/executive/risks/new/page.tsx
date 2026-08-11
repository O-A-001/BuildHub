"use client";

// `/executive/risks/new` — формаи сабти хавфи нав (Phase 10.5).
//
// Гейти саҳифа `executive.view` аст, вале худи форма `executive.manage_risks`
// талаб мекунад: `ExecutiveRiskCreateView` бе он ҳолати «дастрасӣ манъ»-ро бо
// НОМИ иҷозат нишон медиҳад, на формаи корнакардаро.

import { ExecutiveGuard } from "../../../../features/executive/shared";
import { ExecutiveRiskCreateView } from "../../../../features/executive/risk";

export default function ExecutiveRiskCreatePage() {
  return (
    <ExecutiveGuard>
      <ExecutiveRiskCreateView />
    </ExecutiveGuard>
  );
}
