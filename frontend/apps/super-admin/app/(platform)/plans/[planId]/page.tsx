"use client";

// Таҳрири план — саҳифаи ТУНУК.
//
// `useParams()` (на проп-и `params`) истифода мешавад: саҳифа `"use client"`
// аст ва дар Next 15 проп-и `params`-и компоненти client `Promise` мебошад.
// Ҳамон қарори `app/(platform)/companies/[companyId]/page.tsx` — ду роҳи
// хондани як сегмент дар як апп маънои ду шакли дигари хато дошт.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React from "react";
import { useParams } from "next/navigation";
import { PlanEditorView } from "../../../features/PlanEditorView";

export default function EditPlanPage() {
  const routeParams = useParams();
  const planId = String(routeParams.planId ?? "");
  return <PlanEditorView planId={planId} />;
}
