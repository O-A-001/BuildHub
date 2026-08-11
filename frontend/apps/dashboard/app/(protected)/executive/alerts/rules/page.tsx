"use client";

// `/executive/alerts/rules` — конструктори қоидаи огоҳинома (§111).
//
// Роҳ бо `alerts/[alertId]` бархӯрд намекунад: саҳифаи тафсилоти як огоҳӣ
// дар ин мавҷ сохта нашудааст ва вақте пайдо шавад, `rules` роҳи СОБИТ
// мемонад ва Next онро пеш аз сегменти динамикӣ мегирад.

import { ExecutiveGuard } from "../../../../features/executive/shared";
import { ExecutiveAlertRulesView } from "../../../../features/executive/inbox";

export default function ExecutiveAlertRulesPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveAlertRulesView />
    </ExecutiveGuard>
  );
}
