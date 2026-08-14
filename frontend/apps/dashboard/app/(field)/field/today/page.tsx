"use client";

import { FieldGuard } from "../../../features/field/shared";
import { FieldTodayView } from "../../../features/field/views/today-view";

// Экрани «Имрӯз» — саҳифаи асосии барномаи майдонӣ.
//
// Гейти иҷозат НАДОРАД (`FieldGuard` бе `code`): ин экран маълумоти ширкатро
// намекушояд, балки ҷамъбасти он чизест, ки корбар аллакай дида метавонад. Ҳар
// бахши он гейти ХУДРО дорад ва бахши бе иҷозат умуман кашида намешавад —
// мантиқи он дар `views/today-view.tsx` аст.
//
// Саҳифа ТАНҲО `export default` дорад: тамоми ҳолат ва дархост дар view мемонад,
// то тест онро бе router-и Next монтаж кунад.
export default function FieldTodayPage() {
  return (
    <FieldGuard>
      <FieldTodayView />
    </FieldGuard>
  );
}
