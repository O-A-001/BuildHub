"use client";

// Луғати малакаҳо (Phase 8.2) — `/workforce/skills`.

import { SkillListView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceSkillsPage() {
  return (
    <WorkforceGuard>
      <SkillListView />
    </WorkforceGuard>
  );
}
