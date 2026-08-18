"use client";

import { FIELD_PERMISSIONS, FieldGuard } from "../../../features/field/shared";
import { FieldInspectionsView } from "../../../features/field/views/inspections-view";

// Экрани «Санҷишҳо» — ҳамон гейти `construction.view` (ниг. `daily-report/page.tsx`).
export default function FieldInspectionsPage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      <FieldInspectionsView />
    </FieldGuard>
  );
}
