"use client";

// Тафсилоти корманд — `/workforce/workers/[workerId]` (9 таб).

import { useParams } from "next/navigation";
import { WorkerDetailView, WorkforceGuard } from "../../../../features/workforce/people";

export default function WorkforceWorkerDetailPage() {
  const params = useParams();
  const workerId = typeof params.workerId === "string" ? params.workerId : "";

  return (
    <WorkforceGuard>
      <WorkerDetailView workerId={workerId} />
    </WorkforceGuard>
  );
}
