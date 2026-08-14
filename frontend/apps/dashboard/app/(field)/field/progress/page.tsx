"use client";

import { FIELD_PERMISSIONS, FieldGuard } from "../../../features/field/shared";
import { FieldProgressView } from "../../../features/field/views/progress-view";

// Экрани «Пешрафт» — ҳамон гейти `construction.view` (ниг. `daily-report/page.tsx`).
export default function FieldProgressPage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      <FieldProgressView />
    </FieldGuard>
  );
}
