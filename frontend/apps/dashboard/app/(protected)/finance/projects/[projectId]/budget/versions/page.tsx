"use client";

// `/finance/projects/[projectId]/budget/versions` — версияҳо ва муқоиса.

import { useParams } from "next/navigation";
import { FinanceGuard } from "../../../../../../features/finance";
import { BudgetVersionsView } from "../../../../../../features/finance/planning";

function firstSegment(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function FinanceBudgetVersionsPage() {
  const params = useParams();
  const projectId = firstSegment(params.projectId);

  return (
    <FinanceGuard>
      <BudgetVersionsView projectId={projectId} />
    </FinanceGuard>
  );
}
