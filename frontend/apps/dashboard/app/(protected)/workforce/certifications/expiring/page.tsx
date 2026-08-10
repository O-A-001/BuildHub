"use client";

// Сертификатҳои ба анҷом наздик — `/workforce/certifications/expiring`
// (филтри серверии `expiring_within=30`).

import { CertificationRegistryView, WorkforceGuard } from "../../../../features/workforce/people";

export default function WorkforceCertificationsExpiringPage() {
  return (
    <WorkforceGuard>
      <CertificationRegistryView expiring />
    </WorkforceGuard>
  );
}
