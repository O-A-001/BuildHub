"use client";

// `/finance/projects` — рӯйхати лоиҳаҳо бо ҷамъбасти молиявӣ.

import { FinanceGuard } from "../../../features/finance";
import { ProjectListView } from "../../../features/finance/planning";

export default function FinanceProjectsPage() {
  return (
    <FinanceGuard>
      <ProjectListView />
    </FinanceGuard>
  );
}
