"use client";

import { FieldGuard } from "../../../features/field/shared";
import {
  FieldMaterialsView,
  MATERIALS_VIEW_PERMISSION,
} from "../../../features/field/views/materials-view";

// Экрани «Мавод».
//
// Гейт `warehouse.view` аст — ҳамон коде, ки `GoodsReceiptViewSet.list`-ро
// мекушояд. Гейти НАВИШТ (`warehouse.receive`) дар дохили экран аст: прораб
// ҳуҷҷатҳоро мебинад, вале қабулро анбордор мекунад.
export default function FieldMaterialsPage() {
  return (
    <FieldGuard code={MATERIALS_VIEW_PERMISSION}>
      <FieldMaterialsView />
    </FieldGuard>
  );
}
