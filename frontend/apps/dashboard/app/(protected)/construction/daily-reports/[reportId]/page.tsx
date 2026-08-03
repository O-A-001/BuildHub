"use client";

// Роҳи `/construction/daily-reports/[reportId]` — ҳисоботи рӯз.
//
// Таҳрир, супоридан, тасдиқ, рад, бозкушоӣ ва нусхабардорӣ ҳамагӣ дар ҲАМИН
// саҳифаанд — ниг. `DailyReportDetailView`.

import { useParams } from "next/navigation";
import { DailyReportDetailView } from "../../../../features/construction/work";

export default function ConstructionDailyReportDetailPage() {
  const params = useParams();
  const raw = params.reportId;
  const reportId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  return <DailyReportDetailView reportId={reportId} />;
}
