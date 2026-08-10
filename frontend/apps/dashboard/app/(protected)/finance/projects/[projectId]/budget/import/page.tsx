"use client";

// `/finance/projects/[projectId]/budget/import` — воридоти сатрҳо.

import { useParams } from "next/navigation";
import { FinanceGuard } from "../../../../../../features/finance";
import { BudgetImportView } from "../../../../../../features/finance/planning";

function firstSegment(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function FinanceBudgetImportPage() {
  const params = useParams();
  const projectId = firstSegment(params.projectId);

  return (
    <FinanceGuard>
      <BudgetImportView projectId={projectId} />
    </FinanceGuard>
  );
}
