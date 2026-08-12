"use client";

// `/executive/portfolio/{id}` — таркиби портфел ва KPI-и он (Phase 10.2/10.4).

import { EXECUTIVE_PERMISSIONS, ExecutiveGuard } from "../../../../features/executive/shared";
import { ExecutivePortfolioDetailView } from "../../../../features/executive/overview";

export default function ExecutivePortfolioDetailPage() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewPortfolio}>
      <ExecutivePortfolioDetailView />
    </ExecutiveGuard>
  );
}
