"use client";

// `/finance/cost-codes` — дарахти кодҳо, категорияҳо ва марказҳои хароҷот.

import { FinanceGuard } from "../../../features/finance";
import { CostCodeWorkspace } from "../../../features/finance/planning";

export default function FinanceCostCodesPage() {
  return (
    <FinanceGuard>
      <CostCodeWorkspace />
    </FinanceGuard>
  );
}
