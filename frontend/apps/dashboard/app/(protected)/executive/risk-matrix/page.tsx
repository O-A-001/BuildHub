"use client";

// `/executive/risk-matrix` — матритсаи хавфи 5×5 (§58).
//
// Роҳ ҶУДО аст, на зерроҳи `risks/`: `/executive/risks/matrix` бо
// `/executive/risks/[riskId]` бархӯрд мекард ва Next «matrix»-ро ҳамчун ID
// мехонд.

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveRiskMatrixView } from "../../../features/executive/risk";

export default function ExecutiveRiskMatrixPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveRiskMatrixView />
    </ExecutiveGuard>
  );
}
