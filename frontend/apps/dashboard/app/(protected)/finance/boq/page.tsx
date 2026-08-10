"use client";

// `/finance/boq` — ҲАМОН компоненти смета бо `kind=boq`.
//
// Роҳи ҷудо аст, зеро BOQ ҳуҷҷати ТЕНДЕРӢ мебошад ва корбари он дигар аст;
// вале модели маълумот ва экран якхелаанд (`services_estimate`: як модел, ду
// мақсад), бинобар ин такрори компонент вуҷуд надорад.

import { FinanceGuard } from "../../../features/finance";
import { EstimateListView } from "../../../features/finance/planning";

export default function FinanceBoqPage() {
  return (
    <FinanceGuard>
      <EstimateListView kind="boq" />
    </FinanceGuard>
  );
}
