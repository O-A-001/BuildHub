"use client";

// `/executive/projects/{id}` — тафсилоти лоиҳа бо бахшҳо ва саломатӣ (§129, §130).

import { ExecutiveGuard } from "../../../../features/executive/shared";
import { ExecutiveProjectDetailView } from "../../../../features/executive/overview";

export default function ExecutiveProjectDetailPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveProjectDetailView />
    </ExecutiveGuard>
  );
}
