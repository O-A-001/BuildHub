"use client";

// Роҳи `/construction/tasks/new` — сохтани вазифа.
//
// Лоиҳа метавонад аз query омада бошад (`?project=…`): корбар аз саҳифаи
// вазифаҳои ЛОИҲА ба ин ҷо мегузарад ва аз нав интихоб кардани ҳамон лоиҳа
// қадами бефоида мебуд.

import { useSearchParams } from "next/navigation";
import { TaskFormView } from "../../../../features/construction/work";

export default function ConstructionTaskCreatePage() {
  const params = useSearchParams();
  const project = params.get("project") ?? "";
  return <TaskFormView mode="create" defaultProject={project === "" ? undefined : project} />;
}
