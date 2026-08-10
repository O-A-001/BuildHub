"use client";

// Реестри пудратчиён (Phase 8.3) — `/workforce/contractors`.

import { ContractorListView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceContractorsPage() {
  return (
    <WorkforceGuard>
      <ContractorListView />
    </WorkforceGuard>
  );
}
