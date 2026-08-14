"use client";

import { FieldGuard } from "../../../features/field/shared";
import {
  EQUIPMENT_VIEW_PERMISSION,
  FieldEquipmentView,
} from "../../../features/field/views/equipment-view";

// Экрани «Техника».
//
// Гейт `warehouse.view` аст, на `equipment.view`: модули таҷҳизот коди худро
// НАДОРАД ва `apps/equipment/views.py` маҳз ҳамон namespace-и анборро истифода
// мебарад. Бо коди «equipment.view» ин саҳифа барои ҲАМА пӯшида мемонд.
export default function FieldEquipmentPage() {
  return (
    <FieldGuard code={EQUIPMENT_VIEW_PERMISSION}>
      <FieldEquipmentView />
    </FieldGuard>
  );
}
