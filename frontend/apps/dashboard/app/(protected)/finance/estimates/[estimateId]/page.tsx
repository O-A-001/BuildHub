"use client";

// `/finance/estimates/[estimateId]` — тафсилоти смета.

import { useParams } from "next/navigation";
import { FinanceGuard } from "../../../../features/finance";
import { EstimateDetailView } from "../../../../features/finance/planning";

function firstSegment(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function FinanceEstimatePage() {
  const params = useParams();
  const estimateId = firstSegment(params.estimateId);

  return (
    <FinanceGuard>
      <EstimateDetailView kind="estimate" estimateId={estimateId} />
    </FinanceGuard>
  );
}
