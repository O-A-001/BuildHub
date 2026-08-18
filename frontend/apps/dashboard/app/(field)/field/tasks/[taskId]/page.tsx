"use client";

import { useParams } from "next/navigation";

import { FIELD_PERMISSIONS, FieldErrorState, FieldGuard } from "../../../../features/field/shared";
import { FieldTaskDetailView } from "../../../../features/field/views/task-detail-view";

// Детали вазифа — `/field/tasks/{id}`.
//
// `useParams()` истифода мешавад, на `params`-и саҳифа: компоненти мизоҷ дар
// Next 15 `params`-и Promise мегирад ва `use()`-и он ҳар саҳифаи динамикиро ба
// Suspense мебандад. Ҳамон нақшаи саҳифаҳои детали `(protected)/construction/*`
// — қасдан ЯК ХЕЛ, то хонанда ду модели зеҳнӣ нигоҳ надорад.
export default function FieldTaskDetailPage() {
  const params = useParams();
  const raw = params.taskId;
  const taskId = Array.isArray(raw) ? raw[0] : raw;

  return (
    <FieldGuard code={FIELD_PERMISSIONS.tasks}>
      {taskId === undefined || taskId === "" ? (
        <FieldErrorState variant="notFound" />
      ) : (
        <FieldTaskDetailView taskId={taskId} />
      )}
    </FieldGuard>
  );
}
