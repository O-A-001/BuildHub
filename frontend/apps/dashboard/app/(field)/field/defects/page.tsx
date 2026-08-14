"use client";

import { FIELD_PERMISSIONS, FieldGuard } from "../../../features/field/shared";
import { FieldDefectsView } from "../../../features/field/views/defects-view";

// Экрани «Нуқсҳо» — ҳамон гейти `construction.view` (ниг. `daily-report/page.tsx`).
export default function FieldDefectsPage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      <FieldDefectsView />
    </FieldGuard>
  );
}
