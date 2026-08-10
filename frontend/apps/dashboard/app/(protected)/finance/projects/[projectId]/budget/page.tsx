"use client";

// `/finance/projects/[projectId]/budget` — сатрҳои буҷети лоиҳа.

import { useParams } from "next/navigation";
import { FinanceGuard } from "../../../../../features/finance";
import { BudgetLinesView } from "../../../../../features/finance/planning";

function firstSegment(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function FinanceProjectBudgetPage() {
  const params = useParams();
  const projectId = firstSegment(params.projectId);

  return (
    <FinanceGuard>
      <BudgetLinesView projectId={projectId} />
    </FinanceGuard>
  );
}
