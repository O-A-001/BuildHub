"use client";

// Луғати касбҳо (Phase 8.2) — `/workforce/trades`.

import { TradeListView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceTradesPage() {
  return (
    <WorkforceGuard>
      <TradeListView />
    </WorkforceGuard>
  );
}
