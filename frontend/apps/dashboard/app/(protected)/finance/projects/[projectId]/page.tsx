"use client";

// `/finance/projects/[projectId]` — саҳифаи молиявии лоиҳа.
//
// `useParams()` метавонад массив диҳад (масири catch-all) — барои ҳамин
// сегмент ҳамеша ба САТР оварда мешавад ва ҳолати «ҳанӯз нест» бо `""` фарқ
// карда мешавад: `useProjectAnalytics` бо ID-и холӣ дархост НАМЕФИРИСТАД.

import { useParams } from "next/navigation";
import { FinanceGuard } from "../../../../features/finance";
import { ProjectOverview } from "../../../../features/finance/planning";

function firstSegment(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function FinanceProjectPage() {
  const params = useParams();
  const projectId = firstSegment(params.projectId);

  return (
    <FinanceGuard>
      <ProjectOverview projectId={projectId} />
    </FinanceGuard>
  );
}
