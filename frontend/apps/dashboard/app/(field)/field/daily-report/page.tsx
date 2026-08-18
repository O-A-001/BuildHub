"use client";

import {
  FIELD_PERMISSIONS,
  FieldGuard,
} from "../../../features/field/shared";
import { FieldDailyReportView } from "../../../features/field/views/daily-report-view";

// Экрани «Ҳисоботи рӯзона».
//
// Гейт ҳамон коди `/construction` аст. `FIELD_PERMISSIONS` аз рӯи БАНДИ навор
// калид дорад, на аз рӯи экран — ва `tasks` маҳз `construction.view` мебошад.
// Коди нави «майдонӣ» ин ҷо СОХТА НАМЕШАВАД: `/field` сарҳади нави backend
// намесозад ва ду манбаи ҳақиқат корбарро ба экрани кушода бо дархостҳои 403
// мебурд.
export default function FieldDailyReportPage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      <FieldDailyReportView />
    </FieldGuard>
  );
}
