"use client";

import { FIELD_PERMISSIONS, FieldGuard } from "../../../features/field/shared";
import { FieldTasksView } from "../../../features/field/views/tasks-view";

// Экрани «Вазифаҳо».
//
// Гейт ҳамон коди `/construction` аст (`construction.view`), на коди нави
// «майдонӣ»: экран сарҳади нав намесозад, балки ҳамон маълумотро аз телефон
// мехонад. Коди худӣ ду манбаи ҳақиқат месохт — корбар метавонист экранро
// бикушояд ва баъд аз ҳар дархост 403 гирад.
export default function FieldTasksPage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      <FieldTasksView />
    </FieldGuard>
  );
}
