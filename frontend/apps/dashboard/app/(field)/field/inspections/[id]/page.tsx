"use client";

import { useParams } from "next/navigation";

import { FIELD_PERMISSIONS, FieldGuard, FieldErrorState } from "../../../../features/field/shared";
import { FieldInspectionDetailView } from "../../../../features/field/views/inspection-detail-view";

// Тафсилоти санҷиш.
//
// `useParams()` истифода мешавад, на `props.params`: дар Next 15 `params`-и
// саҳифа `Promise` аст ва компоненти СЕРВЕРиро талаб мекунад, ҳол он ки тамоми
// экран мизоҷист (сессия, шабака, камера). Ин ҷо ҳеҷ `await`-и сунъӣ лозим нест.
//
// Сегменти нофаҳмо ҳолати ХАТО мегирад, на дархости `undefined`: бе ин санҷиш
// суроғаи вайрон ба `GET /inspections/undefined/` мерафт ва корбар 404-и
// норавшанро медид.
export default function FieldInspectionDetailPage() {
  const params = useParams();
  const raw = params.id;
  const id = typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? "") : "";

  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      {id === "" ? <FieldErrorState variant="notFound" /> : <FieldInspectionDetailView inspectionId={id} />}
    </FieldGuard>
  );
}
