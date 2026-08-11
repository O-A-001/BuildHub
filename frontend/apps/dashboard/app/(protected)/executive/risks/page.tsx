"use client";

// `/executive/risks` — феҳристи хавф (Phase 10.5).
//
// Гейт `executive.view` аст: феҳрист ба ҳар роҳбар кушода мемонад ва сатрҳои
// `visibility=restricted`-ро худи backend аз queryset мебарорад (§108).
// Навиштан `executive.manage_risks` мехоҳад ва он дар худи компонент
// санҷида мешавад.

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveRisksView } from "../../../features/executive/risk";

export default function ExecutiveRisksPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveRisksView />
    </ExecutiveGuard>
  );
}
