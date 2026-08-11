"use client";

// `/executive/portfolio` — рӯйхати портфелҳо (Phase 10.2).
//
// Гейти БАХШ `executive.view_portfolio` аст, на танҳо `executive.view`:
// backend ҳамон кодро талаб мекунад ва бе он рӯйхат 403 медод.

import { EXECUTIVE_PERMISSIONS, ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutivePortfolioListView } from "../../../features/executive/overview";

export default function ExecutivePortfolioPage() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewPortfolio}>
      <ExecutivePortfolioListView />
    </ExecutiveGuard>
  );
}
