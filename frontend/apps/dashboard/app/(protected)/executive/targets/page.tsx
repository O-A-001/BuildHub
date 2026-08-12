"use client";

// `/executive/targets` — ҳадафҳои KPI.
//
// Гейт `executive.view` аст: ҳадаф дар ҳар корти мизи корӣ намоён аст.
// Навиштан `executive.manage_targets` мехоҳад ва он дар худи компонент
// санҷида мешавад.

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveTargetsView } from "../../../features/executive/overview";

export default function ExecutiveTargetsPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveTargetsView />
    </ExecutiveGuard>
  );
}
