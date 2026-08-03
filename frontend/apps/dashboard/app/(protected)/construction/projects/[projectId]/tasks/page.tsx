"use client";

// Роҳи `/construction/projects/[projectId]/tasks` — вазифаҳои ЯК лоиҳа.
//
// *** ЧАРО ЛОИҲА «СОБИТ» АСТ, НА ФИЛТРИ ПЕШФАРЗ ***
// Агар лоиҳа танҳо қимати ибтидоии филтр мебуд, корбар метавонист онро иваз
// кунад ва дар суроғаи лоиҳаи А вазифаҳои лоиҳаи Б-ро бинад — саҳифа ба
// «рӯйхати умумӣ бо суроғаи гумроҳкунанда» табдил меёфт. `lockedProject`
// филтри лоиҳаро аз панел мебарорад ва онро дар ҳар дархост маҷбурӣ мегузорад.

import { useParams } from "next/navigation";
import { TaskListView } from "../../../../../features/construction/work";

export default function ConstructionProjectTasksPage() {
  const params = useParams();
  const raw = params.projectId;
  const projectId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  return <TaskListView lockedProject={projectId} />;
}
