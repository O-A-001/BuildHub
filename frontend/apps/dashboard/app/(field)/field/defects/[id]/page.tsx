"use client";

import { useParams } from "next/navigation";

import { FIELD_PERMISSIONS, FieldGuard, FieldErrorState } from "../../../../features/field/shared";
import { FieldDefectDetailView } from "../../../../features/field/views/defect-detail-view";

// Тафсилоти нуқс — ҳамон қоидаи `inspections/[id]/page.tsx`.
export default function FieldDefectDetailPage() {
  const params = useParams();
  const raw = params.id;
  const id = typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? "") : "";

  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      {id === "" ? <FieldErrorState variant="notFound" /> : <FieldDefectDetailView defectId={id} />}
    </FieldGuard>
  );
}
