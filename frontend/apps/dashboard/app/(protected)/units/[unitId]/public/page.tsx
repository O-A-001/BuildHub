"use client";

import { useParams } from "next/navigation";

import { UnitPublicEditor } from "../../../../features/unit-public";

export default function UnitPublicPage() {
  const { unitId } = useParams<{ unitId: string }>();
  return <UnitPublicEditor unitId={unitId} />;
}
