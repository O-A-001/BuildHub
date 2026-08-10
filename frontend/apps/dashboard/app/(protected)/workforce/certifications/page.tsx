"use client";

// Реестри сертификатҳо (Phase 8.2) — `/workforce/certifications`.

import { CertificationRegistryView, WorkforceGuard } from "../../../features/workforce/people";

export default function WorkforceCertificationsPage() {
  return (
    <WorkforceGuard>
      <CertificationRegistryView />
    </WorkforceGuard>
  );
}
