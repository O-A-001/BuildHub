"use client";

// Реестри дастаҳо (Phase 8.3) — `/workforce/teams`.

import { TeamListView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceTeamsPage() {
  return (
    <WorkforceGuard>
      <TeamListView />
    </WorkforceGuard>
  );
}
