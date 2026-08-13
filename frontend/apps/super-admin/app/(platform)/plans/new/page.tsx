"use client";

// Сохтани плани нав — саҳифаи ТУНУК.
//
// Роҳ ҲАТМАН `/plans/new` аст ва дар Next он аз `/plans/[planId]` ҚАВИТАР
// мебошад (сегменти собит ҳамеша аз динамикӣ пеш меистад) — ҳамон қоидаи
// тартиби `urls.py`-и backend, вале ин ҷо худи router онро кафолат медиҳад.
//
// `PlanEditorView` бо `planId={null}` реҷаи «сохтан»-ро мегирад: маҳз он
// ягона ҳолатест, ки майдони `code` таҳриршаванда аст.

import React from "react";
import { PlanEditorView } from "../../../features/PlanEditorView";

export default function NewPlanPage() {
  return <PlanEditorView planId={null} />;
}
