"use client";

// Роҳи `/construction/daily-reports/new` — ҳисоботи нав (mobile-first).
//
// Лоиҳа ва сана метавонанд аз query оянд (`?project=…&date=…`): корбар аксаран
// аз тақвим ё аз саҳифаи лоиҳа меояд ва аз нав интихоб кардани ҳамон қиматҳо
// дар телефон се пахши иловагӣ мебуд.

import { useSearchParams } from "next/navigation";
import { DailyReportFormView } from "../../../../features/construction/work";

export default function ConstructionDailyReportCreatePage() {
  const params = useSearchParams();
  const project = params.get("project") ?? "";
  const date = params.get("date") ?? "";
  return (
    <DailyReportFormView
      mode="create"
      defaultProject={project === "" ? undefined : project}
      // Танҳо шакли `"YYYY-MM-DD"` қабул мешавад: сатри худсарона дар query
      // майдони санаро холӣ мемонд ва корбар намефаҳмид, ки чаро.
      // ДИҚҚАТ: ин `defaultDate` аст, на `today` — `today` ҳадди боло ва асоси
      // санҷиши «санаи оянда» мемонад.
      {...(/^\d{4}-\d{2}-\d{2}$/.test(date) ? { defaultDate: date } : {})}
    />
  );
}
