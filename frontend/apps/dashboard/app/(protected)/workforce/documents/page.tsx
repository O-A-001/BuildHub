"use client";

// Реестри ҳуҷҷатҳои кормандон (Phase 8.8) — `/workforce/documents`.

import { DocumentRegistryView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceDocumentsPage() {
  return (
    <WorkforceGuard>
      <DocumentRegistryView />
    </WorkforceGuard>
  );
}
