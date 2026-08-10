"use client";

// `/finance/estimates` — рӯйхати сметаҳо (`kind=estimate`).

import { FinanceGuard } from "../../../features/finance";
import { EstimateListView } from "../../../features/finance/planning";

export default function FinanceEstimatesPage() {
  return (
    <FinanceGuard>
      <EstimateListView kind="estimate" />
    </FinanceGuard>
  );
}
