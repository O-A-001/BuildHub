"use client";

// `/finance/boq/[boqId]` — тафсилоти BOQ (ҳамон компоненти смета, `kind=boq`).

import { useParams } from "next/navigation";
import { FinanceGuard } from "../../../../features/finance";
import { EstimateDetailView } from "../../../../features/finance/planning";

function firstSegment(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function FinanceBoqDocumentPage() {
  const params = useParams();
  const boqId = firstSegment(params.boqId);

  return (
    <FinanceGuard>
      <EstimateDetailView kind="boq" estimateId={boqId} />
    </FinanceGuard>
  );
}
