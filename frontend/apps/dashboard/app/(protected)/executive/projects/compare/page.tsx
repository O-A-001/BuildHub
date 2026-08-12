"use client";

// `/executive/projects/compare` — ҷадвали муқоисаи 2–10 лоиҳа (§22).

import { ExecutiveGuard } from "../../../../features/executive/shared";
import { ExecutiveCompareView } from "../../../../features/executive/overview";

export default function ExecutiveComparePage() {
  return (
    <ExecutiveGuard>
      <ExecutiveCompareView />
    </ExecutiveGuard>
  );
}
