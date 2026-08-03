"use client";

// Роҳи `/construction/tasks/[taskId]` — корти вазифа.
//
// `useParams()` метавонад массив диҳад (Next барои сегменти catch-all), бинобар
// ин қимат ҳамеша ба сатр оварда мешавад: бе ин `taskId` метавонист
// `["u-1"]` шавад ва URL-и дархост `…/tasks/u-1,/` мегардид.

import { useParams } from "next/navigation";
import { TaskDetailView } from "../../../../features/construction/work";

export default function ConstructionTaskDetailPage() {
  const params = useParams();
  const raw = params.taskId;
  const taskId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  return <TaskDetailView taskId={taskId} />;
}
