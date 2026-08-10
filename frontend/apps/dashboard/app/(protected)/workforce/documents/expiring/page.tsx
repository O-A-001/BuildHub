"use client";

// Ҳуҷҷатҳои ба анҷом наздик — `/workforce/documents/expiring`
// (филтри серверии `expiring_within=30`).

import { DocumentRegistryView, WorkforceGuard } from "../../../../features/workforce/people";

export default function WorkforceDocumentsExpiringPage() {
  return (
    <WorkforceGuard>
      <DocumentRegistryView expiring />
    </WorkforceGuard>
  );
}
