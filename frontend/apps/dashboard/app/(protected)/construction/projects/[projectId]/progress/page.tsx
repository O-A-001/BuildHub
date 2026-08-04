"use client";

// Роҳи `/construction/projects/[projectId]/progress` — пешрафти лоиҳа.
//
// Файли саҳифа қасдан КӮТОҲ аст: тамоми мантиқ дар
// `features/construction/progress/ProjectProgressView` мебошад ва он ҷо бо
// дубли API ва `vitest` санҷида мешавад (ҳамон намунаи
// `construction/tasks/page.tsx`). Гейти иҷозат, ҳолатҳои
// loading/error/empty/forbidden ва филтри `?as_of=` дар URL низ дар ҳамон
// компонентанд.

import { useParams } from "next/navigation";
import { ProjectProgressView } from "../../../../../features/construction/progress";
import { routeParam } from "../../../../../features/construction/plan";

export default function ConstructionProjectProgressPage() {
  const params = useParams();
  const projectId = routeParam(params.projectId);
  return <ProjectProgressView projectId={projectId ?? ""} />;
}
