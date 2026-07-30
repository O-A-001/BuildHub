"use client";

import { useParams } from "next/navigation";

import { BuildingPublicEditor } from "../../../../features/building-public";

export default function BuildingPublicPage() {
  const { buildingId } = useParams<{ buildingId: string }>();
  return <BuildingPublicEditor buildingId={buildingId} />;
}
