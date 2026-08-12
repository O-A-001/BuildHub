"use client";

// `/executive/alerts` — рӯйхати огоҳиномаҳо (Phase 10.6).
//
// Гейт `executive.view`; амалҳо (эътироф, супоридан, ҳал, рад)
// `executive.manage_alerts` мехоҳанд ва бе он умуман render намешаванд.

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveAlertsView } from "../../../features/executive/inbox";

export default function ExecutiveAlertsPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveAlertsView />
    </ExecutiveGuard>
  );
}
