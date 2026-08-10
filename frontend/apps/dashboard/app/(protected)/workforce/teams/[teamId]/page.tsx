"use client";

// Тафсилоти даста бо roster — `/workforce/teams/[teamId]`.

import { useParams } from "next/navigation";
import { TeamDetailView, WorkforceGuard } from "../../../../features/workforce/people";

export default function WorkforceTeamDetailPage() {
  const params = useParams();
  const teamId = typeof params.teamId === "string" ? params.teamId : "";

  return (
    <WorkforceGuard>
      <TeamDetailView teamId={teamId} />
    </WorkforceGuard>
  );
}
