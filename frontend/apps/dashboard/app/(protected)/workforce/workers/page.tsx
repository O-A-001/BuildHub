"use client";

// Реестри кормандон (Phase 8.1) — `/workforce/workers`.

import { WorkerListView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceWorkersPage() {
  return (
    <WorkforceGuard>
      <WorkerListView />
    </WorkforceGuard>
  );
}
