"use client";

// Тафсилоти пудратчӣ — `/workforce/contractors/[contractorId]`.

import { useParams } from "next/navigation";
import { ContractorDetailView, WorkforceGuard } from "../../../../features/workforce/people";

export default function WorkforceContractorDetailPage() {
  const params = useParams();
  const contractorId = typeof params.contractorId === "string" ? params.contractorId : "";

  return (
    <WorkforceGuard>
      <ContractorDetailView contractorId={contractorId} />
    </WorkforceGuard>
  );
}
