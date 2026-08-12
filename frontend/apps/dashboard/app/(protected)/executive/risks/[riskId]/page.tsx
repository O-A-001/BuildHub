"use client";

// `/executive/risks/{id}` — тафсилоти хавф: баҳогузорӣ, чораҳо, бознигариҳо,
// таърихи ҳолат ва гузаришҳо (Phase 10.5).

import { ExecutiveGuard } from "../../../../features/executive/shared";
import { ExecutiveRiskDetailView } from "../../../../features/executive/risk";

export default function ExecutiveRiskDetailPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveRiskDetailView />
    </ExecutiveGuard>
  );
}
